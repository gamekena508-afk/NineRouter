import test from "node:test";
import assert from "node:assert/strict";
import { BENCHMARK,benchmarkFor,modelEvidence,getCatalogTier,catalogState } from "../../src/shared/utils/catalogEvidence.mjs";
test("historical benchmark exact route and sample counts",()=>{
assert.equal(BENCHMARK.attempts.length,170);
assert.equal(new Set(BENCHMARK.attempts.map(a=>a.route)).size,49);
assert.ok(benchmarkFor("cx").every(a=>a.route.startsWith("cx/")));
assert.equal(modelEvidence(benchmarkFor("groq").filter(a=>a.route==="groq/openai/gpt-oss-20b")).status,"working");
assert.equal(modelEvidence(benchmarkFor("nvidia").filter(a=>a.route==="nvidia/google/gemma-3-12b-it")).status,"error");
});
test("availability and independent pricing",()=>{
assert.equal(catalogState({disabled:true,manual:"ok"}),"disabled");
assert.equal(catalogState({local:{latestStatus:"error"},historical:{status:"working"}}),"error");
assert.equal(catalogState({manual:"ok",local:{latestStatus:"error"}}),"working");
assert.equal(catalogState({}),"unknown");
assert.equal(getCatalogTier("openrouter",{id:"example:free"}),"free");
assert.equal(getCatalogTier("openrouter",{id:"example"},{example:"paid"}),"paid");
assert.equal(getCatalogTier("nvidia",{id:"example"}),"unknown");
});
