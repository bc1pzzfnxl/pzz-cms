import "@mdxeditor/editor/style.css";
import {
  BlockTypeSelect,
  BoldItalicUnderlineToggles,
  CreateLink,
  codeBlockPlugin,
  DiffSourceToggleWrapper,
  diffSourcePlugin,
  GenericJsxEditor,
  headingsPlugin,
  InsertImage,
  imagePlugin,
  type JsxComponentDescriptor,
  jsxPlugin,
  ListsToggle,
  linkDialogPlugin,
  linkPlugin,
  listsPlugin,
  MDXEditor,
  type MDXEditorMethods,
  markdownShortcutPlugin,
  quotePlugin,
  tablePlugin,
  thematicBreakPlugin,
  toolbarPlugin,
  UndoRedo,
} from "@mdxeditor/editor";
import {
  type ArticleRevisionSummary,
  convertToWebp,
  convertToWebpVariants,
  countWords,
  MEDIA_VARIANT_WIDTHS,
  mdxComponents,
  normalizeMdxJsx,
  optimizeBodyImages,
  readingMinutes,
  renderMdxToHtml,
  slugify,
} from "@pzz-cms/core";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { useEffect, useRef, useState } from "react";
import { ApiError, toApiError } from "../../lib/client";
import { confirmAction } from "../../lib/confirm";
import { StatusBadge } from "../spectrumui/status-badge";
import InsertMenu from "./InsertMenu";

type Status = "draft" | "published";

interface InitialArticle {
  id: string;
  title: string;
  slug: string;
  description: string;
  bodyMdx: string;
  status: Status;
  ogImageKey: string | null;
  coverAlt: string | null;
  categoryId: string | null;
  seriesId: string | null;
  seriesOrder: number | null;
  createdAt: string | null;
  updatedAt: string | null;
  /** Optimistic concurrency token, sent back on save. */
  rev: number;
  metaTitle: string | null;
  metaDescription: string | null;
  canonicalUrl: string | null;
  noindex: boolean;
}

interface Props {
  initial: InitialArticle | null;
  categories: { id: string; name: string }[];
  series: { id: string; name: string }[];
  snippets: { id: string; name: string; bodyMdx: string }[];
  /** Public site origin, for the SEO previews. */
  siteUrl: string;
}

interface SaveResult {
  id: string;
  slug: string;
  rev: number;
}

interface RecoveryDraft {
  savedAt: string;
  title: string;
  slug: string;
  description: string;
  bodyMdx: string;
  ogImageKey: string | null;
  categoryId: string | null;
  seriesId: string | null;
  seriesOrder: number | null;
  coverAlt: string;
  rev: number;
  metaTitle: string;
  metaDescription: string;
  canonicalUrl: string;
  noindex: boolean;
}

const formatEditorDate = (value: string | null) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(
        date,
      );
};

/**
 * Raw JSX must survive the rich-text editor. Without descriptors MDXEditor
 * treats `<Callout>` as HTML and escapes it to `\<Callout...\>`, which the MDX
 * compiler then renders as text. Register every component authors may write.
 */
const jsxComponentDescriptors: JsxComponentDescriptor[] = [
  {
    name: "Callout",
    kind: "flow",
    props: [
      { name: "type", type: "string" },
      { name: "title", type: "string" },
      { name: "corner", type: "string" },
      { name: "className", type: "string" },
    ],
    hasChildren: true,
    Editor: GenericJsxEditor,
  },
  {
    name: "Quote",
    kind: "flow",
    props: [
      { name: "by", type: "string" },
      { name: "source", type: "string" },
      { name: "title", type: "string" },
      { name: "corner", type: "string" },
      { name: "className", type: "string" },
    ],
    hasChildren: true,
    Editor: GenericJsxEditor,
  },
  {
    name: "Steps",
    kind: "flow",
    props: [
      { name: "title", type: "string" },
      { name: "corner", type: "string" },
      { name: "className", type: "string" },
    ],
    hasChildren: true,
    Editor: GenericJsxEditor,
  },
  {
    name: "Terminal",
    kind: "flow",
    props: [
      { name: "title", type: "string" },
      { name: "prompt", type: "string" },
      { name: "corner", type: "string" },
      { name: "className", type: "string" },
    ],
    hasChildren: true,
    Editor: GenericJsxEditor,
  },
  {
    name: "Faq",
    kind: "flow",
    props: [
      { name: "title", type: "string" },
      { name: "entries", type: "expression" },
      { name: "palette", type: "string" },
      { name: "corner", type: "string" },
      { name: "className", type: "string" },
    ],
    hasChildren: true,
    Editor: GenericJsxEditor,
  },
  {
    name: "Figure",
    kind: "flow",
    props: [
      { name: "src", type: "string", required: true },
      { name: "alt", type: "string", required: true },
      { name: "caption", type: "string" },
      { name: "credit", type: "string" },
      { name: "href", type: "string" },
      { name: "width", type: "string" },
      { name: "height", type: "string" },
      { name: "className", type: "string" },
    ],
    hasChildren: false,
    Editor: GenericJsxEditor,
  },
  {
    name: "GraphCompare",
    kind: "flow",
    props: [
      { name: "title", type: "string", required: true },
      { name: "columns", type: "expression" },
      { name: "rows", type: "expression" },
      { name: "accent", type: "string" },
      { name: "palette", type: "string" },
      { name: "corner", type: "string" },
      { name: "className", type: "string" },
    ],
    hasChildren: true,
    Editor: GenericJsxEditor,
  },
  {
    name: "GraphStat",
    kind: "flow",
    props: [
      { name: "title", type: "string", required: true },
      { name: "items", type: "expression" },
      { name: "corner", type: "string" },
      { name: "className", type: "string" },
    ],
    hasChildren: true,
    Editor: GenericJsxEditor,
  },
  {
    name: "GraphTable",
    kind: "flow",
    props: [
      { name: "title", type: "string", required: true },
      { name: "headers", type: "expression" },
      { name: "rows", type: "expression" },
      { name: "footer", type: "expression" },
      { name: "align", type: "expression" },
      { name: "corner", type: "string" },
      { name: "className", type: "string" },
    ],
    hasChildren: true,
    Editor: GenericJsxEditor,
  },
  {
    name: "GraphTimeline",
    kind: "flow",
    props: [
      { name: "title", type: "string", required: true },
      { name: "events", type: "expression" },
      { name: "palette", type: "string" },
      { name: "corner", type: "string" },
      { name: "className", type: "string" },
    ],
    hasChildren: true,
    Editor: GenericJsxEditor,
  },
  {
    name: "Stat",
    kind: "text",
    props: [
      { name: "value", type: "expression", required: true },
      { name: "format", type: "string" },
      { name: "currency", type: "string" },
      { name: "locale", type: "string" },
      { name: "suffix", type: "string" },
    ],
    hasChildren: false,
    Editor: GenericJsxEditor,
  },
  {
    name: "Reveal",
    kind: "text",
    props: [],
    hasChildren: true,
    Editor: GenericJsxEditor,
  },
  {
    name: "Verse",
    kind: "flow",
    props: [
      { name: "reference", type: "string", required: true },
      { name: "version", type: "string" },
      { name: "original", type: "string" },
      { name: "originalLabel", type: "string" },
      { name: "href", type: "string" },
      { name: "className", type: "string" },
    ],
    hasChildren: true,
    Editor: GenericJsxEditor,
  },
];

const componentNames = Object.keys(mdxComponents);
const jsxPastePattern = new RegExp(`<\\s*(?:${componentNames.join("|")})\\b`);

/** True when the caret sits in an empty text block (the `/` trigger). */
function caretInEmptyBlock(): boolean {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return false;
  const node = selection.anchorNode;
  if (!node) return false;
  const element = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  const block = element?.closest("p, h1, h2, h3, h4, h5, h6, li, blockquote, pre");
  return block ? (block.textContent ?? "").trim() === "" : false;
}

export default function ArticleEditor({ initial, categories, series, snippets, siteUrl }: Props) {
  const articleId = initial?.id ?? null;
  const editorRef = useRef<MDXEditorMethods>(null);
  const insertController = useRef<{ open: () => void } | null>(null);

  function insertBlock(markdown: string) {
    editorRef.current?.insertMarkdown(`\n\n${markdown}\n\n`);
    editorRef.current?.focus();
  }

  const [title, setTitle] = useState(initial?.title ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [bodyMdx, setBodyMdx] = useState(initial?.bodyMdx ?? "");
  const [status, setStatus] = useState<Status>(initial?.status ?? "draft");
  const [rev, setRev] = useState(initial?.rev ?? 0);
  const [conflict, setConflict] = useState(false);
  const [ogImageKey, setOgImageKey] = useState<string | null>(initial?.ogImageKey ?? null);
  const [coverAlt, setCoverAlt] = useState(initial?.coverAlt ?? "");
  const [categoryId, setCategoryId] = useState<string | null>(initial?.categoryId ?? null);
  const [seriesId, setSeriesId] = useState<string | null>(initial?.seriesId ?? null);
  const [seriesOrder, setSeriesOrder] = useState<number | null>(initial?.seriesOrder ?? null);
  const [metaTitle, setMetaTitle] = useState(initial?.metaTitle ?? "");
  const [metaDescription, setMetaDescription] = useState(initial?.metaDescription ?? "");
  const [canonicalUrl, setCanonicalUrl] = useState(initial?.canonicalUrl ?? "");
  const [noindex, setNoindex] = useState(initial?.noindex ?? false);
  const [coverUrl, setCoverUrl] = useState<string | null>(
    initial?.ogImageKey ? `/media/${initial.ogImageKey}` : null,
  );
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [recovery, setRecovery] = useState<RecoveryDraft | null>(null);
  const [otherTab, setOtherTab] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [revisions, setRevisions] = useState<ArticleRevisionSummary[]>([]);
  const [historyView, setHistoryView] = useState<{ rev: number; html: string } | null>(null);
  const [historyBusy, setHistoryBusy] = useState(false);

  // Everything that a save persists, compared as one string: `dirty` is
  // derived, so the autosave can never lag behind the fields.
  const snapshot = JSON.stringify({
    title,
    slug,
    description,
    bodyMdx,
    ogImageKey,
    categoryId,
    seriesId,
    seriesOrder,
    coverAlt,
    metaTitle,
    metaDescription,
    canonicalUrl,
    noindex,
  });
  const [savedSnapshot, setSavedSnapshot] = useState(snapshot);
  const dirty = snapshot !== savedSnapshot;

  const channelRef = useRef<BroadcastChannel | null>(null);
  const inFlightRef = useRef(false);
  const dirtyRef = useRef(dirty);
  const conflictRef = useRef(conflict);
  const saveRef = useRef<((options?: { silent?: boolean }) => Promise<SaveResult | null>) | null>(
    null,
  );
  const [preview, setPreview] = useState("");
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [mediaDims, setMediaDims] = useState<Map<string, { width: number; height: number }>>(
    new Map(),
  );

  // Intrinsic dimensions of every known image, so the live preview reserves
  // space and picks variants exactly like the published page does.
  useEffect(() => {
    let cancelled = false;
    fetch("/admin/api/media/")
      .then((res) => (res.ok ? res.json() : []))
      .then((rows: { key: string; width: number | null; height: number | null }[]) => {
        if (cancelled) return;
        const dims = new Map<string, { width: number; height: number }>();
        for (const row of rows) {
          if (row.width && row.height) dims.set(row.key, { width: row.width, height: row.height });
        }
        setMediaDims(dims);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // Live preview: the same compiler used on save, so the author sees exactly
  // what will be published (Stat, Reveal, mdxcn components included).
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const html = await renderMdxToHtml(normalizeMdxJsx(bodyMdx, componentNames), mdxComponents);
        if (!cancelled) {
          setPreview(optimizeBodyImages(html, mediaDims));
          setPreviewError(null);
        }
      } catch (error) {
        if (!cancelled) {
          setPreviewError(error instanceof Error ? error.message : String(error));
        }
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [bodyMdx, mediaDims]);

  async function uploadMedia(file: File, alt: string) {
    const { blob, width, height } = await convertToWebp(file);
    const variants = await convertToWebpVariants(
      file,
      MEDIA_VARIANT_WIDTHS.filter((variantWidth) => variantWidth < width),
      0.85,
    );
    const form = new FormData();
    const name = `${file.name.replace(/\.[^.]+$/, "") || "image"}.webp`;
    form.append("file", new File([blob], name, { type: "image/webp" }));
    for (const variant of variants) {
      form.append(
        `variant-${variant.width}`,
        new File([variant.blob], `${name.replace(/\.webp$/, "")}-${variant.width}.webp`, {
          type: "image/webp",
        }),
      );
    }
    form.append("width", String(width));
    form.append("height", String(height));
    form.append("alt", alt);

    const res = await fetch("/admin/api/media/", { method: "POST", body: form });
    if (!res.ok) {
      const err = await toApiError(res);
      throw new Error(err.message);
    }
    const data = (await res.json()) as {
      key: string;
      url: string;
      width: number | null;
      height: number | null;
    };
    const { key, width: mediaWidth, height: mediaHeight } = data;
    if (mediaWidth !== null && mediaHeight !== null) {
      // Register the new image immediately so the preview renders it with
      // dimensions without waiting for a reload.
      setMediaDims((prev) => new Map(prev).set(key, { width: mediaWidth, height: mediaHeight }));
    }
    return data;
  }

  async function uploadCover(file: File) {
    setUploading(true);
    setMessage(null);
    try {
      const data = await uploadMedia(file, coverAlt.trim());
      setOgImageKey(data.key);
      setCoverUrl(data.url);
      setMessage("Image uploaded. Save to apply it.");
    } catch (error) {
      setMessage(`Image error: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setUploading(false);
    }
  }

  // MDXEditor image upload: convert to WebP in the browser, store in R2 and
  // insert the public /media/ URL. The alt is left empty; edit the markdown.
  const uploadBodyImage = (image: File): Promise<string> =>
    uploadMedia(image, "").then((data) => data.url);

  async function save(options: { silent?: boolean } = {}): Promise<SaveResult | null> {
    if (!title.trim()) {
      if (!options.silent) setMessage("The title is required.");
      return null;
    }
    if (conflict || inFlightRef.current) return null;

    const snapshotAtStart = snapshot;
    inFlightRef.current = true;
    if (!options.silent) setBusy(true);
    setSaving(true);
    if (!options.silent) setMessage(null);
    try {
      const source = normalizeMdxJsx(bodyMdx, componentNames);
      const bodyHtml = await renderMdxToHtml(source, mdxComponents);
      const payload = {
        title,
        slug: slug.trim() || undefined,
        description,
        bodyMdx: source,
        bodyHtml,
        ogImageKey,
        coverAlt: coverAlt.trim() || null,
        categoryId,
        seriesId,
        seriesOrder: seriesId ? seriesOrder : null,
        metaTitle: metaTitle.trim() || null,
        metaDescription: metaDescription.trim() || null,
        canonicalUrl: canonicalUrl.trim() || null,
        noindex,
        ...(articleId ? { rev } : {}),
      };

      const res = await fetch(
        articleId ? `/admin/api/articles/${articleId}/` : "/admin/api/articles/",
        {
          method: articleId ? "PUT" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        },
      );

      if (!res.ok) {
        const err = await toApiError(res);
        if (err instanceof ApiError && err.code === "REVISION_CONFLICT") {
          setConflict(true);
          setMessage(err.message);
          return null;
        }
        // A silent autosave still reports a real failure: the author must not
        // believe the text is safe when it is not.
        setMessage(err.issueFor("title") ?? err.message);
        return null;
      }

      const data = (await res.json()) as SaveResult;
      if (!articleId) {
        window.location.href = `/admin/${data.id}`;
      } else {
        setSlug(data.slug);
        setRev(data.rev);
        setSavedSnapshot(snapshotAtStart);
        setLastSavedAt(new Date());
        setMessage(null);
        channelRef.current?.postMessage({ type: "saved", id: data.id, rev: data.rev });
        if (!options.silent) {
          (window as Window & { toast?: (message: string) => void }).toast?.("Saved.");
        }
      }
      return data;
    } catch (error) {
      setMessage(`Error: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    } finally {
      inFlightRef.current = false;
      setSaving(false);
      if (!options.silent) setBusy(false);
    }
  }

  // Keep the refs used by timers, unmount handlers and the global shortcuts in
  // sync with the latest render.
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);
  useEffect(() => {
    conflictRef.current = conflict;
  }, [conflict]);
  useEffect(() => {
    saveRef.current = save;
  });

  // Autosave: three seconds after the last change, plus a forced save every
  // minute while the editor is dirty. A conflict stops both.
  // `snapshot` is not read inside: it restarts the debounce on every edit.
  // biome-ignore lint/correctness/useExhaustiveDependencies: snapshot restarts the debounce
  useEffect(() => {
    if (!articleId || !dirty || conflict || saving) return;
    const timer = setTimeout(() => {
      void saveRef.current?.({ silent: true });
    }, 3000);
    return () => clearTimeout(timer);
  }, [articleId, dirty, conflict, saving, snapshot]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (dirtyRef.current && !conflictRef.current) {
        void saveRef.current?.({ silent: true });
      }
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  // A local copy survives a crashed tab or a navigation. At most one write per
  // 30 s, plus one on page hide; never on a new article (there is no id yet).
  const draftKey = articleId ? `pzz:draft:${articleId}` : null;

  useEffect(() => {
    if (!draftKey) return;
    const write = () => {
      if (!dirtyRef.current) return;
      const draft: RecoveryDraft = {
        savedAt: new Date().toISOString(),
        title,
        slug,
        description,
        bodyMdx,
        ogImageKey,
        categoryId,
        seriesId,
        seriesOrder,
        coverAlt,
        rev,
        metaTitle,
        metaDescription,
        canonicalUrl,
        noindex,
      };
      try {
        localStorage.setItem(draftKey, JSON.stringify(draft));
      } catch {
        // Quota or private mode: the server save still works.
      }
    };
    const timer = setInterval(write, 30_000);
    window.addEventListener("pagehide", write);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pagehide", write);
    };
  }, [
    draftKey,
    title,
    slug,
    description,
    bodyMdx,
    ogImageKey,
    categoryId,
    seriesId,
    seriesOrder,
    coverAlt,
    rev,
    metaTitle,
    metaDescription,
    canonicalUrl,
    noindex,
  ]);

  // Offer the local copy only when it is newer than the saved article and
  // actually differs from it.
  useEffect(() => {
    if (!articleId || !initial) return;
    try {
      const raw = localStorage.getItem(`pzz:draft:${articleId}`);
      if (!raw) return;
      const draft = JSON.parse(raw) as RecoveryDraft;
      const differs =
        draft.title !== initial.title ||
        draft.bodyMdx !== initial.bodyMdx ||
        draft.description !== initial.description;
      const serverAt = initial.updatedAt ?? "";
      if (differs && draft.savedAt > serverAt) setRecovery(draft);
    } catch {
      // A corrupted copy is ignored; the server version is the truth.
    }
  }, [articleId, initial]);

  function applyRecovery() {
    if (!recovery) return;
    setTitle(recovery.title);
    setSlug(recovery.slug);
    setDescription(recovery.description);
    setBodyMdx(recovery.bodyMdx);
    setOgImageKey(recovery.ogImageKey);
    setCategoryId(recovery.categoryId);
    setSeriesId(recovery.seriesId);
    setSeriesOrder(recovery.seriesOrder);
    setCoverAlt(recovery.coverAlt);
    setMetaTitle(recovery.metaTitle);
    setMetaDescription(recovery.metaDescription);
    setCanonicalUrl(recovery.canonicalUrl);
    setNoindex(recovery.noindex);
    setRecovery(null);
  }

  function discardRecovery() {
    if (articleId) localStorage.removeItem(`pzz:draft:${articleId}`);
    setRecovery(null);
  }

  // Leave guard: a browser close and an in-admin link both ask first.
  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  useEffect(() => {
    const handler = (event: MouseEvent) => {
      if (!dirtyRef.current) return;
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      const href = anchor?.getAttribute("href") ?? "";
      if (!href.startsWith("/admin/")) return;
      if (!window.confirm("Leave without saving? Your changes will be lost.")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    document.addEventListener("click", handler, true);
    return () => document.removeEventListener("click", handler, true);
  }, []);

  // Two tabs on one article: the server stays the arbiter (409), but telling
  // the other tab early avoids typing into a version that will be refused.
  useEffect(() => {
    if (!articleId || typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("pzz-editor");
    channelRef.current = channel;
    channel.onmessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; id?: string; rev?: number } | null;
      if (!data || data.id !== articleId) return;
      if (data.type === "saved" && typeof data.rev === "number") {
        // Never silently adopt the other tab's revision: this view no longer
        // matches the server, so a later save could overwrite it.
        setOtherTab(true);
        setConflict(true);
      }
    };
    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, [articleId]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape" && focusMode) setFocusMode(false);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveRef.current?.();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [focusMode]);

  async function openPreview(rotate = false) {
    if (!articleId) return;
    if (rotate) {
      const yes = await confirmAction({
        title: "Generate a new preview link?",
        description: "The previous link stops working immediately.",
        confirmLabel: "New preview link",
      });
      if (!yes) return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(
        `/admin/api/articles/${articleId}/preview/${rotate ? "?rotate=1" : ""}`,
        { method: "POST" },
      );
      if (!res.ok) {
        setMessage((await toApiError(res)).message);
        return;
      }
      const data = (await res.json()) as { url: string };
      window.open(data.url, "_blank", "noopener");
      if (rotate) {
        (window as Window & { toast?: (message: string) => void }).toast?.(
          "Preview link regenerated.",
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function loadHistory() {
    if (!articleId) return;
    setShowHistory(true);
    setHistoryBusy(true);
    setHistoryView(null);
    try {
      const res = await fetch(`/admin/api/articles/${articleId}/revisions/`);
      if (!res.ok) {
        setMessage((await toApiError(res)).message);
        return;
      }
      setRevisions((await res.json()) as ArticleRevisionSummary[]);
    } finally {
      setHistoryBusy(false);
    }
  }

  async function viewRevision(revision: ArticleRevisionSummary) {
    if (!articleId) return;
    setHistoryBusy(true);
    try {
      const res = await fetch(`/admin/api/articles/${articleId}/revisions/${revision.id}/`);
      if (!res.ok) {
        setMessage((await toApiError(res)).message);
        return;
      }
      const data = (await res.json()) as { rev: number; bodyHtml: string };
      setHistoryView({ rev: data.rev, html: data.bodyHtml });
    } finally {
      setHistoryBusy(false);
    }
  }

  async function restoreRevision(revision: ArticleRevisionSummary) {
    if (!articleId) return;
    const yes = await confirmAction({
      title: `Restore version ${revision.rev}?`,
      description: "The current text is kept in the history.",
      confirmLabel: "Restore version",
    });
    if (!yes) return;
    setHistoryBusy(true);
    try {
      const res = await fetch(
        `/admin/api/articles/${articleId}/revisions/${revision.id}/restore/`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ rev }),
        },
      );
      if (!res.ok) {
        setMessage((await toApiError(res)).message);
        return;
      }
      window.location.reload();
    } finally {
      setHistoryBusy(false);
    }
  }

  async function changeStatus(next: Status) {
    const saved = await save();
    if (!saved?.id) return;

    setBusy(true);
    try {
      const res = await fetch(`/admin/api/articles/${saved.id}/status/`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!res.ok) {
        const err = await toApiError(res);
        setMessage(err.message);
        return;
      }
      setStatus(next);
      window.location.assign("/admin/articles/");
    } finally {
      setBusy(false);
    }
  }

  const words = countWords(bodyMdx);
  const minutes = readingMinutes(words);
  const effectiveSlug = slug.trim() || initial?.slug || slugify(title);
  const slugWillChange = Boolean(
    initial?.status === "published" && slug.trim() && slug.trim() !== initial.slug,
  );
  const siteBase = siteUrl.replace(/\/+$/, "");
  const siteHost = (() => {
    try {
      return new URL(siteUrl).host;
    } catch {
      return "example.com";
    }
  })();
  const serpTitle = metaTitle.trim() || title.trim() || "Article title";
  const serpDescription =
    metaDescription.trim() || description.trim() || "The meta description appears here.";
  const socialImage = coverUrl;

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <a href="/admin/articles/" className="hover:underline">
            Articles
          </a>
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-3.5 w-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path d="m9 18 6-6-6-6" />
          </svg>
          <span className="max-w-full truncate font-medium text-foreground sm:max-w-[420px]">
            {articleId ? title || "Untitled" : "New article"}
          </span>
          {status === "published" ? (
            <StatusBadge status="published" className="ml-1">
              published
            </StatusBadge>
          ) : (
            <StatusBadge status="draft" className="ml-1">
              draft
            </StatusBadge>
          )}
          <span
            className="ml-2 text-xs text-muted-foreground"
            data-testid="save-state"
            aria-live="polite"
          >
            {conflict
              ? "Conflict"
              : saving
                ? "Saving…"
                : dirty
                  ? "Unsaved changes"
                  : lastSavedAt
                    ? `Saved ${lastSavedAt.toLocaleTimeString("en", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}`
                    : ""}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href="/admin/articles/" className="btn btn-ghost">
            Cancel
          </a>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setFocusMode((value) => !value)}
          >
            {focusMode ? "Exit focus" : "Focus"}
          </button>
          <button
            type="submit"
            data-testid="save"
            disabled={busy || saving}
            aria-busy={saving}
            className="btn btn-outline"
          >
            {saving ? "Saving…" : "Save"}
          </button>
          {status === "published" ? (
            <button
              type="button"
              data-testid="unpublish"
              onClick={() => void changeStatus("draft")}
              disabled={busy}
              className="btn btn-outline"
            >
              Unpublish
            </button>
          ) : (
            <button
              type="button"
              data-testid="publish"
              onClick={() => void changeStatus("published")}
              disabled={busy}
              className="btn btn-primary"
            >
              Publish
            </button>
          )}
        </div>
      </div>

      <div
        className={
          focusMode
            ? "grid grid-cols-1 items-start gap-4"
            : "grid grid-cols-1 items-start gap-4 xl:grid-cols-3"
        }
      >
        <div className={focusMode ? "col-span-1 space-y-4" : "space-y-4 xl:col-span-2"}>
          {recovery && (
            <div
              className="card border-foreground/15 bg-muted/40 p-4 text-sm"
              data-testid="recovery"
            >
              <p className="font-medium">
                Unsaved changes from {formatEditorDate(recovery.savedAt)} are still here.
              </p>
              <p className="mt-1 text-muted-foreground">
                The local copy is newer than the saved article.
              </p>
              <div className="mt-3 flex gap-2">
                <button type="button" className="btn btn-outline btn-sm" onClick={applyRecovery}>
                  Recover
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={discardRecovery}>
                  Discard
                </button>
              </div>
            </div>
          )}

          <div className="card space-y-5 p-6">
            <Field name="title">
              <FieldLabel className="field-label">Title</FieldLabel>
              <Input
                data-testid="title"
                className="input mt-1"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </Field>

            <Field name="slug">
              <FieldLabel className="field-label">Slug</FieldLabel>
              <Input
                data-testid="slug"
                className="input mt-1"
                value={slug}
                placeholder="mon-article"
                onChange={(event) => setSlug(event.target.value)}
              />
              <p className="field-help">
                <span className="font-mono">/{effectiveSlug || "…"}/</span>
                {initial?.status === "published"
                  ? " — published: the slug no longer follows the title."
                  : " — generated from the title when empty."}
              </p>
              {slugWillChange && initial ? (
                <p className="field-help" data-testid="slug-redirect-note">
                  Saving adds a permanent 301 from /{initial.slug}/ to the new path.
                </p>
              ) : null}
            </Field>

            <Field name="description">
              <FieldLabel className="field-label">Description (SEO)</FieldLabel>
              <Textarea
                data-testid="description"
                className="textarea mt-1"
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </Field>

            <div>
              <label className="field-label" htmlFor="category">
                Category
              </label>
              <select
                id="category"
                data-testid="category"
                className="select mt-1"
                value={categoryId ?? ""}
                onChange={(event) => setCategoryId(event.target.value || null)}
              >
                <option value="">No category</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label" htmlFor="series">
                Series
              </label>
              <select
                id="series"
                data-testid="series"
                className="select mt-1"
                value={seriesId ?? ""}
                onChange={(event) => {
                  const next = event.target.value || null;
                  setSeriesId(next);
                  setSeriesOrder(next && next === initial?.seriesId ? seriesOrder : null);
                }}
              >
                <option value="">No series</option>
                {series.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </select>
              {seriesId && (
                <div className="mt-3">
                  <label className="field-label" htmlFor="series-order">
                    Position in the series
                  </label>
                  <Input
                    id="series-order"
                    data-testid="series-order"
                    className="input mt-1"
                    type="number"
                    min={1}
                    value={seriesOrder === null ? "" : String(seriesOrder)}
                    placeholder="Last"
                    onChange={(event) =>
                      setSeriesOrder(event.target.value ? Number(event.target.value) : null)
                    }
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Leave empty to add it at the end. Reorder the whole series on the Series page.
                  </p>
                </div>
              )}
            </div>

            <div>
              <span className="field-label">Cover image</span>
              {coverUrl ? (
                <img src={coverUrl} alt="" className="mt-2 h-32 rounded-md border object-cover" />
              ) : (
                <div className="mt-2 flex h-24 items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground">
                  No cover image yet
                </div>
              )}
              <Field name="coverAlt">
                <FieldLabel className="field-label mt-3">Cover alt text</FieldLabel>
                <Input
                  data-testid="cover-alt"
                  className="input mt-1"
                  value={coverAlt}
                  onChange={(event) => setCoverAlt(event.target.value)}
                  placeholder="Describe the image: subject, source, date"
                />
              </Field>
              <p className="field-help">
                Shown under the image and read by screen readers. Empty: the article title is used
                as the fallback.
              </p>
              <input
                type="file"
                accept="image/*"
                data-testid="cover-input"
                aria-label="Upload a cover image"
                disabled={uploading}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void uploadCover(file);
                }}
                className="mt-2 block text-sm"
              />
              <p className="field-help">Converted to WebP in the browser before upload.</p>
            </div>
          </div>

          <div className="card space-y-5 p-6">
            <div>
              <div className="text-[15px] font-medium">SEO &amp; social</div>
              <p className="mt-1 text-xs text-muted-foreground">
                Overrides for the public &lt;head&gt;. Empty fields fall back to the article title
                and description.
              </p>
            </div>

            <Field name="metaTitle">
              <FieldLabel className="field-label">Meta title</FieldLabel>
              <Input
                data-testid="meta-title"
                className="input mt-1"
                value={metaTitle}
                onChange={(event) => setMetaTitle(event.target.value)}
                placeholder={title || "Article title"}
              />
              <div className="mt-1 flex items-baseline justify-between gap-3 text-xs">
                <span className="text-muted-foreground">
                  Empty: the article title, with the site name appended. Recommended 50–60.
                </span>
                <span
                  className={
                    metaTitle.length > 60
                      ? "shrink-0 text-destructive"
                      : "shrink-0 text-muted-foreground"
                  }
                >
                  {metaTitle.length} / 60
                </span>
              </div>
            </Field>

            <Field name="metaDescription">
              <FieldLabel className="field-label">Meta description</FieldLabel>
              <Textarea
                data-testid="meta-description"
                className="textarea mt-1"
                rows={2}
                value={metaDescription}
                onChange={(event) => setMetaDescription(event.target.value)}
                placeholder={
                  description || "The description shown by search engines and social cards."
                }
              />
              <div className="mt-1 flex items-baseline justify-between gap-3 text-xs">
                <span className="text-muted-foreground">
                  Empty: the excerpt above. Recommended 120–160.
                </span>
                <span
                  className={
                    metaDescription.length > 160
                      ? "shrink-0 text-destructive"
                      : "shrink-0 text-muted-foreground"
                  }
                >
                  {metaDescription.length} / 160
                </span>
              </div>
            </Field>

            <Field name="canonicalUrl">
              <FieldLabel className="field-label">Canonical URL</FieldLabel>
              <Input
                data-testid="canonical-url"
                className="input mt-1"
                value={canonicalUrl}
                onChange={(event) => setCanonicalUrl(event.target.value)}
                placeholder={`${siteBase}/${slug || "slug"}/`}
              />
              <p className="field-help">
                Optional. A path like <code>/slug/</code> or a full URL. Empty: the article URL.
              </p>
            </Field>

            <label className="flex items-start gap-2.5 text-sm">
              <input
                type="checkbox"
                data-testid="noindex"
                className="mt-0.5 h-4 w-4"
                checked={noindex}
                onChange={(event) => setNoindex(event.target.checked)}
              />
              <span>
                <span className="font-medium">Hide from search engines</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Adds <code>noindex, nofollow</code> and removes the article from the sitemap and
                  llms.txt. The page stays reachable.
                </span>
              </span>
            </label>

            <div className="rounded-md border p-3" data-testid="serp-preview">
              <div className="text-xs text-muted-foreground">Search preview</div>
              <div className="mt-2 min-w-0">
                <div className="truncate text-[15px] leading-5 text-foreground">
                  {serpTitle}
                  {metaTitle.trim() ? "" : ` | ${siteHost}`}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {siteHost} › {slug || "slug"}
                </div>
                <div className="mt-1 line-clamp-2 text-[13px] leading-5 text-muted-foreground">
                  {serpDescription}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="overflow-hidden rounded-md border">
                <div className="flex h-[110px] items-center justify-center bg-muted text-xs text-foreground/70">
                  {socialImage ? (
                    <img src={socialImage} alt="" className="h-full w-full object-cover" />
                  ) : (
                    "Cover image"
                  )}
                </div>
                <div className="p-2.5">
                  <div className="truncate text-[13px] font-medium">{serpTitle}</div>
                  <div className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                    {serpDescription}
                  </div>
                  <div className="mt-1 text-[11px] uppercase text-muted-foreground">{siteHost}</div>
                </div>
              </div>
              <div className="rounded-md border p-3">
                <div className="text-[11px] uppercase text-muted-foreground">{siteHost}</div>
                <div className="mt-1 line-clamp-2 text-[13px] font-semibold">{serpTitle}</div>
                <div className="mt-1 line-clamp-3 text-xs text-muted-foreground">
                  {serpDescription}
                </div>
                <div className="mt-2 truncate text-[11px] text-muted-foreground">
                  {siteHost}/{slug || "slug"}/
                </div>
              </div>
            </div>
          </div>

          <div className="card p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="field-label">Body (MDX)</span>
              <span className="text-xs text-muted-foreground" data-testid="word-count">
                {words} words · {minutes} min read
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Insert a component or snippet from the Insert menu, or type <code>/</code> in an empty
              block. For raw JSX, use Source mode (the Diff/Source toggle).
            </p>
            {/* biome-ignore lint/a11y/noStaticElementInteractions: the editor inside is the interactive element; the handler only opens the Insert menu */}
            <div
              data-testid="body-editor"
              className="mt-1 rounded-md border"
              onKeyDown={(event) => {
                if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
                if (!caretInEmptyBlock()) return;
                event.preventDefault();
                insertController.current?.open();
              }}
              onPasteCapture={(event) => {
                const text = event.clipboardData.getData("text/plain");
                if (!jsxPastePattern.test(text)) return;
                // Let the MDX parser create a JSX node instead of escaping the
                // pasted tag as text.
                event.preventDefault();
                event.stopPropagation();
                editorRef.current?.insertMarkdown(text);
              }}
            >
              <MDXEditor
                ref={editorRef}
                markdown={bodyMdx}
                onChange={setBodyMdx}
                plugins={[
                  headingsPlugin(),
                  listsPlugin(),
                  quotePlugin(),
                  tablePlugin(),
                  thematicBreakPlugin(),
                  linkPlugin(),
                  linkDialogPlugin(),
                  imagePlugin({ imageUploadHandler: uploadBodyImage }),
                  codeBlockPlugin(),
                  diffSourcePlugin(),
                  jsxPlugin({ jsxComponentDescriptors }),
                  markdownShortcutPlugin(),
                  toolbarPlugin({
                    toolbarContents: () => (
                      <DiffSourceToggleWrapper>
                        <UndoRedo />
                        <BoldItalicUnderlineToggles />
                        <BlockTypeSelect />
                        <ListsToggle />
                        <CreateLink />
                        <InsertImage />
                        <InsertMenu
                          controller={insertController}
                          snippets={snippets}
                          onInsert={insertBlock}
                        />
                      </DiffSourceToggleWrapper>
                    ),
                  }),
                ]}
              />
            </div>
          </div>

          <div className="card p-4">
            <span className="field-label">Preview</span>
            <div
              data-testid="preview"
              className="mdx-preview mt-1 rounded-md border p-4"
              // biome-ignore lint/security/noDangerouslySetInnerHtml: compiled locally from the author's own MDX
              dangerouslySetInnerHTML={{ __html: preview }}
            />
            {previewError && <p className="mt-1 text-xs text-destructive">{previewError}</p>}
          </div>

          {showHistory && (
            <div className="card p-4" data-testid="history">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">History</span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setShowHistory(false);
                    setHistoryView(null);
                  }}
                >
                  Close
                </button>
              </div>
              {historyBusy && (
                <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
                  Loading…
                </p>
              )}
              <ul className="mt-2 divide-y">
                {revisions.map((revision) => (
                  <li
                    key={revision.id}
                    className="flex flex-col gap-2 py-2 text-[13px] sm:flex-row sm:items-center sm:gap-3"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="w-8 shrink-0 font-mono text-xs text-muted-foreground">
                        v{revision.rev}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate" title={revision.title}>
                          {revision.title}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {formatEditorDate(revision.createdAt)}
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2 pl-10 sm:pl-0">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => void viewRevision(revision)}
                      >
                        View
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => void restoreRevision(revision)}
                      >
                        Restore
                      </button>
                    </div>
                  </li>
                ))}
                {!historyBusy && revisions.length === 0 && (
                  <li className="py-2 text-xs text-muted-foreground">No versions yet.</li>
                )}
              </ul>
              {historyView && (
                <div className="mt-3 rounded-md border p-3">
                  <div className="text-xs text-muted-foreground">Version {historyView.rev}</div>
                  <div
                    className="mdx-preview mt-1"
                    // biome-ignore lint/security/noDangerouslySetInnerHtml: compiled locally from the author's own MDX
                    dangerouslySetInnerHTML={{ __html: historyView.html }}
                  />
                </div>
              )}
            </div>
          )}

          {conflict && (
            <div className="card border-destructive/40 p-4 text-sm" data-testid="conflict">
              <p className="font-medium">
                {otherTab
                  ? "Another tab saved this article."
                  : "This article changed in another tab."}
              </p>
              <p className="mt-1 text-muted-foreground">
                Reload to get the latest version; this page will not overwrite it.
              </p>
              <button
                type="button"
                className="btn btn-outline btn-sm mt-3"
                onClick={() => window.location.reload()}
              >
                Reload
              </button>
            </div>
          )}

          {message && (
            <p
              data-testid="message"
              role="status"
              aria-live="polite"
              className="text-sm text-muted-foreground"
            >
              {message}
            </p>
          )}
        </div>

        {!focusMode && (
          <aside className="space-y-4">
            <div className="card p-6">
              <div className="text-[15px] font-medium">Publication</div>
              <div className="mt-4 space-y-4">
                <div>
                  <div className="field-label">Status</div>
                  {status === "published" ? (
                    <StatusBadge status="published">published</StatusBadge>
                  ) : (
                    <StatusBadge status="draft">draft</StatusBadge>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="btn btn-outline btn-sm flex-1"
                      disabled={!articleId || busy}
                      onClick={() => void openPreview()}
                    >
                      Preview
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={!articleId || busy}
                      title="Regenerate the link: the previous one stops working"
                      onClick={() => void openPreview(true)}
                    >
                      New link
                    </button>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm w-full"
                    disabled={!articleId}
                    onClick={() => void loadHistory()}
                  >
                    History
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3 text-[13px]">
                  <div>
                    <div className="text-muted-foreground">Created</div>
                    <div className="mt-0.5 font-medium">
                      {formatEditorDate(initial?.createdAt ?? null)}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Updated</div>
                    <div className="mt-0.5 font-medium">
                      {formatEditorDate(initial?.updatedAt ?? null)}
                    </div>
                  </div>
                </div>
                <div className="rounded-md border p-3 text-[13px]">
                  <div className="text-muted-foreground">Public URL</div>
                  <div className="mt-1 truncate font-mono text-xs">/{slug || "…"}/</div>
                </div>
              </div>
            </div>
            <div className="card p-6 text-[13px] text-muted-foreground">
              <div className="text-[15px] font-medium text-foreground">Help</div>
              <p className="mt-1.5">
                The preview compiles the MDX with the same engine as publication: what you see is
                what gets served.
              </p>
              <p className="mt-2">
                Images added in the body are converted to WebP, uploaded to R2 and referenced with
                their dimensions.
              </p>
            </div>
          </aside>
        )}
      </div>
    </form>
  );
}
