import { prisma } from "@/lib/db";
import { kindFromListName, statusesForKind, viewsForKind, LIST_KIND_META, type ListKind } from "@/lib/list-kind";

/** Create a list with the kind's status workflow + views. */
export async function createListWithDefaults(opts: {
  spaceId: string;
  folderId?: string | null;
  name: string;
  kind?: ListKind;
}) {
  const last = await prisma.list.findFirst({
    where: { spaceId: opts.spaceId, folderId: opts.folderId ?? null },
    orderBy: { position: "desc" },
  });
  const kind = opts.kind ?? kindFromListName(opts.name);
  const statuses = statusesForKind(kind);
  const views = viewsForKind(kind);

  return prisma.list.create({
    data: {
      spaceId: opts.spaceId,
      folderId: opts.folderId ?? null,
      name: opts.name,
      kind,
      color: LIST_KIND_META[kind].color,
      position: (last?.position ?? 0) + 1000,
      statuses: { create: statuses.map((s, i) => ({ ...s, position: i })) },
      views: { create: views.map((v, i) => ({ ...v, position: i })) },
    },
  });
}
