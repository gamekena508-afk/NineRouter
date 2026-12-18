import { NextResponse } from "next/server";
import { getAdapter } from "@/lib/db/driver.js";
import { resolveProviderId, getProviderAlias } from "@/shared/constants/providers";
export const dynamic = "force-dynamic";
export async function GET(request) {
  const provider = new URL(request.url).searchParams.get("provider");
  if (!provider || provider.length > 160) return NextResponse.json({error:"Provider required"},{status:400});
  const id = resolveProviderId(provider);
  const alias = getProviderAlias(id);
  try {
    const db = await getAdapter();
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    const usage = db.all(`SELECT model, COUNT(*) AS requests, SUM(promptTokens) AS inputTokens, SUM(completionTokens) AS outputTokens, MAX(timestamp) AS timestamp, MAX(promptTokens) AS maxInput, SUM(cost) AS cost FROM usageHistory WHERE provider IN (?,?) AND timestamp >= ? GROUP BY model`, [id, alias, since]);
    const lifetime = db.all(`SELECT model, COUNT(*) AS successes, MAX(timestamp) AS lastSuccessAt FROM usageHistory WHERE provider IN (?,?) AND status IN ('ok','success') GROUP BY model`, [id,alias]);
    const latest = db.all(`SELECT model,status,timestamp FROM usageHistory WHERE provider IN (?,?) AND timestamp >= ? ORDER BY timestamp DESC LIMIT 5000`, [id,alias,since]);
    const details = db.all(`SELECT model,status,timestamp,data FROM requestDetails WHERE provider IN (?,?) AND timestamp >= ? ORDER BY timestamp DESC LIMIT 500`, [id,alias,since]);
    const models = Object.create(null);
    for (const row of usage) models[row.model] = {...row};
    for (const row of lifetime) Object.assign(models[row.model] ||= {}, {lifetimeSuccesses:row.successes,lastSuccessAt:row.lastSuccessAt});
    for (const row of latest) {
      const item = models[row.model] ||= {};
      if (!item.latestAt) Object.assign(item,{latestAt:row.timestamp,latestStatus:row.status});
    }
    for (const row of details) {
      const item = models[row.model] ||= {};
      if (!item.latestAt || row.timestamp > item.latestAt) Object.assign(item,{latestAt:row.timestamp,latestStatus:row.status});
      item.detailCount = (item.detailCount || 0) + 1;
      if (row.status === "error") item.detailErrors = (item.detailErrors || 0) + 1;
      if (item.latestLatencyMs == null) {
        try { const l=JSON.parse(row.data).latency || {}; const ms=l.totalMs ?? l.total ?? l.durationMs; if (typeof ms === "number" && Number.isFinite(ms) && ms >= 0) item.latestLatencyMs=ms; } catch {}
      }
    }
    let pricing = {};
    if (id === "openrouter") {
      try {
        const res=await fetch("https://openrouter.ai/api/v1/models",{next:{revalidate:3600},signal:AbortSignal.timeout(5000)});
        if(res.ok) for(const m of (await res.json()).data || []) {
          const p=m.pricing;
          if (!p || p.prompt == null || p.completion == null || p.prompt === "" || p.completion === "") continue;
          const rates=[p.prompt,p.completion,p.request].filter(v=>v!=null && v!=="").map(Number);
          if(rates.every(v=>Number.isFinite(v)&&v>=0)) pricing[m.id]=rates.some(v=>v>0)?"paid":"free";
        }
      } catch {}
    }
    return NextResponse.json({provider:id,period:"30d",models,pricing,pricingSource:id==="openrouter"?"OpenRouter models API (when reachable)":null});
  } catch {
    return NextResponse.json({error:"Local evidence unavailable"},{status:503});
  }
}
