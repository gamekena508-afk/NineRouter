import { fetchWithTimeout, U } from "./shared.js";

const REQUESTS = [
  ["requests", "x-ratelimit-limit-requests", "x-ratelimit-remaining-requests", "x-ratelimit-reset-requests", "requests", "day"],
  ["requests", "ratelimit-limit", "ratelimit-remaining", "ratelimit-reset", "requests", null],
  ["tokens", "x-ratelimit-limit-tokens", "x-ratelimit-remaining-tokens", "x-ratelimit-reset-tokens", "tokens", "minute"],
];

function parseDuration(value, now = Date.now()) {
  if (!value) return null;
  const text = String(value).trim();
  if (/^\d+(?:\.\d+)?$/.test(text)) {
    const numeric = Number(text);
    if (numeric >= 1e12) return new Date(numeric).toISOString();
    if (numeric >= 1e9) return new Date(numeric * 1000).toISOString();
    return new Date(now + numeric * 1000).toISOString();
  }
  const parts = [...text.matchAll(/(\d+(?:\.\d+)?)(ms|s|m|h|d)/gi)];
  if (!parts.length) return null;
  const ms = parts.reduce((sum, part) => {
    const scale = { ms: 1, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[part[2].toLowerCase()];
    return sum + Number(part[1]) * scale;
  }, 0);
  return new Date(now + ms).toISOString();
}

function readHeader(headers, name) {
  return headers.get(name) ?? headers.get(`x-${name}`) ?? null;
}

export function parseRateLimitHeaders(headers, { provider, now = Date.now() } = {}) {
  const quotas = {};
  for (const [kind, limitHeader, remainingHeader, resetHeader, unit, period] of REQUESTS) {
    const limitValue = readHeader(headers, limitHeader);
    const remainingValue = readHeader(headers, remainingHeader);
    const total = Number(limitValue);
    const remaining = Number(remainingValue);
    if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(remaining) || remaining < 0) continue;
    const safeRemaining = Math.min(total, remaining);
    const resetAt = parseDuration(readHeader(headers, resetHeader), now);
    const isGroq = String(provider).toLowerCase() === "groq";
    const name = isGroq && period === "day"
      ? "Pedidos por dia (RPD)"
      : isGroq && period === "minute"
        ? "Tokens por minuto (TPM)"
        : kind === "tokens" ? "Tokens na janela corrente" : "Pedidos na janela corrente";
    quotas[name] = {
      used: total - safeRemaining,
      total,
      remaining: safeRemaining,
      remainingPercentage: (safeRemaining / total) * 100,
      resetAt,
      unit: isGroq && period ? `${unit}/${period}` : unit,
      recurring: true,
    };
  }
  if (!Object.keys(quotas).length) {
    if (String(provider).toLowerCase() === "groq") {
      return { message: "Groq não informa a cota na consulta de catálogo. Os limites de pedidos/dia e tokens/minuto vêm nos cabeçalhos de respostas reais de inferência e são compartilhados pela organização; a barra aparece após uma resposta dessa conexão." };
    }
    return { message: `${provider} aceitou a consulta de catálogo, mas não retornou cabeçalhos numéricos de cota. Sem barra estimada.` };
  }
  return {
    plan: `${provider} · limites informados pela resposta da API`,
    message: String(provider).toLowerCase() === "groq"
      ? "Limites lidos dos cabeçalhos da API; são compartilhados pela organização e por modelo/janela. Não confirmam plano Free nem saldo grátis. A barra atualiza após respostas reais."
      : "Consulta somente de catálogo; os valores são os limites dinâmicos enviados pelo provedor e podem ser compartilhados entre modelos/projetos.",
    quotas,
  };
}

const snapshotStore = globalThis._nineRouterProviderRateLimitSnapshots || new Map();
globalThis._nineRouterProviderRateLimitSnapshots = snapshotStore;
const SNAPSHOT_SCOPE = "providerRateLimitSnapshots";
let snapshotKvPromise;
let snapshotKvOverride;

async function getSnapshotKv() {
  if (snapshotKvOverride) return snapshotKvOverride;
  if (!snapshotKvPromise) {
    snapshotKvPromise = import("../../../src/lib/db/helpers/kvStore.js")
      .then(({ makeKv }) => makeKv(SNAPSHOT_SCOPE))
      .catch(() => null);
  }
  return snapshotKvPromise;
}

// Allows unit tests to isolate quota snapshots from the user's local database.
export function setRateLimitSnapshotStoreForTests(store) {
  snapshotKvOverride = store;
}

export async function saveProviderRateLimitSnapshot(provider, connectionId, headers, now = Date.now()) {
  if (!provider || !connectionId) return false;
  const parsed = parseRateLimitHeaders(headers, { provider, now });
  if (!parsed.quotas) return false;
  const key = `${provider}:${connectionId}`;
  const snapshot = { ...parsed, observedAt: new Date(now).toISOString() };
  snapshotStore.set(key, snapshot);
  try {
    const kv = await getSnapshotKv();
    await kv?.set(key, snapshot);
  } catch {
    // A local persistence failure must not break provider inference.
  }
  return true;
}

export async function getProviderRateLimitSnapshot(provider, connectionId, now = Date.now()) {
  if (!provider || !connectionId) return null;
  const key = `${provider}:${connectionId}`;
  let stored = snapshotStore.get(key);
  if (!stored) {
    try {
      const kv = await getSnapshotKv();
      stored = await kv?.get(key);
      if (stored) snapshotStore.set(key, stored);
    } catch {
      return null;
    }
  }
  if (!stored) return null;
  const quotas = Object.fromEntries(Object.entries(stored.quotas || {}).filter(([, quota]) => {
    const resetAt = quota?.resetAt ? new Date(quota.resetAt).getTime() : NaN;
    return !Number.isFinite(resetAt) || resetAt > now;
  }));
  if (!Object.keys(quotas).length) {
    snapshotStore.delete(key);
    try {
      const kv = await getSnapshotKv();
      await kv?.remove(key);
    } catch {
      // Expired snapshots remain hidden even when cleanup is unavailable.
    }
    return null;
  }
  return {
    ...stored,
    quotas,
    message: `Cabeçalhos da última resposta real do provedor (${new Date(stored.observedAt).toLocaleString("pt-BR")}). O snapshot atualiza quando esta conexão voltar a ser usada.`,
  };
}

async function getRateLimits({ provider, url, apiKey, headers = {}, authHeader = "Authorization", proxyOptions = null }) {
  if (!apiKey) return { message: `${provider} API key não disponível.` };
  try {
    const response = await fetchWithTimeout(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        ...(authHeader === "Authorization" ? { Authorization: `Bearer ${apiKey}` } : { [authHeader]: apiKey }),
        ...headers,
      },
    }, 10000, proxyOptions);
    if (response.status === 401 || response.status === 403) {
      await response.body?.cancel().catch(() => {});
      return { message: `${provider} recusou a consulta de catálogo (HTTP ${response.status}); não houve chamada de inferência.` };
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      return { message: `${provider} catálogo respondeu HTTP ${response.status}; não houve chamada de inferência.` };
    }
    const result = parseRateLimitHeaders(response.headers, { provider });
    await response.body?.cancel().catch(() => {});
    return result;
  } catch {
    return { message: `${provider}: falha na consulta somente de catálogo; nenhuma inferência foi enviada.` };
  }
}

export function getGroqRateLimits(apiKey, proxyOptions = null, connectionId = null) {
  return getProviderRateLimitSnapshot("groq", connectionId).then((snapshot) => snapshot ||
    getRateLimits({ provider: "Groq", url: "https://api.groq.com/openai/v1/models", apiKey, proxyOptions }));
}

export function getNvidiaRateLimits(apiKey, proxyOptions = null, connectionId = null) {
  return getProviderRateLimitSnapshot("nvidia", connectionId).then((snapshot) => snapshot ||
    getRateLimits({ provider: "NVIDIA", url: "https://integrate.api.nvidia.com/v1/models", apiKey, proxyOptions }));
}

export function getGeminiRateLimits(apiKey, proxyOptions = null, connectionId = null) {
  return getProviderRateLimitSnapshot("gemini", connectionId).then((snapshot) => snapshot || getRateLimits({
    provider: "Gemini",
    url: "https://generativelanguage.googleapis.com/v1beta/models",
    apiKey,
    authHeader: "x-goog-api-key",
    headers: { "x-goog-api-key": apiKey },
    proxyOptions,
  }));
}

export function getOpenRouterRateLimits(apiKey, proxyOptions = null, connectionId = null) {
  if (!apiKey) return Promise.resolve({ message: "OpenRouter API key não disponível." });
  return fetchWithTimeout(U("openrouter").url, {
    method: "GET",
    headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
  }, 10000, proxyOptions).then(async (response) => {
    if (response.status === 401 || response.status === 403) {
      await response.body?.cancel().catch(() => {});
      return { message: `OpenRouter recusou a consulta de cota grátis (HTTP ${response.status}).` };
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      return { message: `OpenRouter consulta de cota grátis respondeu HTTP ${response.status}.` };
    }
    const body = await response.json().catch(() => null);
    return parseOpenRouterFreeModelQuota(body?.data?.free_model_daily_requests);
  }).catch(() => ({ message: "OpenRouter: falha ao consultar a cota diária de modelos grátis." }));
}

export function parseOpenRouterFreeModelQuota(value, now = Date.now()) {
  const used = value?.used;
  const total = value?.limit;
  const remaining = value?.remaining;
  if (![used, total, remaining].every((n) => Number.isSafeInteger(n) && n >= 0)
      || total <= 0 || used > total || remaining > total) {
    return { message: "OpenRouter não retornou um contador numérico válido de requisições grátis; sem barra estimada." };
  }
  const date = new Date(now);
  const resetAt = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1)).toISOString();
  return {
    plan: "OpenRouter · modelos grátis",
    message: "Contador oficial de requisições de modelos grátis; renova à meia-noite UTC. Limites e saldos pagos não entram nesta barra.",
    quotas: {
      "Requisições grátis hoje": {
        used,
        total,
        remaining,
        remainingPercentage: (remaining / total) * 100,
        resetAt,
        unit: "requests",
        recurring: true,
      },
    },
  };
}
