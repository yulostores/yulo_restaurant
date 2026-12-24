import * as React from "react";
import { cva } from "class-variance-authority";

import { cn } from "@/lib/utils";

// Variants include the status colours used across the dashboard, matched to Figma.
const badgeVariants = cva(
  "inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide transition-colors owner:gap-1 owner:px-3 owner:text-[13px] owner:font-semibold owner:tracking-normal owner:whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground owner:bg-ds-p50 owner:text-ds-p700",
        secondary: "bg-secondary text-secondary-foreground owner:bg-ds-n75 owner:text-ds-n600",
        outline: "border border-border text-foreground owner:border-ds-border owner:text-ds-text2",
        ok: "bg-[#E8F5EC] text-[#2E7D32] owner:bg-ds-s100 owner:text-ds-s700",
        warn: "bg-[#FFF3E0] text-[#D9480F] owner:bg-ds-w100 owner:text-ds-w700",
        info: "bg-[#E7F0FB] text-[#1565C0] owner:bg-ds-i100 owner:text-ds-i700",
        muted: "bg-[#F3F4F6] text-[#5F5F5F] owner:bg-ds-n75 owner:text-ds-n600",
        danger: "bg-[#FCE9E4] text-[#B11226] owner:bg-ds-e100 owner:text-ds-e700",
        // Order statuses (OrderDetailsDialog statusVariant): the original colour by default,
        // the redesign's inside the owner portal.
        statusServed: "bg-[#E8F5EC] text-[#2E7D32] owner:bg-ds-i100 owner:text-ds-i700",
        statusReady: "bg-[#E7F0FB] text-[#1565C0] owner:bg-ds-s100 owner:text-ds-s700",
        statusCompleted: "bg-[#F3F4F6] text-[#5F5F5F] owner:bg-ds-s100 owner:text-ds-s700",
        statusPlaced: "bg-[#FCE9E4] text-[#B11226] owner:bg-ds-p50 owner:text-ds-p700",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({ className, variant, ...props }) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
