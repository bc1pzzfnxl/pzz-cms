import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandItemIcon,
  CommandList,
} from "@ui-sdk/react/command";
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import {
  ExternalLink,
  Files,
  FileText,
  FolderTree,
  Image,
  LayoutDashboard,
  Link2,
  type LucideIcon,
  Palette,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Webhook,
} from "lucide-react";
import { useState } from "react";

export interface PaletteItem {
  value: string;
  label: string;
  href: string;
  icon?: string;
}

export interface PaletteGroup {
  label: string;
  items: PaletteItem[];
}

const icons: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  articles: FileText,
  categories: FolderTree,
  documents: FileText,
  files: Files,
  media: Image,
  appearance: Palette,
  redirects: Link2,
  quality: ShieldCheck,
  identity: Settings,
  webhooks: Webhook,
  external: ExternalLink,
  new: Plus,
};

interface Props {
  groups: PaletteGroup[];
  recent: PaletteItem[];
  siteUrl: string;
}

export default function AdminCommand({ groups, recent, siteUrl }: Props) {
  const [open, setOpen] = useState(false);

  const go = (value: string) => {
    const href = value === "action:new" ? "/admin/new/" : value === "action:view" ? siteUrl : value;
    if (/^https?:\/\//.test(href)) {
      window.open(href, "_blank", "noreferrer");
    } else {
      window.location.href = href;
    }
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        shortcut="mod+k"
        className="group flex h-9 w-full items-center gap-2 rounded-lg border bg-background px-3 text-left text-[13px] text-muted-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate sm:hidden">Search…</span>
        <span className="hidden truncate sm:inline">Search pages, articles, actions…</span>
        <span className="ml-auto hidden rounded border bg-muted px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground sm:inline">
          Ctrl K
        </span>
      </DialogTrigger>
      <DialogBackdrop className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px]" />
      <DialogContent className="fixed left-1/2 top-[12vh] z-50 w-[min(620px,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-xl border bg-popover p-0 text-popover-foreground shadow-2xl">
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <Command
          onAction={go}
          className="flex max-h-[min(520px,75vh)] flex-col overflow-hidden p-2"
        >
          <div className="mb-2 flex h-10 shrink-0 items-center gap-2 rounded-lg border bg-background px-3">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <CommandInput
              aria-label="Search commands"
              placeholder="Type a page, an article or an action…"
              className="h-full w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
            <kbd className="hidden rounded border bg-muted px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground sm:inline">
              Esc
            </kbd>
          </div>
          <CommandEmpty className="px-3 py-8 text-center text-sm text-muted-foreground">
            No results.
          </CommandEmpty>
          <CommandList className="min-h-0 flex-1 overflow-y-auto">
            {groups.map((group) => (
              <CommandGroup key={group.label}>
                <CommandGroupLabel className="px-2.5 pb-1 pt-3 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.label}
                </CommandGroupLabel>
                {group.items.map((item) => (
                  <CommandItem
                    key={item.value}
                    value={item.href}
                    label={item.label}
                    className="flex cursor-default items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground data-[highlighted]:bg-accent"
                  >
                    <CommandItemIcon className="shrink-0 text-muted-foreground">
                      {(() => {
                        const Icon = icons[item.icon ?? "articles"] ?? FileText;
                        return <Icon className="size-4" aria-hidden="true" />;
                      })()}
                    </CommandItemIcon>
                    <span className="truncate">{item.label}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
            {recent.length > 0 ? (
              <CommandGroup>
                <CommandGroupLabel className="px-2.5 pb-1 pt-3 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Recent articles
                </CommandGroupLabel>
                {recent.map((item) => (
                  <CommandItem
                    key={item.value}
                    value={item.href}
                    label={item.label}
                    className="flex cursor-default items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground data-[highlighted]:bg-accent"
                  >
                    <CommandItemIcon className="shrink-0 text-muted-foreground">
                      <FileText className="size-4" aria-hidden="true" />
                    </CommandItemIcon>
                    <span className="truncate">{item.label}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            <CommandGroup>
              <CommandGroupLabel className="px-2.5 pb-1 pt-3 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                Actions
              </CommandGroupLabel>
              <CommandItem
                value="action:new"
                label="New article"
                className="flex cursor-default items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground data-[highlighted]:bg-accent"
              >
                <CommandItemIcon className="shrink-0 text-muted-foreground">
                  <Plus className="size-4" aria-hidden="true" />
                </CommandItemIcon>
                New article
              </CommandItem>
              <CommandItem
                value="action:view"
                label="View site"
                className="flex cursor-default items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground data-[highlighted]:bg-accent"
              >
                <CommandItemIcon className="shrink-0 text-muted-foreground">
                  <ExternalLink className="size-4" aria-hidden="true" />
                </CommandItemIcon>
                View site
              </CommandItem>
            </CommandGroup>
          </CommandList>
          <div className="mt-2 flex shrink-0 items-center gap-2 border-t px-2.5 pt-2 text-[11px] text-muted-foreground">
            <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono">↑↓</kbd>
            Navigate
            <kbd className="ml-2 rounded border bg-muted px-1.5 py-0.5 font-mono">↵</kbd>
            Open
            <span className="ml-auto truncate">{siteUrl}</span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
