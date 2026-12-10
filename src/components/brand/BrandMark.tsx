import { cn } from "@/lib/utils";

/** Marca do Superflow: o "S" na identidade da RG Marketing (branco, corte ciano e traço embaixo). */
export function BrandMark({ className }: { className?: string }) {
  return <img src="/icons/mark-64.png" alt="" aria-hidden="true" className={cn("size-8 rounded-lg", className)} />;
}

export function BrandWordmark({ className, light }: { className?: string; light?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <BrandMark />
      <div className="leading-tight">
        <p className={cn("font-heading text-[15px] font-semibold", light ? "text-white" : "text-foreground")}>Superflow</p>
        <p className={cn("text-[11px]", light ? "text-white/60" : "text-muted-foreground")}>by RG Marketing</p>
      </div>
    </div>
  );
}
