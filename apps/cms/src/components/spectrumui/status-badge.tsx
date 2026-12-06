import { CircleCheck, CircleDashed, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

export type StatusKind = "published" | "draft" | "warning" | "danger" | "neutral";

const styles: Record<StatusKind, string> = {
  published: "bg-primary text-primary-foreground",
  draft: "border border-border bg-transparent text-muted-foreground",
  warning: "border border-foreground/20 bg-muted text-foreground",
  danger: "border border-destructive/30 bg-destructive/5 text-destructive",
  neutral: "border border-border bg-transparent text-muted-foreground",
};

const icons: Partial<Record<StatusKind, typeof CircleCheck>> = {
  published: CircleCheck,
  draft: CircleDashed,
  warning: TriangleAlert,
};

interface Props {
  status: StatusKind;
  children: React.ReactNode;
  className?: string;
}

/** Monochrome status chip adapted from Spectrum UI's status badge. */
export function StatusBadge({ status, children, className }: Props) {
  const Icon = icons[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium leading-none whitespace-nowrap",
        styles[status],
        className,
      )}
    >
      {Icon ? <Icon className="size-3 shrink-0" strokeWidth={2} aria-hidden="true" /> : null}
      {children}
    </span>
  );
}
