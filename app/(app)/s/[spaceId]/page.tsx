import { SpaceOverviewPage } from "@/components/views/space-overview";

export default async function SpaceRoute({
  params,
  searchParams,
}: {
  params: Promise<{ spaceId: string }>;
  searchParams: Promise<{ folder?: string }>;
}) {
  const { spaceId } = await params;
  const { folder } = await searchParams;
  return <SpaceOverviewPage spaceId={spaceId} folderId={folder ?? null} />;
}
