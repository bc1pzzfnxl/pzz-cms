import { useEffect, useRef, useState } from "react";
import { insertTemplates } from "../../lib/insert-templates";

interface SnippetOption {
  id: string;
  name: string;
  bodyMdx: string;
}

interface Props {
  /** Lets the editor open the menu from the `/` shortcut. */
  controller: { current: { open: () => void } | null };
  snippets: SnippetOption[];
  onInsert: (markdown: string) => void;
}

/**
 * The Insert menu, rendered inside MDXEditor's toolbar. It inserts components
 * from `insertTemplates` and saved snippets at the current selection; the `/`
 * shortcut in the editor opens the same menu.
 */
export default function InsertMenu({ controller, snippets, onInsert }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    controller.current = { open: () => setOpen(true) };
    return () => {
      controller.current = null;
    };
  }, [controller]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const timer = setTimeout(() => searchRef.current?.focus(), 0);
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const term = query.trim().toLowerCase();
  const components = insertTemplates.filter(
    (template) =>
      !term ||
      template.name.toLowerCase().includes(term) ||
      template.description.toLowerCase().includes(term),
  );
  const matchingSnippets = snippets.filter(
    (snippet) => !term || snippet.name.toLowerCase().includes(term),
  );

  const choose = (markdown: string) => {
    onInsert(markdown);
    setOpen(false);
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        data-testid="insert-menu"
        aria-haspopup="dialog"
        aria-expanded={open}
        className="btn btn-ghost btn-sm h-8 px-2 text-[12px]"
        onClick={() => setOpen((value) => !value)}
      >
        Insert
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Insert a component or snippet"
          data-testid="insert-panel"
          className="absolute left-0 top-full z-50 mt-1 w-[300px] rounded-md border bg-popover p-2 text-popover-foreground shadow-lg"
        >
          <input
            ref={searchRef}
            data-testid="insert-search"
            className="input h-8 text-[13px]"
            placeholder="Search components and snippets…"
            aria-label="Search components and snippets"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />

          <div className="mt-2 max-h-[340px] overflow-y-auto">
            {components.length > 0 && (
              <section aria-label="Components">
                <p className="px-1 py-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                  Components
                </p>
                <ul>
                  {components.map((template) => (
                    <li key={template.name}>
                      <button
                        type="button"
                        data-testid={`insert-${template.name.toLowerCase()}`}
                        className="w-full rounded px-2 py-1.5 text-left hover:bg-muted"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => choose(template.markdown)}
                      >
                        <span className="block text-[13px] font-medium">{template.name}</span>
                        <span className="block text-[11px] leading-4 text-muted-foreground">
                          {template.description}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {matchingSnippets.length > 0 && (
              <section aria-label="Snippets" className="mt-2 border-t pt-2">
                <p className="px-1 py-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                  Snippets
                </p>
                <ul>
                  {matchingSnippets.map((snippet) => (
                    <li key={snippet.id}>
                      <button
                        type="button"
                        data-testid={`insert-snippet-${snippet.id}`}
                        className="w-full rounded px-2 py-1.5 text-left text-[13px] hover:bg-muted"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => choose(snippet.bodyMdx)}
                      >
                        {snippet.name}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {components.length === 0 && matchingSnippets.length === 0 && (
              <p className="px-2 py-3 text-[13px] text-muted-foreground">No match.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
