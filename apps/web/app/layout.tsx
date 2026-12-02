import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "InchKit · 双色球",
  description: "双色球历史开奖与走势观察",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
