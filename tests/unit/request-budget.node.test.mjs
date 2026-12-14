import test from "node:test";
import assert from "node:assert/strict";
import { isTlsFailure, requestBudgetSignal, abortStatus } from "../../open-sse/utils/requestBudget.js";
test("TLS errors are infrastructure errors",()=>{
 assert.equal(isTlsFailure(new Error("fetch failed",{cause:{code:"UNABLE_TO_VERIFY_LEAF_SIGNATURE"}})),true);
 assert.equal(isTlsFailure("[502]: fetch failed (cause: CERT_HAS_EXPIRED)"),true);
 assert.equal(isTlsFailure("429 rate limit"),false);
});
test("deadline cancels",async()=>{
 const s=requestBudgetSignal(new AbortController().signal,"10");
 await new Promise(r=>setTimeout(r,30));
 assert.equal(s.aborted,true); assert.equal(abortStatus(s),504);
});
test("client abort propagates; invalid budget preserves signal",()=>{
 const c=new AbortController(); const s=requestBudgetSignal(c.signal,"1000");
 c.abort(); assert.equal(s.aborted,true); assert.equal(abortStatus(s),499);
 assert.equal(requestBudgetSignal(c.signal,"invalid"),c.signal);
});
