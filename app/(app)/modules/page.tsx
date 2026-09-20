"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Boxes, ChartNoAxesGantt, ChevronLeft, LayoutDashboard, Plus, Pencil, Trash2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { apiSend } from "@/lib/api";
import { useWorkspace } from "@/components/workspace-context";
import { useModuleStats } from "@/lib/hooks";
import { buildModuleTree, type ModuleTreeNode } from "@/lib/modules";
import { ArchitectureBoard } from "@/components/modules/architecture-board";
import { ModuleStatusLegend } from "@/components/modules/module-status-legend";
import { ModuleTaskPanel } from "@/components/modules/module-task-panel";
import { ProductFields } from "@/components/modules/product-fields";
import { GradeBadge } from "@/components/modules/grade-badge";
import { LifecycleBadge } from "@/components/modules/lifecycle-badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { useT } from "@/lib/i18n";

export default function ModulesPage() {
  return (
    <Suspense>
      <ModulesCatalog />
    </Suspense>
  );
}

function ModulesCatalog() {
  const { workspace } = useWorkspace();
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get("product");
  const [creating, setCreating] = useState(false);
  const t = useT();
  const products = buildModuleTree(workspace.modules);
  const selected = products.find((p) => p.id === selectedId);

  function refresh() {
    qc.invalidateQueries({ queryKey: ["bootstrap"] });
  }

  if (selected) {
    return <ProductArchitecture product={selected} onChange={refresh} />;
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-4xl px-6 py-8">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-cu-text">{t("modules.products")}</h1>
            <p className="mt-1 text-[13px] text-cu-text-secondary">
              {t("modules.productsHint")}
            </p>
          </div>
          <button
            onClick={() => setCreating(true)}
            className="flex items-center gap-1 rounded-md bg-cu-purple px-2.5 py-1.5 text-[13px] font-medium text-white hover:bg-cu-purple-dark"
          >
            <Plus className="h-4 w-4" /> {t("modules.newProduct")}
          </button>
        </div>

        {products.length === 0 && !creating && (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-cu-border py-16 text-center">
            <Boxes className="h-8 w-8 text-cu-text-tertiary" />
            <p className="text-[14px] font-medium text-cu-text">{t("modules.noProducts")}</p>
            <p className="text-[13px] text-cu-text-tertiary">{t("modules.noProductsHint")}</p>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((p) => (
            <ProductCard
              key={p.id}
              id={p.id}
              name={p.name}
              productCode={p.productCode}
              grade={p.grade}
              lifecycle={p.lifecycle}
              layerCount={p.children.length}
              onChange={refresh}
            />
          ))}
          {creating && (
            <div className="rounded-xl border border-cu-purple bg-cu-panel p-4">
              <ProductFields
                onSubmit={async ({ name, productCode, grade, lifecycle }) => {
                  await apiSend("/api/modules", "POST", { name, productCode, grade, lifecycle });
                  setCreating(false);
                  refresh();
                }}
                onCancel={() => setCreating(false)}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ProductArchitecture({
  product,
  onChange,
}: {
  product: ModuleTreeNode;
  onChange: () => void;
}) {
  const { workspace } = useWorkspace();
  const qc = useQueryClient();
  const { data: statsData } = useModuleStats();
  const stats = statsData?.stats ?? {};
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const t = useT();

  function refresh() {
    onChange();
    qc.invalidateQueries({ queryKey: ["module-stats"] });
  }

  return (
    <div className="flex min-h-0 flex-1">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl px-6 py-6">
          <Link
            href="/modules"
            className="mb-3 inline-flex items-center gap-1 text-[13px] text-cu-text-secondary hover:text-cu-text"
          >
            <ChevronLeft className="h-4 w-4" /> {t("modules.products")}
          </Link>
          {editing ? (
            <div className="mb-6 max-w-md">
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
            <div className="mb-6 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedId(product.id)}
                  className="text-left text-2xl font-bold text-cu-text hover:underline"
                >
                  {product.name}
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="mt-1 block text-[13px] text-cu-text-secondary hover:text-cu-text"
                >
                  {product.productCode || t("modules.noProductCode")}
                </button>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link
                    href={`/modules/${product.id}`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-cu-border px-2.5 py-1 text-[13px] text-cu-text-secondary hover:bg-cu-hover hover:text-cu-text"
                  >
                    <LayoutDashboard className="h-3.5 w-3.5" />
                    {t("overview.title")}
                  </Link>
                  <Link
                    href={`/modules/${product.id}?tab=gantt`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-cu-border px-2.5 py-1 text-[13px] text-cu-text-secondary hover:bg-cu-hover hover:text-cu-text"
                  >
                    <ChartNoAxesGantt className="h-3.5 w-3.5" />
                    {t("overview.gantt")}
                  </Link>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 pt-1">
                <GradeBadge grade={product.grade} className="h-5 min-w-5 px-1.5 text-[12px]" />
                <LifecycleBadge lifecycle={product.lifecycle} className="h-5 px-2 text-[12px]" />
              </div>
            </div>
          )}
          <ModuleStatusLegend statuses={workspace.moduleStatuses} />
          <ArchitectureBoard
            product={product}
            stats={stats}
            statuses={workspace.moduleStatuses}
            onChange={refresh}
            onOpen={setSelectedId}
          />
        </div>
      </div>
      {selectedId && (
        <ModuleTaskPanel
          moduleId={selectedId}
          modules={workspace.modules}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  );
}

function ProductCard({
  id,
  name,
  productCode,
  grade,
  lifecycle,
  layerCount,
  onChange,
}: {
  id: string;
  name: string;
  productCode?: string | null;
  grade?: string | null;
  lifecycle?: string | null;
  layerCount: number;
  onChange: () => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const t = useT();
  const toast = useToast();

  if (renaming) {
    return (
      <div className="rounded-xl border border-cu-purple bg-cu-panel p-4">
        <ProductFields
          initialName={name}
          initialCode={productCode}
          initialGrade={grade}
          initialLifecycle={lifecycle}
          onSubmit={async (next) => {
            await apiSend(`/api/modules/${id}`, "PATCH", next);
            setRenaming(false);
            onChange();
          }}
          onCancel={() => setRenaming(false)}
        />
      </div>
    );
  }

  return (
    <div className="group relative rounded-xl border border-cu-border bg-cu-panel p-4 hover:border-cu-border-strong">
      <div className="absolute right-3 top-3 z-10 flex items-center gap-1">
        <GradeBadge grade={grade} />
        <LifecycleBadge lifecycle={lifecycle} />
        <div className="hidden gap-0.5 group-hover:flex">
          <button
            onClick={() => setRenaming(true)}
            title={t("common.rename")}
            className="rounded p-1 text-cu-text-tertiary hover:bg-cu-hover hover:text-cu-text"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setConfirming(true)}
            title={t("common.delete")}
            className="rounded p-1 text-cu-text-tertiary hover:bg-cu-hover hover:text-cu-urgent"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <Link href={`/modules?product=${id}`} className="block">
        <div className="flex min-w-0 items-start gap-2 pr-24">
          <Boxes className="mt-0.5 h-4 w-4 shrink-0 text-cu-purple" />
          <span className="min-w-0 break-words text-[15px] font-semibold text-cu-text">{name}</span>
        </div>
        <p className="mt-1 text-[12px] text-cu-text-secondary">{productCode || t("modules.noProductCode")}</p>
        <p className="mt-1 text-[12px] text-cu-text-tertiary">
          {layerCount === 0 ? t("modules.noLayers") : t("modules.layerCount", { count: layerCount })}
        </p>
      </Link>
      <ConfirmDialog
        open={confirming}
        title={t("common.delete")}
        description={t("modules.confirmDeleteProduct", { name })}
        onClose={() => setConfirming(false)}
        onConfirm={async () => {
          try {
            await apiSend(`/api/modules/${id}`, "DELETE");
            toast.success(t("toast.deleted", { name }));
            setConfirming(false);
            onChange();
          } catch {
            toast.error(t("toast.deleteFailed"));
          }
        }}
      />
    </div>
  );
}
