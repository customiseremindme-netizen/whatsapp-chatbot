import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { cn } from "./cn";
export const buttonStyle = cva(
  "relative inline-flex shrink-0 cursor-pointer select-none items-center justify-center gap-2 rounded-xl font-semibold transition-[background-color,border-color,color,transform,box-shadow] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-55",
  {
    variants: {
      variant: {
        default: "bg-brand text-on-brand hover:bg-brand-strong",
        accent: "bg-accent text-on-accent hover:bg-accent-strong",
        outline:
          "border border-line bg-surface text-ink hover:border-link hover:text-link",
        ghost: "text-ink hover:bg-sunken",
        destructive: "bg-danger text-white hover:brightness-90",
      },
      size: {
        default: "min-h-11 px-4 text-sm",
        small: "min-h-11 px-3 text-sm sm:min-h-9",
        large: "min-h-13 px-6 text-base",
        icon: "size-11 p-0",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);
export interface ButtonProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonStyle> {
  asChild?: boolean;
  /** Shows a spinner in place of the words, without changing the size of the button. */
  loading?: boolean;
}
export function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const style = cn(buttonStyle({ variant, size }), className);
  if (asChild)
    return (
      <Slot className={style} {...props}>
        {children}
      </Slot>
    );
  return (
    <button
      className={style}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? (
        <>
          <span className="inline-flex items-center gap-2 opacity-0">
            {children}
          </span>
          <LoaderCircle
            aria-hidden
            size={18}
            className="absolute animate-spin"
          />
        </>
      ) : (
        children
      )}
    </button>
  );
}
