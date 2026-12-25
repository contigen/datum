import * as React from "react";
import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-8 w-full rounded-[6px] border border-white/[0.1] bg-[#0A0B0E] px-2.5 py-1 text-xs text-[#F2F4F8] placeholder:text-[#5F6878] transition-colors focus-visible:border-white/[0.25] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/20 disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
  );
}

export { Input };
