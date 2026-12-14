import { U, fetchWithTimeout } from "./shared.js";

const FREE_NEURONS_PER_DAY = 10_000;

function nextUtcMidnight(now) {
  const next = new Date(now);
  next.setUTCHours(24, 0, 0, 0);
  return next.toISOString();
}

export function parseCloudflareAiDailyUsage(payload, now = new Date()) {
  if (Array.isArray(payload?.errors) && payload.errors.length > 0) {
    const messages = payload.errors.map((error) => String(error?.message || "")).join(" ").toLowerCase();
    if (/permission|not authorized|unauthorized|forbidden|access denied/.test(messages)) {
      return { message: "Cloudflare recusou a consulta de Analytics por permissão. O token precisa de Account Analytics:Read para esta conta." };
    }
    if (/cannot query field|unknown field|validation|syntax|argument .* required|does not exist/.test(messages)) {
      return { message: "Cloudflare rejeitou a consulta GraphQL de Workers AI; a resposta indica incompatibilidade de campo ou filtro." };
    }
    return { message: "Cloudflare GraphQL retornou erro ao consultar Workers AI. Confira o acesso Analytics e a disponibilidade da consulta para esta conta." };
  }

  const groups = payload?.data?.viewer?.accounts?.[0]?.aiInferenceAdaptiveGroups;
  if (!Array.isArray(groups)) {
    return { message: "Cloudflare não retornou dados de uso do Workers AI para esta conta." };
  }

  const rawUsed = Number(groups[0]?.sum?.totalNeurons ?? 0);
  if (!Number.isFinite(rawUsed) || rawUsed < 0) {
    return { message: "Cloudflare retornou um total de neurônios inválido." };
  }

  const used = Math.min(rawUsed, FREE_NEURONS_PER_DAY);
  const remaining = Math.max(0, FREE_NEURONS_PER_DAY - used);
  return {
    plan: "Workers AI · franquia grátis",
    message: "Cota diária compartilhada por toda a conta Cloudflare; a consulta não inclui saldo ou créditos comprados. O Analytics pode ter atraso.",
    quotas: {
      "Workers AI grátis (neurônios/dia)": {
        used,
        total: FREE_NEURONS_PER_DAY,
        remaining,
        remainingPercentage: (remaining / FREE_NEURONS_PER_DAY) * 100,
        resetAt: nextUtcMidnight(now),
        recurring: true,
        unit: "neurônios",
      },
    },
  };
}

/**
 * Read account-wide Workers AI neuron usage from Cloudflare Analytics GraphQL.
 * The query is read-only and does not invoke a model. Cloudflare's free
 * allocation is shared by the account, not by API token.
 */
export async function getCloudflareAiUsage(apiToken, providerSpecificData, proxyOptions = null, now = new Date()) {
  const accountId = providerSpecificData?.accountId;
  if (!apiToken) return { message: "Cloudflare API token is not available." };
  if (typeof accountId !== "string" || !/^[a-f\d]{32}$/i.test(accountId)) {
    return { message: "Cloudflare usage requires the 32-character Account ID saved with this connection." };
  }

  const day = now.toISOString().slice(0, 10);
  // Account ID and date are validated/generated locally before interpolation.
  const query = `query { viewer { accounts(filter: { accountTag: "${accountId}" }) { aiInferenceAdaptiveGroups(limit: 1, filter: { date_geq: "${day}", date_leq: "${day}" }) { sum { totalNeurons } } } } }`;

  try {
    const response = await fetchWithTimeout(
      U("cloudflare-ai").url,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ query }),
      },
      10000,
      proxyOptions,
    );

    if (response.status === 401 || response.status === 403) {
      return { message: "Cloudflare recusou a leitura. O token precisa de Account Analytics:Read para essa conta." };
    }
    if (!response.ok) {
      return { message: `Cloudflare Analytics respondeu HTTP ${response.status}.` };
    }

    const payload = await response.json();
    return parseCloudflareAiDailyUsage(payload, now);
  } catch {
    return { message: "Falha ao consultar o Analytics do Cloudflare. A cota de inferência não foi consumida." };
  }
}
