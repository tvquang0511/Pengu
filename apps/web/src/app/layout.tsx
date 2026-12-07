import type { Metadata } from "next";
import {
  Be_Vietnam_Pro,
  JetBrains_Mono,
  Newsreader,
} from "next/font/google";
import { PenguFloatingBuddy } from "@/components/brand/PenguFloatingBuddy";
import { TopNav } from "@/components/layout/TopNav";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { ThemeProvider } from "@/shared/ui/ThemeProvider";
import "./globals.css";

const beVietnamSans = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sc-sans",
  display: "swap",
});

const newsreaderSerif = Newsreader({
  subsets: ["latin", "vietnamese"],
  style: ["normal", "italic"],
  weight: ["400", "500"],
  variable: "--font-sc-serif",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600"],
  variable: "--font-sc-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Pengu — Xưởng Truyện Tranh Tối Giản",
  description:
    "Xưởng sản xuất truyện tranh ngắn 1080×1350 phong cách bút mực tối giản.",
  icons: {
    icon: [
      { url: "/mascot/head.png", type: "image/png" },
    ],
    shortcut: "/mascot/head.png",
    apple: "/mascot/head.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      data-theme="dark"
      className={`dark h-full antialiased ${beVietnamSans.variable} ${newsreaderSerif.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col bg-canvas font-sans text-ink selection:bg-vermilion selection:text-vermilion-fg">
        <ThemeProvider>
          <ToastProvider>
            <TopNav />
            <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 pb-8 sm:px-6 lg:px-12">
              {children}
              <footer className="mt-10 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-hairline py-4 font-mono text-xs tracking-[0.04em] text-ink-secondary">
                <span>
                  PENGU STUDIO <b className="mx-1">/</b> XƯỞNG TRUYỆN TRANH
                </span>
                <span>
                  TIKTOK PHOTO MODE <b className="mx-1">/</b> 1080 × 1350
                </span>
              </footer>
            </main>
            <PenguFloatingBuddy />
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
