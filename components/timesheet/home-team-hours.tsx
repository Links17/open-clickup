"use client";

import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { useWorkspace } from "@/components/workspace-context";
import { useWorkspaceHours } from "@/lib/hooks";
import { useT } from "@/lib/i18n";
import { isHoursLead } from "@/lib/roles";
import { formatDuration } from "@/lib/time";
import { TeamWeekTimesheet } from "@/components/timesheet/week-strip";

export function HomeTeamHours() {
  const t = useT();
  const { currentUser, workspace } = useWorkspace();
  const role = workspace.members.find((m) => m.user.id === currentUser.id)?.role;
  const isLead = isHoursLead(role);
  const hours = useWorkspaceHours(isLead);

  if (!isLead) return null;

  const byId = new Map((hours.data?.people ?? []).map((p) => [p.userId, p]));
  const seen = new Set<string>();
  const rows = workspace.members.map((m) => {
    seen.add(m.user.id);
    const p = byId.get(m.user.id);
    return {
      userId: m.user.id,
      name: m.user.name,
      color: m.user.color,
      avatarUrl: m.user.avatarUrl,
      weekLoggedSeconds: p?.weekLoggedSeconds ?? 0,
      loggedSeconds: p?.loggedSeconds ?? 0,
      remainingEstimateMinutes: p?.remainingEstimateMinutes ?? 0,
    };
  });
  for (const p of hours.data?.people ?? []) {
    if (seen.has(p.userId)) continue;
    rows.push({
      userId: p.userId,
      name: p.name,
      color: p.color,
      avatarUrl: p.avatarUrl,
      weekLoggedSeconds: p.weekLoggedSeconds,
      loggedSeconds: p.loggedSeconds,
      remainingEstimateMinutes: p.remainingEstimateMinutes,
    });
  }
  rows.sort(
    (a, b) =>
      b.loggedSeconds - a.loggedSeconds ||
      b.weekLoggedSeconds - a.weekLoggedSeconds ||
      a.name.localeCompare(b.name),
  );

  return (
    <div className="mb-6 space-y-3">
      <TeamWeekTimesheet />
      <section className="rounded-lg border border-cu-border p-3">
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h2 className="text-[13px] font-semibold text-cu-text">{t("home.teamLogged")}</h2>
          <Link href="/hours" className="text-[12px] text-cu-purple hover:underline">
            {t("home.viewHours")}
          </Link>
        </div>
        {hours.isLoading ? (
          <p className="text-[12px] text-cu-text-tertiary">{t("common.loading")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[28rem] text-left text-[12px]">
              <thead>
                <tr className="text-cu-text-tertiary">
                  <th className="py-1 pr-2 font-medium">{t("overview.person")}</th>
                  <th className="px-2 py-1 text-right font-medium">{t("hours.weekLogged")}</th>
                  <th className="px-2 py-1 text-right font-medium">{t("hours.logged")}</th>
                  <th className="py-1 pl-2 text-right font-medium">{t("hours.remaining")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.userId} className="border-t border-cu-border/60">
                    <td className="py-1.5 pr-2">
                      <div className="flex items-center gap-2">
                        <Avatar user={row} size="sm" />
                        <span className="truncate text-cu-text">{row.name}</span>
                      </div>
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums text-cu-text">
                      {formatDuration(row.weekLoggedSeconds)}
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums text-cu-text">
                      {formatDuration(row.loggedSeconds)}
                    </td>
                    <td className="py-1.5 pl-2 text-right tabular-nums text-cu-text">
                      {formatDuration(row.remainingEstimateMinutes * 60)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
