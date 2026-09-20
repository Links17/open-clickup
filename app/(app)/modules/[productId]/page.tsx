"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ChartNoAxesGantt, ChevronLeft, LayoutDashboard } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useWorkspace } from "@/components/workspace-context";
import { buildModuleTree } from "@/lib/modules";
import { ProductFields } from "@/components/modules/product-fields";
import { GradeBadge } from "@/components/modules/grade-badge";
import { LifecycleBadge } from "@/components/modules/lifecycle-badge";
import { SpaceOverviewPage, type SpaceOverviewTab } from "@/components/views/space-overview";
import { EmptyState } from "@/components/ui/empty-state";
import { apiSend } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export default function ProductOverviewPage() {
  return (
    <Suspense>
      <ProductOverview />
    </Suspense>
  );
}

function ProductOverview() {
  const params = useParams<{ productId: string }>();
  const searchParams = useSearchParams();
  const productId = params.productId;
  const { workspace } = useWorkspace();
  const qc = useQueryClient();
  const product = buildModuleTree(workspace.modules).find((p) => p.id === productId);
  const space = workspace.spaces.find((s) => s.name === product?.name);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<SpaceOverviewTab>(searchParams.get("tab") === "gantt" ? "gantt" : "overview");
  const t = useT();

  function refresh() {
    qc.invalidateQueries({ queryKey: ["bootstrap"] });
  }

  if (!product) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-[13px] text-cu-text-secondary">
        <p>{t("modules.notFound")}</p>
        <Link href="/modules" className="text-cu-purple hover:underline">
          {t("modules.backToProducts")}
        </Link>
      </div>
    );
  }

  const tabs = [
    ["overview", t("overview.title"), <LayoutDashboard key="o" className="h-4 w-4" />],
    ["gantt", t("overview.gantt"), <ChartNoAxesGantt key="g" className="h-4 w-4" />],
  ] as const;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <div className="shrink-0 px-6 pt-6">
        <Link
          href={`/modules?product=${product.id}`}
          className="mb-3 inline-flex items-center gap-1 text-[13px] text-cu-text-secondary hover:text-cu-text"
        >
          <ChevronLeft className="h-4 w-4" /> {t("modules.architecture")}
        </Link>
        {editing ? (
          <div className="mb-4 max-w-md">
            <ProductFields
              initialName={product.name}
              initialCode={product.productCode}
              initialGrade={product.grade}
              initialLifecycle={product.lifecycle}
              onSubmit={async (next) => {
                await apiSend(`/api/modules/${product.id}`, "PATCH", next);
                setEditing(false);
                refresh();
              }}
              onCancel={() => setEditing(false)}
            />
          </div>
        ) : (
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-cu-text">{product.name}</h1>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="mt-1 block text-[13px] text-cu-text-secondary hover:text-cu-text"
              >
                {product.productCode || t("modules.noProductCode")}
              </button>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 pt-1">
              <GradeBadge grade={product.grade} className="h-5 min-w-5 px-1.5 text-[12px]" />
              <LifecycleBadge lifecycle={product.lifecycle} className="h-5 px-2 text-[12px]" />
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-0.5 border-b border-cu-border px-3">
        {tabs.map(([id, label, icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              "flex items-center gap-1.5 border-b-2 px-3 py-2 text-[13px] transition-colors",
              tab === id
                ? "border-cu-purple font-medium text-cu-text"
                : "border-transparent text-cu-text-secondary hover:text-cu-text",
            )}
          >
            {icon}
            {label}
          </button>
        ))}
      </div>

      {space ? (
        <div className="min-h-0 flex-1">
          <SpaceOverviewPage spaceId={space.id} hideChrome hideTabs tab={tab} onTabChange={setTab} />
        </div>
      ) : (
        <EmptyState icon={<LayoutDashboard className="h-6 w-6" />} title={t("modules.noMatchingSpace")} />
      )}
    </div>
  );
}
