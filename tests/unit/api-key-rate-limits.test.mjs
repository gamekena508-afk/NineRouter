import test from "node:test";
import assert from "node:assert/strict";
import {
  getProviderRateLimitSnapshot,
  parseOpenRouterFreeModelQuota,
  parseRateLimitHeaders,
  saveProviderRateLimitSnapshot,
  setRateLimitSnapshotStoreForTests,
} from "../../open-sse/services/usage/api-key-rate-limits.js";

const storedSnapshots = new Map();
setRateLimitSnapshotStoreForTests({
  get: async (key) => storedSnapshots.get(key) ?? null,
  set: async (key, value) => storedSnapshots.set(key, value),
  remove: async (key) => storedSnapshots.delete(key),
});

test("parses Groq daily request and token windows without inventing missing fields", () => {
  const headers = new Headers({
    "x-ratelimit-limit-requests": "1000",
    "x-ratelimit-remaining-requests": "725",
    "x-ratelimit-reset-requests": "3h12m",
    "x-ratelimit-limit-tokens": "8000",
    "x-ratelimit-remaining-tokens": "7000",
    "x-ratelimit-reset-tokens": "2.5s",
  });
  const result = parseRateLimitHeaders(headers, { provider: "Groq", now: 0 });
  assert.equal(result.quotas["Pedidos por dia (RPD)"].total, 1000);
  assert.equal(result.quotas["Pedidos por dia (RPD)"].remaining, 725);
  assert.equal(result.quotas["Pedidos por dia (RPD)"].remainingPercentage, 72.5);
  assert.equal(result.quotas["Pedidos por dia (RPD)"].unit, "requests/day");
  assert.equal(result.quotas["Tokens por minuto (TPM)"].remaining, 7000);
  assert.equal(result.quotas["Tokens por minuto (TPM)"].unit, "tokens/minute");
  assert.equal(result.quotas["Tokens por minuto (TPM)"].resetAt, new Date(2500).toISOString());
  assert.match(result.message, /não confirmam plano Free nem saldo grátis/i);
  assert.match(result.message, /compartilhados pela organização/i);
});

test("parses OpenRouter's explicit free-model daily counter and UTC reset only", () => {
  const result = parseOpenRouterFreeModelQuota({ used: 12, limit: 50, remaining: 38 }, Date.parse("2026-12-01T17:00:00Z"));
  const quota = result.quotas["Requisições grátis hoje"];
  assert.equal(quota.used, 12);
  assert.equal(quota.total, 50);
  assert.equal(quota.remaining, 38);
  assert.equal(quota.remainingPercentage, 76);
  assert.equal(quota.resetAt, "2026-12-02T00:00:00.000Z");
  assert.equal(JSON.stringify(result).includes("purchased"), false);
});

test("rejects incomplete or inconsistent OpenRouter free counters instead of inventing a bar", () => {
  assert.equal(parseOpenRouterFreeModelQuota({ used: 1, limit: 50 }).quotas, undefined);
  assert.equal(parseOpenRouterFreeModelQuota({ used: 51, limit: 50, remaining: 0 }).quotas, undefined);
});

test("does not render a quota bar when the provider returns no numeric rate-limit headers", () => {
  const result = parseRateLimitHeaders(new Headers(), { provider: "NVIDIA" });
  assert.equal(result.quotas, undefined);
  assert.match(result.message, /Sem barra estimada/);
});

test("explains that Groq's exact organization limits arrive only in real inference headers", () => {
  const result = parseRateLimitHeaders(new Headers(), { provider: "groq" });
  assert.equal(result.quotas, undefined);
  assert.match(result.message, /respostas reais de inferência/i);
  assert.match(result.message, /compartilhados pela organização/i);
});

test("persists real response snapshots across runtime cache loss and hides them after reset", async () => {
  const headers = new Headers({
    "x-ratelimit-limit-requests": "50",
    "x-ratelimit-remaining-requests": "43",
    "x-ratelimit-reset-requests": "1h",
  });
  const key = "groq:test-connection";
  storedSnapshots.delete(key);
  assert.equal(await saveProviderRateLimitSnapshot("groq", "test-connection", headers, 0), true);
  globalThis._nineRouterProviderRateLimitSnapshots.delete(key);
  const current = await getProviderRateLimitSnapshot("groq", "test-connection", 1000);
  assert.equal(current.quotas["Pedidos por dia (RPD)"].remaining, 43);
  assert.match(current.message, /última resposta real/);
  assert.equal(await getProviderRateLimitSnapshot("groq", "test-connection", 3_600_001), null);
  assert.equal(storedSnapshots.has(key), false);
});
