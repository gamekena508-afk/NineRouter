import { PROVIDER_MODELS } from "../open-sse/config/providerModels.js";
import { allocationSnapshot, validateAllocation } from "../src/shared/utils/celiaAllocation.mjs";
import { AUDIT, BENCHMARK } from "../src/shared/utils/catalogEvidence.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const { fronts, deadlineMs } = allocationSnapshot();
validateAllocation(fronts);
assert.equal(deadlineMs,4000);
const registry = new Map();
for (const [alias, models] of Object.entries(PROVIDER_MODELS))
  for (const model of models) {
    const id = (alias==="cloudflare"?"cf":alias)+"/"+model.id;
    const entry=registry.get(id) || {count:0, modality:model.type || "unknown"};
    entry.count++;
    registry.set(id,entry);
  }
const audit=new Map(AUDIT.rows.map(r=>[r.id,r]));
const snapshot=JSON.parse(readFileSync(new URL("../docs/allocation-snapshot-2026-12-18.json",import.meta.url),"utf8"));
const historical=new Map(snapshot.rows.map(r=>[r.id,r]));
assert.equal(historical.size,716);
const ids=new Set([...registry.keys(),...audit.keys(),...BENCHMARK.attempts.map(a=>a.route),...historical.keys()]);
const rows=[...ids].sort().map(id=>{
 const old=audit.get(id), prior=historical.get(id), attempts=BENCHMARK.attempts.filter(a=>a.route===id);
 const status=attempts.length ? (attempts.some(a=>a.status==="ok")?"working":"error"):"pending";
 const evidence=old?.eligibility||"unknown";
 const offer=evidence==="explicit_free"?"free":evidence.startsWith("free")?"conditional":evidence.startsWith("paid")||evidence.startsWith("published_paid")?"paid":prior?.offer||"unknown";
 const front=Object.keys(fronts).find(f=>fronts[f].includes(id));
 if(front) {assert.equal(status,"working"); assert.notEqual(offer,"paid")}
 return {id,registryEntries:registry.get(id)?.count||0,modality:old?.modality||registry.get(id)?.modality||prior?.modality||"unknown",offer,history:old?.status||prior?.audit||"unknown",benchmark:status,attempts:attempts.length,front:front||null,snapshotState:prior?.state||null,snapshotOffer:prior?.offer||null};
});
for(const id of Object.values(fronts).flat())assert(ids.has(id));
const matrix=["P","F","—"].flatMap(personagem=>["P","F","—"].map(dev=>({personagem,dev,allowed:personagem==="—"||dev==="—"})));
assert.equal(matrix.filter(x=>!x.allowed).length,4);
const result=JSON.stringify({date:BENCHMARK.date,deadlineMs,fronts,matrix,registryUnique:registry.size,benchmarkCatalog:BENCHMARK.catalogSize,snapshotCount:historical.size,snapshotSha256:snapshot.sha256,rows},null,2)+"\n";
const file=new URL("../docs/allocation-catalog.json",import.meta.url);
if(process.argv.includes("--write"))writeFileSync(file,result);
else assert.equal(readFileSync(file,"utf8"),result,"Refresh catalog after checking the diff");
console.log({registryUnique:registry.size,union:ids.size,active:rows.filter(r=>r.front).length});

