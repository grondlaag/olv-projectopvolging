import type { ButtonHTMLAttributes, ReactNode, Ref } from "react"
import "./components.css"

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  ref?: Ref<HTMLButtonElement>
  children: ReactNode
  variant?: "primary" | "secondary" | "tertiary" | "danger"
}

export function Button({
  children,
  className = "",
  type = "button",
  variant = "primary",
  ...props
}: ButtonProps) {
  return (
    <button
      className={`button button--${variant} ${className}`.trim()}
      type={type}
      {...props}
    >
      {children}
    </button>
  )
}
