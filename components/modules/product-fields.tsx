"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { defaultGradeForName, type ProductGrade } from "@/lib/product-grade";
import { defaultLifecycleForName, type ProductLifecycle } from "@/lib/product-lifecycle";
import { GradePicker } from "@/components/modules/grade-badge";
import { LifecyclePicker } from "@/components/modules/lifecycle-badge";

export function ProductFields({
  initialName,
  initialCode,
  initialGrade,
  initialLifecycle,
  onSubmit,
  onCancel,
  className,
}: {
  initialName?: string;
  initialCode?: string | null;
  initialGrade?: string | null;
  initialLifecycle?: string | null;
  onSubmit: (v: {
    name: string;
    productCode: string | null;
    grade: ProductGrade;
    lifecycle: ProductLifecycle;
  }) => void;
  onCancel: () => void;
  className?: string;
}) {
  const t = useT();
  const [name, setName] = useState(initialName ?? "");
  const [code, setCode] = useState(initialCode ?? "");
  const [grade, setGrade] = useState<ProductGrade>(
    (initialGrade as ProductGrade | undefined) ?? defaultGradeForName(initialName ?? ""),
  );
  const [lifecycle, setLifecycle] = useState<ProductLifecycle>(
    (initialLifecycle as ProductLifecycle | undefined) ?? defaultLifecycleForName(initialName ?? ""),
  );

  function submit() {
    const next = name.trim();
    if (!next) return;
    onSubmit({ name: next, productCode: code.trim() || null, grade, lifecycle });
  }

  return (
    <div className={cn("space-y-2", className)}>
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") submit();
          if (e.key === "Escape") onCancel();
        }}
        placeholder={t("modules.productName")}
        className="w-full rounded border border-cu-purple bg-cu-panel px-1.5 py-0.5 text-[13px] outline-none"
      />
      <input
        value={code}
        onChange={(e) => setCode(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") submit();
          if (e.key === "Escape") onCancel();
        }}
        placeholder={t("modules.productCode")}
        className="w-full rounded border border-cu-border bg-cu-panel px-1.5 py-0.5 text-[13px] outline-none focus:border-cu-purple"
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] text-cu-text-tertiary">{t("modules.productGrade")}</span>
        <GradePicker value={grade} onChange={setGrade} />
      </div>
      <div className="flex items-start justify-between gap-2">
        <span className="pt-1 text-[12px] text-cu-text-tertiary">{t("modules.productLifecycle")}</span>
        <LifecyclePicker value={lifecycle} onChange={setLifecycle} />
      </div>
      <div className="flex justify-end gap-1">
        <button
          type="button"
          onClick={onCancel}
          className="rounded px-2 py-0.5 text-[12px] text-cu-text-secondary hover:bg-cu-hover"
        >
          {t("common.cancel")}
        </button>
        <button
          type="button"
          onClick={submit}
          className="rounded bg-cu-purple px-2 py-0.5 text-[12px] font-medium text-white hover:bg-cu-purple-dark"
        >
          {t("common.save")}
        </button>
      </div>
    </div>
  );
}
