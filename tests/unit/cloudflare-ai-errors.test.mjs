import test from "node:test";
import assert from "node:assert/strict";
import { parseCloudflareAiDailyUsage } from "../../open-sse/services/usage/cloudflare-ai.js";

test("identifies a Cloudflare Analytics permission error without exposing provider details", () => {
  const result = parseCloudflareAiDailyUsage({ errors: [{ message: "not authorized to access this resource" }] });
  assert.match(result.message, /Account Analytics:Read/);
  assert.doesNotMatch(result.message, /not authorized/i);
});

test("distinguishes a GraphQL query/schema error from missing permissions", () => {
  const result = parseCloudflareAiDailyUsage({ errors: [{ message: "Cannot query field 'invalidField'" }] });
  assert.match(result.message, /incompatibilidade de campo ou filtro/);
  assert.doesNotMatch(result.message, /Account Analytics:Read/);
});

test("keeps unclassified Cloudflare GraphQL failures non-specific", () => {
  const result = parseCloudflareAiDailyUsage({ errors: [{ message: "request failed" }] });
  assert.match(result.message, /Confira o acesso Analytics/);
});
