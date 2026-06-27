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
        border: primary ? "1px solid #183B56" : "1px solid #C8C7C1",
        background: primary ? "#183B56" : "#FFFFFF",
        color: primary ? "#FFFFFF" : "#191A1F",
        borderRadius: 6,
        padding: "9px 14px",
        cursor: "pointer",
        ...style,
      }}
    >
      {children}
    </button>
  );
}
