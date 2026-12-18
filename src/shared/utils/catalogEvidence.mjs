import benchmark from "../../../public/model-benchmark-2026-12-18.json" with { type: "json" };

export const BENCHMARK = benchmark;
export const GROUPS = [
  ["working", "Responding"],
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
export function getCatalogTier(providerId, model, pricing = {}) {
  const id = model.id;
  const rate = pricing[id];
  if (rate === "free" || rate === "paid") return rate;
  if (model.isFree === true || (providerId === "openrouter" && (id.endsWith(":free") || id === "openrouter/free"))) return "free";
  // Account-specific trials and paid plans do not prove per-model pricing.
  if (providerId === "groq" && /^(openai\/gpt-oss-(20|120)b|qwen\/qwen3\.[68]-27b)$/.test(id)) return "free";
  if (providerId === "cloudflare-ai" && id === "@cf/meta/llama-3.1-70b-instruct-fp8-fast") return "free";
  return "unknown";
}
export function catalogState({ disabled, manual, local, historical }) {
  if (disabled) return "disabled";
  if (manual) return manual === "ok" ? "working" : "error";
  if (local?.latestStatus) return ["ok","success"].includes(local.latestStatus) ? "working" : "error";
  return historical?.status || "unknown";
}
