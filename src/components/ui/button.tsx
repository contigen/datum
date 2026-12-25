import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] text-xs font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-35 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-3.5 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-white/30 cursor-pointer select-none",
  {
    variants: {
      variant: {
        default:
          "bg-[#F2F4F8] text-[#0A0B0E] font-medium hover:bg-white shadow-xs",
        destructive:
          "bg-rose-500/12 text-rose-300 border border-rose-500/25 hover:bg-rose-500/20",
        outline:
          "border border-white/[0.1] bg-white/[0.02] text-[#D7DCE5] hover:bg-white/[0.06] hover:border-white/[0.16] hover:text-white",
        secondary:
          "bg-white/[0.06] text-[#E4E8F0] hover:bg-white/[0.1] hover:text-white",
        ghost:
          "text-[#939CAB] hover:bg-white/[0.06] hover:text-white",
        link: "text-sky-400 underline-offset-4 hover:underline",
      },
      size: {
        default: "h-8 px-3 py-1.5",
        sm: "h-7 rounded-[6px] px-2.5 text-[11.5px]",
        lg: "h-9 rounded-[6px] px-4 text-xs",
        icon: "size-8",
        "icon-sm": "size-7",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
