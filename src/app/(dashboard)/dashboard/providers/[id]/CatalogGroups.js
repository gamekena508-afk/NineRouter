"use client";
import { useEffect,useState } from "react";
import { benchmarkFor,auditFor,modelEvidence,getCatalogTier,catalogState,GROUPS,TIERS } from "@/shared/utils/catalogEvidence.mjs";
export function useCatalogEvidence(providerId,alias) {
 const [data,setData]=useState({providerId:null,models:{},pricing:{},catalog:[]});
 useEffect(()=>{
   let active=true;
   setData({providerId,models:{},pricing:{},catalog:[],loading:true});
   Promise.allSettled([
    fetch("/api/models/catalog-evidence?provider="+encodeURIComponent(providerId),{cache:"no-store"}).then(r=>{if(!r.ok)throw Error();return r.json()}),
    fetch("/api/v1/models",{cache:"no-store"}).then(r=>{if(!r.ok)throw Error();return r.json()})
   ]).then(([e,c])=>{
     if(!active)return;
     const evidence=e.status==="fulfilled"?e.value:{};
     const catalog=c.status==="fulfilled"?(c.value.data||[]).filter(m=>m.id?.startsWith(alias+"/")).map(m=>({id:m.id.slice(alias.length+1),name:m.name||m.id.slice(alias.length+1),kind:m.kind,contextWindow:m.capabilities?.contextWindow})): [];
     setData({providerId,models:evidence.models||{},pricing:evidence.pricing||{},catalog,error:e.status==="rejected",catalogError:c.status==="rejected"});
   });
   return ()=>{active=false};
 },[providerId,alias]);
 return data.providerId===providerId?data:{models:{},pricing:{},catalog:[],loading:true};
}
export default function CatalogGroups({providerId,alias,rows,disabledIds,manual,evidence,renderRow,renderDisabled}) {
 const [search,setSearch]=useState("");
 const [tier,setTier]=useState("all");
 const [status,setStatus]=useState("all");
 const tests=benchmarkFor(alias);
 const auditRows=new Map(auditFor(alias).map(r=>[r.id,r]));
 const all=rows.map(model=>{
   const historical=modelEvidence(tests.filter(a=>a.route===alias+"/"+model.id));
   const local=evidence.models[model.id]||evidence.models[alias+"/"+model.id];
   const auditRow=auditRows.get(alias+"/"+model.id);
   const price=getCatalogTier(providerId,model,evidence.pricing,auditRow);
   return {model,historical,local,price,auditRow,state:catalogState({disabled:disabledIds.includes(model.id),manual:manual[model.id],local,historical,auditRow})};
 });
 const filtered=all.filter(x=>(tier==="all"||x.price===tier)&&(status==="all"||x.state===status)&&(`${x.model.id} ${x.model.name||""}`.toLowerCase().includes(search.toLowerCase())));
 return <div className="w-full space-y-4">
   <div className="flex flex-wrap gap-2 items-center">
     <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search models" className="rounded border border-border bg-background px-3 py-2 text-sm"/>
     <select value={tier} onChange={e=>setTier(e.target.value)} className="rounded border border-border bg-background px-3 py-2 text-sm"><option value="all">All pricing</option>{Object.entries(TIERS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
     <select value={status} onChange={e=>setStatus(e.target.value)} className="rounded border border-border bg-background px-3 py-2 text-sm"><option value="all">All statuses</option>{GROUPS.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
     <a className="text-primary text-sm underline" href="/dashboard/model-evidence">Benchmark &amp; evidence</a>
   </div>
   <p className="text-xs text-text-muted">Last observed status. Historical audit: 10 Dec; benchmark: 18 Dec; local logs: last 30 days + lifetime successes. Free tier can have quotas. Unknown pricing may be billable. Disabled models stay disabled. {evidence.loading?"Loading local evidence…":evidence.error?"Local logs unavailable.":""} {evidence.catalogError?"Live catalog unavailable; showing known models.":""}</p>
   {GROUPS.map(([key,label])=>{const list=filtered.filter(x=>x.state===key);if(status!=="all"&&status!==key)return null;return <details key={key} open={key==="working"||key==="degraded"||key==="error"||status!=="all"} className="rounded-lg border border-border p-3"><summary className="cursor-pointer font-medium">{label} ({list.length})</summary><div className="mt-3 grid gap-2 grid-cols-1 xl:grid-cols-2">{list.map(x=><div key={x.model.id} className="min-w-0 rounded-lg bg-sidebar/30 p-2">
     {key==="disabled"?renderDisabled(x.model):renderRow(x.model)}
     <div className="flex flex-wrap gap-x-3 gap-y-1 px-1 pt-2 text-xs text-text-muted">
     <span className={x.price==="free"?"text-green-600 dark:text-green-400":x.price==="paid"?"text-amber-600 dark:text-amber-400":""}>{TIERS[x.price]}</span>
     {x.historical&&<span>Benchmark: {x.historical.successes}/{x.historical.attempts} · {x.historical.ms} ms · {x.historical.lastStatus}{x.historical.slow?" · >4s":""}{x.historical.errors?" · "+x.historical.errors+" issues":""}</span>}
     {x.auditRow&&<span className="block">Audit 10 Dec: {x.auditRow.status}{x.auditRow.http?" · HTTP "+x.auditRow.http:""}{x.auditRow.total_ms?" · "+x.auditRow.total_ms+" ms":""}{x.auditRow.ttft_ms?" · TTFT "+x.auditRow.ttft_ms+" ms":""}{x.auditRow.prompt_tokens?" · "+x.auditRow.prompt_tokens+" input tokens":""}{x.auditRow.completion_tokens?" · "+x.auditRow.completion_tokens+" output tokens":""}{x.auditRow.requires_retest_for_model_verdict==="True"?" · retest needed":""}</span>}
     {x.local?.lifetimeSuccesses>0&&<span>Historical successful log entries: {x.local.lifetimeSuccesses} · last success {x.local.lastSuccessAt?.slice(0,16)} UTC</span>}
     {x.local&&<span>Logs: {x.local.requests??0} requests · {x.local.inputTokens??0} in / {x.local.outputTokens??0} out · max input {x.local.maxInput??"—"} · last {x.local.latestStatus??"—"} {x.local.latestAt?.slice(0,16)} UTC{Number.isFinite(x.local.latestLatencyMs)?" · "+x.local.latestLatencyMs+" ms":""}</span>}
     {manual[x.model.id]&&<span>Manual test: {manual[x.model.id]}</span>}
     {(x.model.contextWindow||x.auditRow?.declared_context)&&<span>Declared context: {x.model.contextWindow||x.auditRow?.declared_context}</span>}
     </div></div>)}{!list.length&&<p className="text-xs text-text-muted">No matching models.</p>}</div></details>})}
 </div>
}
