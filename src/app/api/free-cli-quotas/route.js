import { NextResponse } from "next/server";
import { getUsageStats } from "@/lib/usageDb";
import { aggregateRoutedFreeCliUsage } from "@/lib/freeCliQuotaCatalog";
import { getLocalCliSessionUsage } from "@/lib/localCliSessionUsage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Public policy + usage seen by this 9Router instance only.
// It does NOT pretend to know the remaining balance in third-party CLI accounts.
export async function GET() {
  try {
    const stats = await getUsageStats("today");
    return NextResponse.json({
      checkedAt: new Date().toISOString(),
      source: "local-9router-usage",
      notice: "Requests/tokens are only traffic routed through this 9Router. Published free caps are not live account balances.",
      items: aggregateRoutedFreeCliUsage(stats?.byProvider || {}),
      sessionHistory: getLocalCliSessionUsage(),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Free CLI quotas unavailable" }, { status: 500 });
  }
}
