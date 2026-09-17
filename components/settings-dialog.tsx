"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useWorkspace } from "@/components/workspace-context";
import { ModuleStatusEditor } from "@/components/modules/module-status-manager";
import { Avatar } from "@/components/ui/avatar";
import { LOCALES, useI18n, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useEffect, useMemo, useState } from "react";
import { useUpdateDailyCap, useUpdateMemberRole } from "@/lib/hooks";
import { ROLE_RANK, ROLES, type Role } from "@/lib/roles";

const ROLE_LABEL: Record<Role, "settings.roleOwner" | "settings.roleAdmin" | "settings.roleMember" | "settings.roleGuest"> = {
  OWNER: "settings.roleOwner",
  ADMIN: "settings.roleAdmin",
  MEMBER: "settings.roleMember",
  GUEST: "settings.roleGuest",
};

export function SettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { workspace, currentUser } = useWorkspace();
  const { t, locale, setLocale } = useI18n();
  const role = workspace.members.find((m) => m.user.id === currentUser.id)?.role;
  const canEditCap = role === "OWNER" || role === "ADMIN";
  const canEditRoles = role === "OWNER";
  const updateCap = useUpdateDailyCap();
  const updateRole = useUpdateMemberRole();
  const [hours, setHours] = useState(String((workspace.dailyHourCapMinutes ?? 600) / 60));
  useEffect(() => {
    setHours(String((workspace.dailyHourCapMinutes ?? 600) / 60));
  }, [workspace.dailyHourCapMinutes]);

  const members = useMemo(
    () =>
      [...workspace.members].sort((a, b) => {
        const rank = ROLE_RANK[b.role as Role] - ROLE_RANK[a.role as Role];
        if (rank !== 0) return rank;
        return a.user.name.localeCompare(b.user.name, "zh");
      }),
    [workspace.members],
  );
  const ownerCount = members.filter((m) => m.role === "OWNER").length;

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px]" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-50 w-[min(560px,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-xl bg-cu-panel shadow-2xl outline-none"
        >
          <div className="flex items-center justify-between border-b border-cu-border px-4 py-3">
            <Dialog.Title className="text-[14px] font-semibold text-cu-text">{t("settings.title")}</Dialog.Title>
            <Dialog.Close className="rounded p-1 text-cu-text-tertiary hover:bg-cu-hover">
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>
          <div className="max-h-[70vh] overflow-y-auto p-3">
            <p className="mb-2 px-1 text-[12px] font-medium text-cu-text">{t("language.label")}</p>
            <div className="mb-4 flex gap-1 px-1">
              {LOCALES.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setLocale(id)}
                  className={cn(
                    "rounded-md px-2.5 py-1.5 text-[13px]",
                    locale === id
                      ? "bg-cu-purple text-white"
                      : "border border-cu-border text-cu-text-secondary hover:bg-cu-hover hover:text-cu-text",
                  )}
                >
                  {t(`language.${id}` as `language.${Locale}`)}
                </button>
              ))}
            </div>
            <p className="mb-2 px-1 text-[12px] font-medium text-cu-text">{t("settings.members")}</p>
            <p className="mb-2 px-1 text-[12px] text-cu-text-tertiary">{t("settings.membersHint")}</p>
            <div className="mb-4">
              {members.map((m) => {
                const lastOwner = m.role === "OWNER" && ownerCount === 1;
                const pending = updateRole.isPending && updateRole.variables?.userId === m.user.id;
                return (
                  <div key={m.id} className="flex items-center gap-2 rounded-lg px-1 py-1.5">
                    <Avatar user={m.user} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-cu-text">
                        {m.user.name}
                        {m.user.id === currentUser.id ? (
                          <span className="ml-1 font-normal text-cu-text-tertiary">({t("settings.you")})</span>
                        ) : null}
                      </p>
                    </div>
                    {canEditRoles ? (
                      <select
                        value={m.role}
                        disabled={lastOwner || pending}
                        title={lastOwner ? t("settings.lastOwner") : undefined}
                        onChange={(e) => updateRole.mutate({ userId: m.user.id, role: e.target.value as Role })}
                        className="rounded border border-cu-border bg-cu-panel px-1.5 py-1 text-[12px] text-cu-text-secondary outline-none disabled:opacity-60"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r} disabled={lastOwner && r !== "OWNER"}>
                            {t(ROLE_LABEL[r])}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-[12px] text-cu-text-secondary">{t(ROLE_LABEL[m.role as Role])}</span>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="mb-2 px-1 text-[12px] font-medium text-cu-text">{t("settings.dailyCap")}</p>
            <p className="mb-2 px-1 text-[12px] text-cu-text-tertiary">{t("settings.dailyCapHint")}</p>
            <div className="mb-4 flex items-center gap-2 px-1">
              <input
                type="number"
                min={1}
                max={24}
                step={0.5}
                value={hours}
                disabled={!canEditCap}
                onChange={(e) => setHours(e.target.value)}
                className="w-20 rounded border border-cu-border bg-cu-bg px-2 py-1 text-[13px] outline-none focus:border-cu-purple disabled:opacity-60"
              />
              <span className="text-[13px] text-cu-text-secondary">{t("settings.hours")}</span>
              {canEditCap && (
                <button
                  type="button"
                  onClick={() => {
                    const n = Number(hours);
                    if (!Number.isFinite(n) || n < 1 || n > 24) return;
                    updateCap.mutate(n);
                  }}
                  className="rounded-md bg-cu-purple px-2.5 py-1 text-[13px] font-medium text-white hover:bg-cu-purple-dark disabled:opacity-50"
                  disabled={updateCap.isPending}
                >
                  {t("common.save")}
                </button>
              )}
            </div>
            <p className="mb-2 px-1 text-[12px] font-medium text-cu-text">{t("settings.moduleStatuses")}</p>
            <p className="mb-2 px-1 text-[12px] text-cu-text-tertiary">{t("settings.moduleStatusesHint")}</p>
            <ModuleStatusEditor statuses={workspace.moduleStatuses} />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
