import type { Metadata } from "next";
import { TopNav } from "@/components/layout/TopNav";
import { ToastProvider } from "@/components/ui/ToastProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "StoryCanvas AI",
  description: "Hybrid AI Comic Generation & Content Intelligence Platform",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-zinc-50 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
        <ToastProvider>
          <TopNav />
          <div className="flex-1">{children}</div>
        </ToastProvider>
      </body>
    </html>
  );
}
