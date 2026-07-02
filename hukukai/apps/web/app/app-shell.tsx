import Link from "next/link";
import type * as React from "react";
import { navItems } from "./dashboard-data";

export function AppShell({
  activeRoute,
  children,
}: {
  activeRoute: string;
  children: React.ReactNode;
}) {
  return (
    <div className="app-shell">
      <aside className="side-nav" aria-label="Ana navigasyon">
        <div className="brand-lockup">
          <span className="brand-mark" aria-hidden="true">
            H
          </span>
          <div>
            <strong>HukukAI</strong>
            <span>Dava operasyon masası</span>
          </div>
        </div>
        <nav className="nav-list">
          {navItems.map((item) => (
            <Link
              aria-current={activeRoute === item.route ? "page" : undefined}
              className="nav-item"
              href={item.route}
              key={item.route}
            >
              <span className="nav-dot" aria-hidden="true" />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="helper-card" role="status" aria-label="Native helper durumu">
          <span className="status-light status-light--success" aria-hidden="true" />
          <div>
            <strong>Helper bağlı</strong>
            <span>UYAP okuma yetkisi aktif</span>
          </div>
        </div>
      </aside>

      <div className="workspace">
        <header className="top-bar">
          <div className="tenant-block">
            <span>Büro</span>
            <strong>Örnek Hukuk Ortaklığı</strong>
          </div>
          <label className="global-search">
            <span className="sr-only">Dosya, müvekkil, mahkeme veya belge ara</span>
            <input placeholder="Dosya, müvekkil, mahkeme veya belge ara" />
          </label>
          <div className="top-actions">
            <button className="icon-button" type="button" aria-label="Bildirimler">
              7
            </button>
            <button className="user-menu" type="button">
              DA
            </button>
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}

export function StatusBadge({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "success" | "warning" | "danger" | "info";
  children: React.ReactNode;
}) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}

export function DocketRail({
  tone = "neutral",
}: {
  tone?: "neutral" | "success" | "warning" | "danger";
}) {
  return <span className={`docket-rail docket-rail--${tone}`} aria-hidden="true" />;
}

export function SourceBadge({
  source,
}: {
  source: "manual" | "UYAP" | "UETS" | "AI" | "upload" | "generated";
}) {
  const tone =
    source === "manual" || source === "upload" ? "neutral" : source === "AI" ? "warning" : "info";
  return <StatusBadge tone={tone}>{source}</StatusBadge>;
}
