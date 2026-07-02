import Link from "next/link";
import * as React from "react";
import { hasWebSession, logoutWebSession } from "./auth-session";
import { navItems } from "./dashboard-data";
import { mockDataEnabled } from "./mock-mode";
import { getUnreadNotificationCount } from "./notification-api";

export function AppShell({
  activeRoute,
  children,
}: {
  activeRoute: string;
  children: React.ReactNode;
}) {
  const sessionActivePromise = hasWebSession();
  const unreadCountPromise = getUnreadNotificationCount();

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
          <span
            className={`status-light ${mockDataEnabled ? "status-light--success" : "status-light--warning"}`}
            aria-hidden="true"
          />
          <div>
            <strong>{mockDataEnabled ? "Helper bağlı" : "Helper scaffold"}</strong>
            <span>
              {mockDataEnabled
                ? "UYAP okuma yetkisi aktif"
                : "Loopback bağlantısı henüz production-ready değil"}
            </span>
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
            <Link href="/bildirimler" className="icon-button" aria-label="Bildirimler">
              <React.Suspense fallback={<span>·</span>}>
                <UnreadBadge countPromise={unreadCountPromise} />
              </React.Suspense>
            </Link>
            <React.Suspense fallback={<span className="user-menu">...</span>}>
              <SessionAction sessionActivePromise={sessionActivePromise} />
            </React.Suspense>
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}

async function SessionAction({ sessionActivePromise }: { sessionActivePromise: Promise<boolean> }) {
  const sessionActive = await sessionActivePromise;

  if (!sessionActive) {
    return (
      <Link className="user-menu" href="/login">
        Gir
      </Link>
    );
  }

  return (
    <form action={logoutWebSession}>
      <button className="user-menu" type="submit">
        Çık
      </button>
    </form>
  );
}

async function UnreadBadge({ countPromise }: { countPromise: Promise<number> }) {
  const count = await countPromise;
  return <>{count > 0 ? count : "·"}</>;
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
