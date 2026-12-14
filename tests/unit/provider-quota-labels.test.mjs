import test from "node:test";
import assert from "node:assert/strict";
import {
  getAvailableQuotaLabel,
  getDepletedQuotaLabel,
} from "../../src/app/(dashboard)/dashboard/usage/components/ProviderLimits/quotaBarLabels.js";

test("identifies Groq rate headers as API limits without calling them free balance", () => {
  assert.equal(getAvailableQuotaLabel("groq"), "Limites da API · saldo Free não confirmado");
  assert.equal(getDepletedQuotaLabel("Groq"), "Limites da API esgotados");
});

test("keeps provider quota bars labeled as quota for other providers", () => {
  assert.equal(getAvailableQuotaLabel("openrouter"), "Cota disponível");
  assert.equal(getDepletedQuotaLabel("cloudflare-ai"), "Cota esgotada");
});
