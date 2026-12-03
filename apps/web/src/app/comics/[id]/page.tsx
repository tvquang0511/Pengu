import { redirect } from "next/navigation";

export default async function ComicIndexPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/comics/${id}/storyboard`);
}
