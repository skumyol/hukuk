import "./globals.css";
import type * as React from "react";
import { LiveUpdateProvider } from "./live-update-provider";

export const metadata = {
  title: "HukukAI",
  description: "Turkish legal practice ERP and verified AI workspace.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body>
        <LiveUpdateProvider>{children}</LiveUpdateProvider>
      </body>
    </html>
  );
}
