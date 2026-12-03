import type { ReactNode } from "react";
import { ComicWorkspaceProvider } from "@/components/comics/ComicWorkspaceContext";

export default async function ComicWorkspaceLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <ComicWorkspaceProvider comicId={id}>{children}</ComicWorkspaceProvider>
  );
}
