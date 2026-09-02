import type * as React from "react";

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
