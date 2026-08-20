import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sourcify → Arkiv PoC",
  description: "Demo: Sourcify's verified-contract dataset reconstructed from Arkiv entities",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
