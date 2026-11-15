import type { Metadata } from "next";
import { getSiteConfig } from "@/lib/site-config";
import "./globals.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const site = getSiteConfig();
  return {
    title: site.pageTitle,
    description: site.pageDescription,
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
