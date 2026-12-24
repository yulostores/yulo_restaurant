// The Payments & Payouts screens' own building blocks. Same props as the portal's shared
// shadcn components (Card, Badge, Button) and drawn in the owner redesign's vocabulary
// (restaurant_redesign.html `.card`, `.badge`, `.btn`, `.py-*`). Styles that can't be props
// live in pay-scope.css, under the `.pay-scope` root.

import * as React from "react";

import { Badge as BaseBadge } from "@/components/ui/badge";
import { Button as BaseButton } from "@/components/ui/button";
import { Card as BaseCard } from "@/components/ui/card";
import { cn } from "@/lib/utils";

import "./pay-scope.css";

// Theme colours as CSS variables, for the odd inline style (they follow light / dark mode).
export const PAY = {
  accent: "var(--primary-700)",
  tint: "var(--primary-50)",
  border: "var(--border-default)",
  sunken: "var(--neutral-75)",
  text: "var(--text-primary)",
  text2: "var(--text-secondary)",
  text3: "var(--text-tertiary)",
  danger: "var(--error-700)",
  dangerTint: "var(--error-100)",
  info: "var(--info-700)",
  infoTint: "var(--info-100)",
  yulo: "var(--warning-700)",
  yuloTint: "var(--warning-100)",
};

// The root of every payment screen (and of a modal portalled outside it).
export function PayScope({ className, ...props }) {
  return <div className={cn("pay-scope", className)} {...props} />;
}

// ── Card: the redesign `.card` (20px radius, card border, elevation 1) ──────────────────────
export const Card = React.forwardRef(({ className, ...props }, ref) => (
  <BaseCard ref={ref} className={cn("min-w-0", className)} {...props} />
));
Card.displayName = "PayCard";

export const CardHeader = React.forwardRef(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("flex flex-col gap-1 px-6 pb-0 pt-6", className)}
    {...props}
  />
));
CardHeader.displayName = "PayCardHeader";

export const CardContent = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("p-6 pt-4", className)} {...props} />
));
CardContent.displayName = "PayCardContent";

// ── Badge: the redesign `.badge` (soft status fills); `outline` kept for existing callers ───
export function Badge({ className, variant = "default", ...props }) {
  return (
    <BaseBadge
      variant={variant}
      className={cn("pay-badge h-7 justify-center tabular-nums", className)}
      {...props}
    />
  );
}

// ── Button: the owner ui Button. `outline` = orange outline pill, `secondary` = neutral
// outline pill, `ghost` / `link` = orange text, `destructive` = red outline.
export const Button = React.forwardRef(
  ({ className, variant = "default", size, ...props }, ref) => (
    <BaseButton
      ref={ref}
      variant={variant === "destructive" ? "secondary" : variant}
      size={size === "sm" ? "sm" : variant === "default" && !size ? "lg" : size}
      className={cn(
        variant === "link" && "h-auto px-0 owner:h-auto owner:px-0 hover:underline",
        variant === "destructive" &&
          "owner:border-ds-e500 owner:text-ds-e700 owner:hover:bg-ds-e100 owner:hover:text-ds-e700",
        className,
      )}
      {...props}
    />
  ),
);
Button.displayName = "PayButton";
