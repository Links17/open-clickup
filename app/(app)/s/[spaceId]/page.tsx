"use client";

import { Suspense, use } from "react";
import { SpaceOverviewPage } from "@/components/views/space-overview";
import { useT } from "@/lib/i18n";

function Loading() {
  const t = useT();
  return <div className="flex h-full items-center justify-center text-sm text-cu-text-secondary">{t("common.loading")}</div>;
}

export default function SpaceRoute({
  params,
}: {
  params: Promise<{ spaceId: string }>;
}) {
  const { spaceId } = use(params);
  return (
    <Suspense fallback={<Loading />}>
      <SpaceOverviewPage spaceId={spaceId} />
    </Suspense>
  );
}
