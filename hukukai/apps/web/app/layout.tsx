import "./globals.css";
import type * as React from "react";

export const metadata = {
  title: "HukukAI",
  description: "Turkish legal practice ERP and verified AI workspace.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
