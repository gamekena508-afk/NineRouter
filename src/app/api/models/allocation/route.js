import { allocationSnapshot } from "@/shared/utils/celiaAllocation.mjs";
import inventory from "../../../../../docs/allocation-catalog.json";
export const dynamic = "force-dynamic";
export function GET() {
  return Response.json({...allocationSnapshot(), inventory:inventory.rows, lastTest:inventory.date, release:process.env.NEXT_PUBLIC_ALLOCATION_BUILD}, {headers:{"Cache-Control":"no-store"}});
}
