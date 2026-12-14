import { Suspense } from "react";
import { CardSkeleton } from "@/shared/components/Loading";
import ProviderLimits from "../usage/components/ProviderLimits";
import FreeCliQuotasPanel from "./FreeCliQuotasPanel";

export default function QuotaPage() {
  return (
    <Suspense fallback={<CardSkeleton />}>
      <div className="space-y-6">
        <FreeCliQuotasPanel />
        <ProviderLimits />
      </div>
    </Suspense>
  );
}
