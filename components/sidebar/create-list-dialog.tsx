"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X, FileText, FlaskConical, Megaphone, List as ListIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import { useHierarchy } from "@/lib/hooks";
import { LIST_KINDS, LIST_KIND_META, defaultNameForKind, type ListKind } from "@/lib/list-kind";

export function ListKindGlyph({
  kind,
  className,
  color,
}: {
  kind?: string | null;
  className?: string;
  color?: string | null;
}) {
  const style = color ? { color } : undefined;
  if (kind === "PLANNING") return <FileText className={className} style={style} />;
  if (kind === "TEST") return <FlaskConical className={className} style={style} />;
  if (kind === "MARKET") return <Megaphone className={className} style={style} />;
  return <ListIcon className={className} style={style} />;
}

export function CreateListDialog({
  spaceId,
  folderId,
  onCreated,
  onClose,
}: {
  spaceId: string;
  folderId?: string;
  onCreated: (id: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const { createList } = useHierarchy();
  const [kind, setKind] = useState<ListKind | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  function pick(next: ListKind) {
    setKind(next);
    setName((current) => {
      const defaults = LIST_KINDS.map(defaultNameForKind);
      if (!current.trim() || defaults.includes(current.trim())) return defaultNameForKind(next);
      return current;
    });
  }

  async function submit(nextKind = kind) {
    const trimmed = name.trim() || (nextKind ? defaultNameForKind(nextKind) : "");
    if (!nextKind || !trimmed || busy) return;
    setBusy(true);
    try {
      const list = await createList.mutateAsync({
        spaceId,
        folderId,
        name: trimmed,
        kind: nextKind,
      });
      onCreated(list.id);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog.Root open onOpenChange={(o) => !o && !busy && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px]" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-50 w-[min(440px,92vw)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl border border-cu-border bg-cu-panel shadow-2xl outline-none"
        >
          <div className="flex items-center justify-between border-b border-cu-border px-4 py-3">
            <Dialog.Title className="text-[14px] font-semibold text-cu-text">{t("nav.listTypeTitle")}</Dialog.Title>
            <Dialog.Close className="rounded p-1 text-cu-text-tertiary hover:bg-cu-hover" aria-label={t("common.close")}>
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>

          <div className="grid grid-cols-2 gap-2 p-3">
            {LIST_KINDS.map((k) => {
              const selected = kind === k;
              return (
                <button
                  key={k}
                  type="button"
                  disabled={busy}
                  onClick={() => pick(k)}
                  onDoubleClick={() => {
                    pick(k);
                    void submit(k);
                  }}
                  className={cn(
                    "flex flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-left transition-colors",
                    selected
                      ? "border-cu-purple bg-cu-purple-light/50"
                      : "border-cu-border hover:border-cu-border-strong hover:bg-cu-hover/60",
                  )}
                >
                  <span className="flex items-center gap-2 text-[13px] font-medium text-cu-text">
                    <ListKindGlyph kind={k} className="h-4 w-4" color={LIST_KIND_META[k].color} />
                    {t(`listKind.${k}`)}
                  </span>
                  <span className="text-[12px] leading-snug text-cu-text-tertiary">{t(`nav.hint${k}`)}</span>
                </button>
              );
            })}
          </div>

          <div className="border-t border-cu-border px-4 py-3">
            <label className="mb-1 block text-[11px] font-medium text-cu-text-tertiary">{t("nav.listName")}</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void submit();
              }}
              placeholder={kind ? defaultNameForKind(kind) : t("nav.listName")}
              className="w-full rounded-md border border-cu-border bg-cu-bg px-2.5 py-1.5 text-[13px] outline-none focus:border-cu-purple"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="rounded-md px-2.5 py-1.5 text-[13px] text-cu-text-secondary hover:bg-cu-hover disabled:opacity-50"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                disabled={busy || !kind}
                onClick={() => void submit()}
                className="rounded-md bg-cu-purple px-2.5 py-1.5 text-[13px] font-medium text-white hover:bg-cu-purple-dark disabled:opacity-50"
              >
                {t("common.create")}
              </button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
