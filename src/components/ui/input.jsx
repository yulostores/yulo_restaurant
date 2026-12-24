import * as React from "react";

import { cn } from "@/lib/utils";

const Input = React.forwardRef(({ className, type, ...props }, ref) => (
  <input
    type={type}
    ref={ref}
    className={cn(
      "flex h-10 w-full rounded-lg border border-input bg-white px-3 py-2 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
      // Owner redesign `.ss-in`: 44 px pill on the soft surface, orange focus ring.
      "owner:h-11 owner:rounded-full owner:border-ds-border owner:bg-ds-n25 owner:px-4 owner:text-ds-text owner:shadow-none owner:transition-[border-color,background-color] owner:hover:border-ds-n500 owner:focus-visible:border-ds-p500 owner:focus-visible:bg-ds-n0 owner:focus-visible:ring-1 owner:focus-visible:ring-ds-p500 owner:disabled:bg-ds-n75 owner:disabled:text-ds-text3 owner:disabled:opacity-100",
      className,
    )}
    {...props}
  />
));
Input.displayName = "Input";

export { Input };
