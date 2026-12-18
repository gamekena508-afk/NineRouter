import test from "node:test";
import assert from "node:assert/strict";
import { validateAllocation, routeAllocated, resetAllocation } from "../../src/shared/utils/celiaAllocation.mjs";

const valid = { personagem: ["codex/model-a", "nvidia/model-b"], dev: ["groq/model-c", "cloudflare/model-d"] };
const response = (value = "ok") => new Response(JSON.stringify({ choices: [{ finish_reason:"stop", message: { content: value } }] }), {
  status: 200, headers: { "content-type": "application/json" },
});
const req = (body = {}) => ({ model: "celia-personagem", messages: [{ role: "user", content: "olá" }], ...body });
const headers = (budget = "4000") => new Headers({ "X-Celia-Budget-Ms": budget, "X-Celia-Trace-Id": "test-trace" });

test("allocation validates exclusive two-provider fronts", () => {
  resetAllocation();
  assert.equal(validateAllocation(valid), true);
  for (const fronts of [
    { ...valid, dev: ["groq/a","cf/b","cx/c"] },
    { ...valid, dev: ["groq/model-c", "codex/model-a"] },
    { ...valid, personagem: ["bad"] },
    { ...valid, extra: [] },
  ]) assert.throws(() => validateAllocation(fronts));
});

test("front aliases select allocated routes without rewriting request tools", async () => {
  resetAllocation();
  const seen = [];
  const body = req({ tools: [{ type: "function", function: { name: "x" } }], tool_choice: "auto" });
  const result = await routeAllocated({ body, headers: headers(), signal: new AbortController().signal,
    send: async (b, model) => { seen.push([b, model]); return response(); } });
  assert.equal(result.status, 200);
  assert.equal(seen[0][1], "cx/gpt-6-luna");
  assert.deepEqual(seen[0][0].tools, body.tools);
});

test("fallback stays within allocated front and preserves complete JSON", async () => {
  resetAllocation();
  const seen = [];
  const body = req({ response_format: { type: "json_object" } });
  const result = await routeAllocated({ body, headers: headers(), signal: new AbortController().signal,
    send: async (b, model) => { seen.push(model); return model === "cx/gpt-6-luna" ? new Response("busy", { status: 503 }) : response("{}"); } });
  assert.equal(result.status, 200);
  assert.deepEqual(seen, ["cx/gpt-6-luna","nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b"]);
  assert.deepEqual(JSON.parse(await result.text()), JSON.parse(await response("{}").text()));
});

test("deadline returns gateway timeout and aborts upstream", async () => {
  resetAllocation();
  let observedSignal;
  const result = await routeAllocated({ body: req(), headers: headers("10"), signal: new AbortController().signal,
    send: async (_b, _m, signal) => { observedSignal = signal; return new Promise(() => {}); } });
  assert.equal(result.status, 504);
  assert.equal(observedSignal.aborted, true);
});

test("client abort propagates and does not fall back", async () => {
  resetAllocation();
  const controller = new AbortController();
  let count = 0;
  const pending = routeAllocated({ body: req(), headers: headers(), signal: controller.signal,
    send: async () => { count++; return new Promise(() => {}); } });
  controller.abort();
  const result = await pending;
  assert.equal(result.status, 499);
  assert.equal(count, 1);
});

test("unknown alias returns 400", async () => {
  resetAllocation();
  const result = await routeAllocated({ body: req({ model: "celia-unknown" }), headers: headers(),
    signal: new AbortController().signal, send: async () => response() });
  assert.equal(result.status, 400);
});
test("Dev quota opens provider circuit, including other Groq models",async()=>{
 resetAllocation();
 const ids=[];
 const res=await routeAllocated({body:req({model:"celia-dev"}),headers:headers(),send:async(_,id)=>{
 ids.push(id);return ids.length===1?new Response("",{status:429}):response()}});
 assert.equal(res.status,200);
 assert.deepEqual(ids.map(id=>id.split("/")[0]),["groq","cf"]);
});
test("invalid JSON, truncated completions and 404 never pass as success",async()=>{
 resetAllocation();let i=0;
 const res=await routeAllocated({body:req({response_format:{type:"json_object"}}),headers:headers(),send:async()=>{
 return [new Response("",{status:404}),response("oops"),new Response('{"choices":[{"finish_reason":"length","message":{"content":"{}"}}]}'),response("{}")][i++]}});
 assert.equal(res.status,200);assert.equal(i,4);
});
test("incomplete SSE times out before a single byte is delivered",async()=>{
 resetAllocation();
 const res=await routeAllocated({body:req({stream:true}),headers:headers("50"),send:async()=>new Response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode("data: {}\n\n"))}}))});
 assert.equal(res.status,504);
});
test("complete SSE with tool calls and usage has bounded output and safe telemetry", async()=>{
 resetAllocation();
 const {allocationSnapshot}=await import("../../src/shared/utils/celiaAllocation.mjs");
 const tools=[{type:"function",function:{name:"sum"}}];
 const body=req({model:"celia-dev",stream:true,tools,max_tokens:99999});
 const payload={choices:[{delta:{tool_calls:[{index:0,function:{name:"sum",arguments:'{"n":1}'}}]},finish_reason:"tool_calls"}],usage:{prompt_tokens:12,completion_tokens:2,prompt_tokens_details:{cached_tokens:4}}};
 const result=await routeAllocated({body,headers:headers(),send:async b=>{
   assert.equal(b.max_tokens,768);
   assert.equal(b.reasoning_effort,"low");
   assert.equal(b.stream_options.include_usage,true);
   return new Response("data: "+JSON.stringify(payload)+"\n\ndata: [DONE]\n\n");
 }});
 assert.equal(result.status,200);
 const event=allocationSnapshot().events.at(-1);
 assert.equal(event.inputTokens,12);assert.equal(event.cachedTokens,4);
 assert(!JSON.stringify(event).includes("olá"));
});
test("reject incomplete tools and undeclared calls before forwarding",async()=>{
 resetAllocation();let n=0;
 const result=await routeAllocated({body:req({tools:[{type:"function",function:{name:"read"}}]}),headers:headers(),send:async()=>{
   n++;return Response.json({choices:[{message:{tool_calls:[{function:{name:n===1?"other":"read",arguments:n===2?"{":"{}"}}]},finish_reason:"tool_calls"}]});
 }});
 assert.equal(result.status,200);assert.equal(n,3);
});
test("provider aliases cannot cross fronts",()=>{
 assert.throws(()=>validateAllocation({personagem:["cx/one"],dev:["codex/two"]}));
 assert.throws(()=>validateAllocation({personagem:["cf/one"],dev:["cloudflare/two"]}));
});
