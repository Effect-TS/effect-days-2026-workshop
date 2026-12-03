/**
 * Class strings for the controls every page shares, so a button or badge
 * looks the same wherever it's drawn. Compose them with `.class(...)`.
 */

export type ButtonVariant = "primary" | "outline" | "ghost" | "danger"
export type ButtonSize = "sm" | "md" | "icon" | "iconSm"

const buttonBase =
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-45"

const buttonVariants: globalThis.Record<ButtonVariant, string> = {
  primary: "border-primary bg-primary text-primary-foreground hover:opacity-90",
  outline: "border-border-strong bg-transparent text-foreground hover:bg-muted",
  ghost:
    "border-transparent bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground",
  danger:
    "border-destructive/35 bg-transparent text-destructive hover:bg-destructive/10"
}

const buttonSizes: globalThis.Record<ButtonSize, string> = {
  sm: "h-7 px-2.5 text-[12.5px]",
  md: "h-8 px-3 text-[13px]",
  icon: "size-8",
  iconSm: "size-6"
}

export const button = (
  variant: ButtonVariant = "outline",
  size: ButtonSize = "md"
) => `${buttonBase} ${buttonVariants[variant]} ${buttonSizes[size]}`

/** A small outlined label, such as a Poll's kind. */
export const badge =
  "inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-sm border border-border-strong px-1.5 text-[11.5px] font-medium text-muted-foreground"

export const input =
  "w-full rounded-md border border-border-strong bg-transparent px-2.5 py-1.5 text-[13px] text-foreground placeholder:text-subtle-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 disabled:opacity-50"

export const label = "text-[12.5px] font-medium text-muted-foreground"
