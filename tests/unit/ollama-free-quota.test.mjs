import test from "node:test";
import assert from "node:assert/strict";
import { parseOllamaFreeQuota } from "../../open-sse/services/usage/misc.js";

test("renders only a monthly included balance when the API explicitly identifies Free", () => {
  const result = parseOllamaFreeQuota({
    plan: "Free",
    included: {
      balance_usd: 3,
      allowance_usd: 5,
      period: { until: "2027-01-01T00:00:00Z" },
    },
    purchased: { balance_usd: 1000 },
  });
  const quota = result.quotas["Franquia incluída mensal grátis"];
  assert.equal(quota.total, 5);
  assert.equal(quota.used, 2);
  assert.equal(quota.remaining, 3);
  assert.equal(quota.resetAt, "2027-01-01T00:00:00.000Z");
  assert.equal(JSON.stringify(result).includes("1000"), false);
});

test("does not treat an unclassified included balance as a Free-plan quota", () => {
  const result = parseOllamaFreeQuota({
    included: { balance_usd: 45, allowance_usd: 60 },
    purchased: { balance_usd: 900 },
  });
  assert.deepEqual(result.quotas, []);
  assert.match(result.message, /não identifica se este saldo pertence ao plano Free/);
  assert.equal(JSON.stringify(result).includes("900"), false);
});

test("shows legacy session and weekly quota windows returned directly by Ollama", () => {
  const result = parseOllamaFreeQuota({
    plan: "Free",
    included: {
      session: { remaining_percent: 70, resets_at: "2026-12-01T18:00:00Z" },
      weekly: { remaining_percent: 0, resets_at: "2026-12-08T00:00:00Z" },
    },
    purchased: { balance_usd: 500 },
  });
  assert.equal(result.quotas["Janela de sessão grátis"].remainingPercentage, 70);
  assert.equal(result.quotas["Janela semanal grátis"].remainingPercentage, 0);
  assert.equal(JSON.stringify(result).includes("500"), false);
});

test("does not label legacy windows as free when the API does not identify the plan", () => {
  const result = parseOllamaFreeQuota({
    included: { session: { remaining_percent: 70 }, weekly: { remaining_percent: 25 } },
  });
  assert.deepEqual(result.quotas, []);
  assert.match(result.message, /não retornou uma cota grátis numérica reconhecida/);
});

test("reports a zero included allowance without creating a zero-over-zero bar", () => {
  const result = parseOllamaFreeQuota({ included: { balance_usd: 0, allowance_usd: 0 }, purchased: { balance_usd: 80 } });
  assert.deepEqual(result.quotas, []);
  assert.match(result.message, /0 de franquia incluída/);
  assert.equal(JSON.stringify(result).includes("80"), false);
});
