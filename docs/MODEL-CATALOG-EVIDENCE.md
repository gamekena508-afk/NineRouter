# Model catalog evidence — 2026-12-18 (V2)

## Scope

521 entries were advertised by the configured router. 49 explicit routes and 170 attempts were recorded across six providers. The benchmark fixture is `public/model-benchmark-2026-12-18.json`. It contains synthetic test metadata, duration, first visible text latency, response character count, finish reason, actual model when returned, and exact outcome. No personal conversation, request headers, connection IDs or credentials are published. The unprefixed Luna alias is a separate observation, never silently attributed to a provider.

Test IDs: 0 voice/irony; 1 Jev survival JSON; 2 promise; 3 long history promise; 4 long history irony; 5 simple memory; 6 independent memory (36 stones); 7 acknowledgement of a delayed roof. Synthetic histories contain 80 events; not a measured context window. The threshold is 4,000 ms for completion; first visible text is separate. Phase A initial screening, B corrected protocol and longer input, C explicit JSON and alternative reasoning, D independent recall. Some routes did not receive every test. Valid text does not certify personality. A slow answer still proves a response. Error or quota does not prove the model is permanently broken. A 400 may be a parameter incompatibility.

## Local observations

`GET /api/models/catalog-evidence?provider=groq` returns local aggregate input/output tokens, recorded cost, request count, maximum observed input (not context capacity), last logged status/time and latest available latency, for the last 30 days. Failure details are limited to the retained 500 records. No prompt text, account or key fields are returned. Usage counts may exclude rejected requests. Log storage and provider reporting may omit tokens; zero recorded cost does not prove a free plan. Router client responses may include safety buffer tokens; database usage is used here. Benchmark attempts lack measured per-call token usage; output character count is not tokens. For input/output text, use the existing authenticated Usage/Console Log interface on your own instance.

## Pricing

- OpenRouter: live Models API explicit numeric pricing; free suffix/free router when live prices are unavailable. No inference from a failed request. Unknown if prices are missing.
- Groq: the four tested Qwen/GPT-OSS text routes are treated as free-tier candidates subject to account limits. See https://console.groq.com/docs/rate-limits.
- Cloudflare Llama 70B: free quota, with paid usage possible beyond allowance. See https://developers.cloudflare.com/workers-ai/platform/pricing/.
- NVIDIA developer program offers free development access, model/account availability varies; unknown until per-model pricing evidence. See https://build.nvidia.com/settings/credits.
- Gemini pricing depends on model and plan; see https://ai.google.dev/gemini-api/docs/pricing. Codex OAuth depends on subscription/entitlement. Unknown when no model-specific proof.
- OpenRouter official references: https://openrouter.ai/collections/free-models/ and https://openrouter.ai/pricing.

Do not automatically change disabled models, routing, combos, or provider accounts from a benchmark. Manual test status in the current view takes precedence, then recent local logs, then historical benchmark. Every recorded issue remains inspectable. Catalog pricing and availability are independent.

## V109 — historical reconciliation
The Kutter V17/V19 generator references a 657-row 2026-12-10 audit. 656 model identifiers were imported; one non-model pending-catalog placeholder was omitted. Historical status, timing, token counts and eligibility are preserved without raw prompts, credentials or account details. Cloudflare: Llama 70B, Mistral Small 24B and Qwen2.5 Coder 32B had HTTP 200; DeepSeek distill and QwQ are deprecated. A fresh 429 does not erase prior success. The provider groups add Previously working / current issues and lifetime successful local log counts. Pending and protocol ambiguity are not permanent model failures. Free tier/trial availability is historical and account-dependent.

Deployment: user-requested interface updates are complete only after building and restarting the actual router serving port 20127, verifying new PID/build/HTTP health and opening the impacted provider page. Preserve data, routes and other services; report any unmet verification explicitly.
