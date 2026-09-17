"use client";

import { StatusCircle, type StatusLike } from "@/components/menus/status-control";
import { useT } from "@/lib/i18n";

export function ModuleStatusLegend({ statuses }: { statuses: StatusLike[] }) {
  const t = useT();
  if (statuses.length === 0) return null;

  return (
    <div className="mb-5">
      <p className="mb-2 text-[12px] font-medium text-cu-text-tertiary">{t("modules.statusLegend")}</p>
      <div className="flex flex-wrap gap-2">
        {statuses.map((s) => (
          <span
            key={s.id}
            className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[12px] font-medium text-cu-text"
            style={{
              background: `color-mix(in srgb, ${s.color} 14%, var(--cu-panel))`,
              borderColor: `color-mix(in srgb, ${s.color} 22%, transparent)`,
            }}
          >
            <StatusCircle status={s} size={12} />
            {s.name}
          </span>
        ))}
      </div>
    </div>
  );
}
