import StoryDetailPage from "@/features/stories/pages/StoryDetailPage";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <StoryDetailPage storyId={id} />;
}
