"use client";
import Link from "next/link";
import { useState } from "react";
import { BENCHMARK } from "@/shared/utils/catalogEvidence.mjs";
export default function ModelEvidencePage(){
 const [filter,setFilter]=useState("");
 const rows=BENCHMARK.attempts.filter(a=>a.route.toLowerCase().includes(filter.toLowerCase()));
 const routes=new Set(BENCHMARK.attempts.map(a=>a.route));
 return <div className="space-y-5">
 <h1 className="text-2xl font-semibold">Model evidence &amp; benchmark</h1>
 <div className="rounded-xl border border-border bg-card p-4 space-y-2"><p>{routes.size} tested routes / {BENCHMARK.catalogSize} catalog entries · {BENCHMARK.attempts.length} attempts · {BENCHMARK.date}</p><p className="text-sm text-text-muted">4,000 ms target for the complete response. Synthetic tests; historical observations, not a live SLA. Error, quota and timeout are separate from model quality.</p><a className="text-primary underline" href="/model-benchmark-2026-12-18.json" download>Download machine-readable benchmark</a><p><Link className="text-primary underline" href="/dashboard/providers">Provider catalog and live evidence</Link> · <Link className="text-primary underline" href="/dashboard/usage">Local input/output logs</Link></p><p className="text-sm">Local API: <code>/api/models/catalog-evidence?provider=groq</code> · Last 30 days, aggregate only; no account IDs, secrets or prompt text. See repository docs/MODEL-CATALOG-EVIDENCE.md.</p></div>
 <input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Filter by route" className="w-full rounded border border-border bg-background p-2"/>
 <div className="overflow-x-auto rounded-xl border border-border"><table className="w-full text-xs text-left"><thead className="bg-sidebar"><tr>{["Route","Phase / test","Result","First text (ms)","Complete (ms)","Output chars","Actual model"].map(x=><th key={x} className="p-2">{x}</th>)}</tr></thead><tbody>{rows.map((a,i)=><tr key={i} className="border-t border-border"><td className="p-2">{a.route}</td><td>{a.phase} / {a.test}</td><td className={a.status==="ok"?"text-green-500":"text-red-500"}>{a.status}</td><td>{a.firstMs??"—"}</td><td className={a.ms>4000?"text-amber-500":""}>{a.ms}</td><td>{a.outputChars}</td><td>{a.actualModel||"—"}</td></tr>)}</tbody></table></div>
 <p className="text-xs text-text-muted">Tests: 0 voice; 1 survival JSON; 2 promise; 3 long promise; 4 long irony; 5 simple recall; 6 independent recall; 7 delayed roof. Per-call token counts were not captured in this benchmark.</p></div>
}
