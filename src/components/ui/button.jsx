import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 " +
    // Owner portal redesign (`.btn`): pills, semibold, a press-down on tap, 40 % when disabled.
    "owner:rounded-full owner:font-semibold owner:transition-[background-color,color,border-color,box-shadow,transform] owner:duration-150 owner:active:scale-[.98] owner:disabled:opacity-40 owner:disabled:shadow-none",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow hover:bg-primary/90 owner:bg-ds-p500 owner:text-white owner:shadow-e2-primary owner:hover:bg-ds-p700 owner:active:shadow-none",
        destructive:
          "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90 owner:bg-ds-e500 owner:text-white owner:shadow-none owner:hover:bg-ds-e700",
        outline:
          "border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground owner:border-ds-p400 owner:bg-ds-n0 owner:text-ds-p400 owner:shadow-none owner:hover:bg-ds-p50 owner:hover:text-ds-p400",
        secondary:
          "bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80 owner:border owner:border-ds-border owner:bg-ds-n0 owner:text-ds-text2 owner:shadow-none owner:hover:bg-ds-n75 owner:hover:text-ds-text",
        ghost: "hover:bg-accent hover:text-accent-foreground owner:text-ds-p700 owner:hover:bg-ds-p50 owner:hover:text-ds-p700",
        link: "text-primary underline-offset-4 hover:underline owner:text-ds-p700",
      },
      size: {
        default: "h-9 px-4 py-2 owner:h-10 owner:px-5",
        sm: "h-8 rounded-md px-3 text-xs owner:h-9 owner:rounded-full owner:px-4 owner:text-[13px]",
        lg: "h-10 rounded-md px-8 owner:h-12 owner:rounded-full owner:px-6 owner:text-sm",
        icon: "h-9 w-9 owner:h-10 owner:w-10 owner:rounded-full",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

const Button = React.forwardRef(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
