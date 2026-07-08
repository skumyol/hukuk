import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary";
  children: ReactNode;
};

export function Button({ variant = "primary", children, style, ...props }: ButtonProps) {
  const primary = variant === "primary";
  return (
    <button
      {...props}
      style={{
        border: primary ? "1px solid #12324A" : "1px solid #DFDED8",
        background: primary ? "#12324A" : "#FFFFFF",
        color: primary ? "#FFFFFF" : "#191A1F",
        borderRadius: 8,
        padding: "9px 14px",
        cursor: "pointer",
        ...style,
      }}
    >
      {children}
    </button>
  );
}
