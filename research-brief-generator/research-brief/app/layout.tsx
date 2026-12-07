import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Research Brief Generator",
  description:
    "A one-page market brief where every figure links to a cited source and is checked against that source.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
