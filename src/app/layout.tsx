import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Georgian Supra — Operations Intelligence",
  description: "Revenue, cost and decision system for Georgian Supra",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
