import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center justify-center rounded px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap shrink-0 gap-1 transition-colors",
  {
    variants: {
      variant: {
        default: "bg-sky-500/12 text-sky-300",
        secondary: "bg-white/[0.06] text-[#A8B0BE]",
        destructive: "bg-rose-500/12 text-rose-300",
        warning: "bg-amber-500/12 text-amber-300",
        success: "bg-emerald-500/12 text-emerald-300",
        outline: "border border-white/[0.1] text-[#A8B0BE]",
      },
    },
    defaultVariants: {
      variant: "secondary",
    },
  }
);

function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
