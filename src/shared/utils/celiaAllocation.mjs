import audit from "../../../public/model-audit-2026-12-10.json" with { type: "json" };
import evidence from "../../../public/model-benchmark-2026-12-18.json" with { type: "json" };

const candidates = {
  personagem: ["cx/gpt-6-luna","nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b","nvidia/nvidia/nemotron-3.5-lightning-30b-a3b","nvidia/nvidia/nemotron-3.5-bolt-e4b","cx/gpt-5.6-luna"],
  dev: ["groq/openai/gpt-oss-120b","groq/qwen/qwen3.8-27b","groq/openai/gpt-oss-20b","cf/@cf/qwen/qwen2.5-coder-32b-instruct","groq/qwen/qwen3.6-27b","cf/@cf/mistralai/mistral-small-3.1-24b-instruct","cf/@cf/meta/llama-3.1-70b-instruct-fp8-fast"]
};
const provider = id => ({codex:"cx",cloudflare:"cf",nv:"nvidia"})[id.split("/")[0]] || id.split("/")[0];
export function validateAllocation(plan) {
  if (!plan || Object.keys(plan).sort().join() !== "dev,personagem") throw Error("Invalid fronts");
  const seen = new Set();
  for (const routes of Object.values(plan)) {
    if (!Array.isArray(routes) || !routes.length || routes.some(r=>typeof r !== "string" || !/^[a-z0-9-]+\/\S+$/.test(r)) || new Set(routes).size!==routes.length) throw Error("Invalid routes");
    const providers = new Set(routes.map(provider));
    if (providers.size>2) throw Error("Too many providers");
    for (const p of providers) {
      if (seen.has(p)) throw Error("Shared provider");
      seen.add(p);
    }
  }
  return true;
}
const paid = new Set(audit.rows.filter(r=>/^(paid|published_paid)/.test(r.eligibility)).map(r=>r.id));
const fronts = Object.fromEntries(Object.entries(candidates).map(([front,ids])=>[front,ids.filter(id=>!paid.has(id) && 
  [0,1,2].every(test=>evidence.attempts.some(a=>a.route===id && a.test===test && a.status==="ok" && a.ms<=4000 && a.finish!=="length")))]));
validateAllocation(fronts);
const state = globalThis[Symbol.for("router.allocation.v1")] ??= {events:[],until:new Map()};
export function resetAllocation(){state.events.length=0;state.until.clear()}
export function allocationSnapshot(){
  return {fronts,deadlineMs:4000,events:state.events.slice(-100),benchmarkDate:evidence.date,catalogSize:evidence.catalogSize,
    startedAt:new Date(Date.now()-process.uptime()*1000).toISOString(),build:process.env.NEXT_PUBLIC_ALLOCATION_BUILD || "development"};
}
function checkPayload(raw, body) {
  const stream = body.stream === true;
  if (stream && !raw.trimEnd().endsWith("data: [DONE]")) throw Error("unfinished stream");
  const packets = stream ? raw.split(/\r?\n/).filter(l=>l.startsWith("data:") && l.slice(5).trim()!=="[DONE]").map(l=>JSON.parse(l.slice(5))) : [JSON.parse(raw)];
  let text="", end, usage;
  const calls = new Map();
  for (const packet of packets) {
    if(packet.error) throw Error("upstream error");
    usage=packet.usage || usage;
    const c=packet.choices?.[0];
    if(!c) continue;
    end=c.finish_reason || end;
    const msg=c.message || c.delta;
    text+=msg?.content || "";
    for(const [i,t] of (msg?.tool_calls || []).entries()){
      const key=t.index??i, call=calls.get(key)||{name:"",args:""};
      call.name+=t.function?.name||"";call.args+=t.function?.arguments||"";calls.set(key,call);
    }
  }
  if(!["stop","tool_calls"].includes(end) || (!text.trim()&&!calls.size)) throw Error("incomplete");
  for(const call of calls.values()){
    if(!body.tools?.some(t=>t.function?.name===call.name)) throw Error("undeclared tool");
    const args=JSON.parse(call.args);
    if(!args||typeof args!=="object"||Array.isArray(args)) throw Error("arguments");
  }
  if(!calls.size && ["json_object","json_schema"].includes(body.response_format?.type)){
    const obj=JSON.parse(text);
    if(!obj||typeof obj!=="object"||Array.isArray(obj)) throw Error("object required");
  }
  return usage;
}
const tokens = value => Number.isSafeInteger(value) && value>=0 ? value : null;
const fail = status=>Response.json({error:{message:"Allocated route unavailable",code:status}},{status});
export async function routeAllocated({body,headers,signal,send,started=performance.now()}){
  const front=({"celia-personagem":"personagem","celia-dev":"dev"})[body.model];
  if(!front || !Array.isArray(fronts[front]))return fail(400);
  const ms=Number(headers.get("x-celia-budget-ms")??4000);
  if(!Number.isFinite(ms)||ms<=0)return fail(504);
  const deadline=started+Math.min(4000,ms);
  const supplied=headers.get("x-celia-trace-id")||"";
  const traceId=/^[a-f0-9-]{16,64}$/i.test(supplied)?supplied:crypto.randomUUID();
  let status=503,attempt=0;
  for(const model of fronts[front]){
    const now=performance.now(),remaining=deadline-now;
    if(signal?.aborted)return fail(499);
    if(remaining<=0)return fail(504);
    if(attempt && remaining<350)break;
    if([provider(model),model].some(k=>state.until.get(k)>now))continue;
    const fallback=attempt++>0;
    const controller=new AbortController();
    const combined=signal?AbortSignal.any([signal,controller.signal]):controller.signal;
    const limit=!fallback && remaining>2500?remaining-1100:remaining;
    let timer,usage,ttftMs=null;
    const cancel=()=>controller.abort();
    try{
      const timeout=new Promise((_,reject)=>{
        combined.addEventListener("abort",()=>reject(Error("aborted")),{once:true});
        timer=setTimeout(cancel,limit);
      });
      const work=async()=>{
        const outgoing={...body,model};
        const cap=front==="personagem"?256:(body.tools?.length?768:1536);
        const key="max_completion_tokens" in body?"max_completion_tokens":"max_tokens";
        outgoing[key]=Math.min(cap,Number.isSafeInteger(body[key]) && body[key]>0?body[key]:cap);
        if(key==="max_completion_tokens")delete outgoing.max_tokens;
        // Do not override other applications or enable provider reasoning by default.
        if(model.startsWith("groq/openai/gpt-oss-"))outgoing.reasoning_effort="low";
        if(model.startsWith("cx/"))outgoing.reasoning_effort="low";
        if(body.stream===true)outgoing.stream_options={...body.stream_options,include_usage:true};
        const response=await send(outgoing,model,combined);
        if(!response.ok){await response.body?.cancel();return {status:response.status}}
        const reader=response.body.getReader(), decoder=new TextDecoder();
        let raw="";
        const stop=()=>reader.cancel().catch(()=>{});
        combined.addEventListener("abort",stop,{once:true});
        try{
          while(true){
            const {value,done}=await reader.read();
            if(done)break;
            ttftMs??=Math.round(performance.now()-now);
            raw+=decoder.decode(value,{stream:true});
            if(raw.length>8000000)throw Error("response size");
          }
          raw+=decoder.decode();
        }finally{combined.removeEventListener("abort",stop); reader.releaseLock()}
        return {raw,status:200};
      };
      const result=await Promise.race([work(),timeout]);
      status=result.status;
      if(status===200){
        usage=checkPayload(result.raw,body);
        if(performance.now()>=deadline || combined.aborted){status=504;return fail(status)}
        return new Response(result.raw,{headers:{"Content-Type":body.stream?"text/event-stream":"application/json","X-Celia-Trace-Id":traceId,"X-Celia-Model":model,"X-Celia-Fallback":String(fallback),"Cache-Control":"no-store"}});
      }
    }catch{status=signal?.aborted?499:combined.aborted?504:502}
    finally{
      clearTimeout(timer);
      if(status!==200)cancel();
      state.events.push({at:new Date().toISOString(),traceId,front,model,status,ms:Math.round(performance.now()-now),ttftMs,
        inputTokens:tokens(usage?.prompt_tokens),outputTokens:tokens(usage?.completion_tokens),cachedTokens:tokens(usage?.prompt_tokens_details?.cached_tokens),fallback});
      if(state.events.length>100)state.events.shift();
    }
    if(status===499)return fail(status);
    if(status===400 && !body.tools && !body.response_format)break;
    if([401,403,429].includes(status))state.until.set(provider(model),performance.now()+60000);
    else if(status===404||status>=500)state.until.set(model,performance.now()+(status===404?300000:15000));
    if(![400,401,403,404,408,422,429].includes(status)&&status<500)break;
  }
  return fail(performance.now()>=deadline?504:status);
}

