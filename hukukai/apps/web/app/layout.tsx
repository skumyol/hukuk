import "./globals.css";

export const metadata = {
  title: "HukukAI",
  description: "Turkish legal practice ERP and verified AI workspace.",
};

export default function RootLayout({ children }: { children: any }) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
