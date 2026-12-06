import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import { ExternalLink, Menu, X } from "lucide-react";
import { useState } from "react";

export interface MobileNavGroup {
  label: string;
  items: { href: string; label: string; count?: number | null; active?: boolean }[];
}

interface Props {
  groups: MobileNavGroup[];
  siteUrl: string;
  siteName: string;
}

export default function MobileNav({ groups, siteUrl, siteName }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        aria-label="Open navigation"
        className="inline-flex size-9 items-center justify-center rounded-lg border bg-background text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:hidden"
      >
        <Menu className="size-4" aria-hidden="true" />
      </DialogTrigger>
      <DialogBackdrop className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px]" />
      <DialogContent className="fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col border-r bg-sidebar text-sidebar-foreground shadow-2xl">
        <DialogTitle className="sr-only">Navigation</DialogTitle>
        <div className="flex h-16 items-center gap-2.5 border-b border-sidebar-border px-4">
          <div className="flex size-8 items-center justify-center rounded-md bg-sidebar-primary text-xs font-bold text-sidebar-primary-foreground">
            pz
          </div>
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[15px] font-semibold tracking-tight">{siteName}</div>
            <div className="text-[11.5px] text-muted-foreground">local admin</div>
          </div>
          <DialogClose
            aria-label="Close navigation"
            className="ml-auto rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </DialogClose>
        </div>
        <nav className="flex-1 overflow-y-auto p-2.5">
          {groups.map((group) => (
            <div key={group.label}>
              <div className="px-2.5 pb-1 pt-4 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group.label}
              </div>
              {group.items.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  aria-current={item.active ? "page" : undefined}
                  className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium"
                >
                  {item.label}
                  {item.count !== null && item.count !== undefined ? (
                    <span className="ml-auto rounded-full border border-sidebar-border bg-background/70 px-2 py-0.5 text-[10.5px] text-sidebar-accent-foreground">
                      {item.count}
                    </span>
                  ) : null}
                </a>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-sidebar-border p-2.5">
          <a
            href={siteUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent"
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            View site
          </a>
        </div>
      </DialogContent>
    </Dialog>
  );
}
