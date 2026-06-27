import type { ReactNode } from "react";

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "success" | "warning" | "danger";
  children: ReactNode;
}) {
  const palette = {
    neutral: ["#EEF0F3", "#44505C"],
    success: ["#E6F3ED", "#1F7A4D"],
    warning: ["#FFF2D8", "#A15C07"],
    danger: ["#FDE8E8", "#A61B1B"],
  }[tone];

  return (
    <span
      style={{
        display: "inline-flex",
        borderRadius: 999,
        padding: "3px 9px",
        background: palette[0],
        color: palette[1],
        fontSize: 12,
        fontWeight: 600,
      }}
    >
      {children}
    </span>
  );
}
