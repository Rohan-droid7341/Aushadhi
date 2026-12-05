// Owner: Vinayak (P4 / shop App Router shell)
import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Sasta Dawa — Shop portal" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
