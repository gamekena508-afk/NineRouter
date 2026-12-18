import benchmark from "../../../public/model-benchmark-2026-12-18.json" with { type: "json" };

import audit from "../../../public/model-audit-2026-12-10.json" with { type: "json" };
export const BENCHMARK = benchmark;
export const AUDIT = audit;
export function auditFor(alias) { return audit.rows.filter(r => r.id.startsWith(alias + "/") && ["text","code","multimodal"].includes(r.modality)); }
export function auditState(row) { if (!row) return null; if (row.status === "WORKS") return "working"; if (["DEPRECATED","UNAVAILABLE","RATE_LIMIT","PAYMENT"].includes(row.status)) return "error"; return "unknown"; }
export const GROUPS = [
  ["working", "Responding"],
  ["degraded", "Previously working / current issues"],
  ["error", "Errors / unavailable"],
  ["unknown", "Not tested"],
  ["disabled", "Disabled manually"],
];
export const TIERS = { free: "Free tier", paid: "Paid only", unknown: "Unknown pricing" };
export function benchmarkFor(alias) {
  return benchmark.attempts.filter((a) => a.route.startsWith(alias + "/"));
}
export function modelEvidence(attempts) {
  if (!attempts.length) return null;
  const voice = attempts.filter((a) => a.test === 0);
  const last = voice.at(-1) || attempts.at(-1);
  const successes = attempts.filter((a) => a.status === "ok");
  const errors = attempts.filter((a) => a.status !== "ok");
  return { status: successes.length ? "working" : "error", attempts: attempts.length, successes: successes.length, errors: errors.length,
    lastStatus: last.status, ms: last.ms, firstMs: last.firstMs, slow: last.ms > benchmark.limitMs, date: benchmark.date };
}
export function getCatalogTier(providerId, model, pricing = {}, auditRow = null) {
  const id = model.id;
  const rate = pricing[id];
  if (rate === "free" || rate === "paid") return rate;
  if (auditRow) {
    const e = auditRow.eligibility;
    if (["explicit_free","free_tier_account_unverified","free_trial_conditional_no_current_account_proof"].includes(e) && auditRow.status !== "DEPRECATED") return "free";
    if (["paid","published_paid_no_verified_included_credit"].includes(e)) return "paid";
  }
  if (model.isFree === true || (providerId === "openrouter" && (id.endsWith(":free") || id === "openrouter/free"))) return "free";
  // Account-specific trials and paid plans do not prove per-model pricing.
  if (providerId === "groq" && /^(openai\/gpt-oss-(20|120)b|qwen\/qwen3\.[68]-27b)$/.test(id)) return "free";
  if (providerId === "cloudflare-ai" && id === "@cf/meta/llama-3.1-70b-instruct-fp8-fast") return "free";
  return "unknown";
}
export function catalogState({ disabled, manual, local, historical, auditRow }) {
  if (disabled) return "disabled";
  const proven = historical?.status === "working" || auditState(auditRow) === "working" || Number(local?.lifetimeSuccesses) > 0;
  if (manual) return manual === "ok" ? "working" : proven ? "degraded" : "error";
  if (local?.latestStatus) return ["ok","success"].includes(local.latestStatus) ? "working" : proven ? "degraded" : "error";
  if (historical?.status === "error" && proven) return "degraded";
  return historical?.status || auditState(auditRow) || (proven ? "working" : "unknown");
}
