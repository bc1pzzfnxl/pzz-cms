import remarkGfm from "remark-gfm";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { slugify } from "./slug";

/**
 * A light, AST-based content linter (not a regex pass). It checks the things
 * the SEO checklist and the public layout care about: metadata lengths, the
 * single-H1 rule, heading order, image alt text, descriptive links and the
 * shape of internal links.
 *
 * The AST comes from the same parser family as the MDX compiler, so JSX
 * components are seen as nodes instead of text.
 */

/** The subset of an mdast node the linter reads. */
interface MdastNode {
  type: string;
  depth?: number;
  value?: string;
  alt?: string | null;
  url?: string;
  identifier?: string;
  children?: MdastNode[];
  name?: string | null;
  attributes?: {
    type: string;
    name: string;
    value?: string | null | { value?: string | null };
  }[];
}

export type LintSeverity = "error" | "warning" | "info";

export interface LintIssue {
  rule: string;
  severity: LintSeverity;
  message: string;
}

export interface LintInput {
  title: string;
  description: string;
  slug: string;
  metaTitle?: string | null;
  metaDescription?: string | null;
  bodyMdx: string;
}

/** One link found in an article body, with the visible text. */
export interface ContentLink {
  href: string;
  text: string;
}

export interface BrokenLink {
  articleSlug: string;
  href: string;
  path: string;
  text: string;
}

interface ParsedBody {
  tree: MdastNode | null;
  error: string | null;
}

function parseBody(bodyMdx: string): ParsedBody {
  try {
    const tree = unified().use(remarkParse).use(remarkGfm).use(remarkMdx).parse(bodyMdx);
    return { tree: tree as unknown as MdastNode, error: null };
  } catch (cause) {
    return {
      tree: null,
      error: cause instanceof Error ? cause.message : String(cause),
    };
  }
}

/** Depth-first walk over the node tree. */
function walk(node: MdastNode, visit: (node: MdastNode) => void): void {
  visit(node);
  for (const child of node.children ?? []) walk(child, visit);
}

/** Visible text of a node, used for link labels. */
function textOf(node: MdastNode): string {
  if (node.type === "text" || node.type === "inlineCode") return node.value ?? "";
  return (node.children ?? []).map(textOf).join("");
}

function jsxAttribute(node: MdastNode, name: string): string | null {
  const attribute = node.attributes?.find((item) => item.name === name);
  if (!attribute) return null;
  const value = attribute.value;
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && typeof value.value === "string") return value.value;
  return "";
}

const VAGUE_LINK_TEXT = new Set([
  "click here",
  "here",
  "read more",
  "more",
  "link",
  "this",
  "cliquez ici",
  "ici",
  "en savoir plus",
  "lire la suite",
]);

function pushOnce(issues: LintIssue[], issue: LintIssue): void {
  if (issues.some((item) => item.rule === issue.rule && item.message === issue.message)) return;
  issues.push(issue);
}

/** Lint one article. `bodyMdx` is parsed once, whatever the number of rules. */
export function lintArticle(input: LintInput): LintIssue[] {
  const issues: LintIssue[] = [];
  const metaTitle = input.metaTitle?.trim() || input.title.trim();
  const metaDescription = input.metaDescription?.trim() || input.description.trim();

  if (metaTitle.length === 0) {
    pushOnce(issues, {
      rule: "title-empty",
      severity: "error",
      message: "The title is empty.",
    });
  } else if (metaTitle.length > 60) {
    pushOnce(issues, {
      rule: "title-long",
      severity: "warning",
      message: `The title is ${metaTitle.length} characters; search results truncate after about 60.`,
    });
  } else if (metaTitle.length < 30) {
    pushOnce(issues, {
      rule: "title-short",
      severity: "info",
      message: `The title is ${metaTitle.length} characters; 50–60 works best.`,
    });
  }

  if (metaDescription.length === 0) {
    pushOnce(issues, {
      rule: "description-empty",
      severity: "warning",
      message: "No description: search engines will pick their own excerpt.",
    });
  } else if (metaDescription.length > 160) {
    pushOnce(issues, {
      rule: "description-long",
      severity: "warning",
      message: `The description is ${metaDescription.length} characters; results cut near 160.`,
    });
  }

  if (input.slug && slugify(input.slug) !== input.slug) {
    pushOnce(issues, {
      rule: "slug-ascii",
      severity: "warning",
      message: "The slug is not ASCII kebab-case; accents and spaces fragment URLs.",
    });
  }

  const { tree, error } = parseBody(input.bodyMdx);
  if (error) {
    issues.push({
      rule: "mdx-invalid",
      severity: "error",
      message: `The MDX does not parse: ${error}`,
    });
    return issues;
  }
  if (!tree) return issues;

  if (input.bodyMdx.trim() === "") {
    pushOnce(issues, {
      rule: "body-empty",
      severity: "warning",
      message: "The body is empty.",
    });
  }

  const definitions = new Map<string, string>();
  walk(tree, (node) => {
    if (node.type === "definition" && node.identifier && node.url) {
      definitions.set(node.identifier, node.url);
    }
  });

  let h1Count = 0;
  let previousDepth = 0;
  let firstHeading = true;

  walk(tree, (node) => {
    if (node.type === "heading") {
      const depth = node.depth ?? 0;
      if (depth === 1) h1Count += 1;
      if (!firstHeading && depth > previousDepth + 1) {
        pushOnce(issues, {
          rule: "heading-skip",
          severity: "warning",
          message: `A heading jumps from h${previousDepth} to h${depth}; keep the outline in order.`,
        });
      }
      previousDepth = depth;
      firstHeading = false;
    }

    if (node.type === "image") {
      const alt = node.alt?.trim() ?? "";
      if (!alt) {
        pushOnce(issues, {
          rule: "image-alt",
          severity: "error",
          message: "An image has no alt text.",
        });
      }
      if (node.url && /^https?:\/\//i.test(node.url)) {
        pushOnce(issues, {
          rule: "image-remote",
          severity: "warning",
          message: "A remote image bypasses the WebP/R2 pipeline; upload it instead.",
        });
      }
    }

    if (node.type === "imageReference") {
      const url = node.identifier ? definitions.get(node.identifier) : undefined;
      if (!(node.alt ?? "").trim()) {
        pushOnce(issues, {
          rule: "image-alt",
          severity: "error",
          message: "An image has no alt text.",
        });
      }
      if (url && /^https?:\/\//i.test(url)) {
        pushOnce(issues, {
          rule: "image-remote",
          severity: "warning",
          message: "A remote image bypasses the WebP/R2 pipeline; upload it instead.",
        });
      }
    }

    if (node.type === "link" || node.type === "linkReference") {
      const href =
        node.type === "link" ? (node.url ?? "") : (definitions.get(node.identifier ?? "") ?? "");
      const label = textOf(node).trim().toLowerCase();
      if (!href.trim()) {
        pushOnce(issues, {
          rule: "link-empty",
          severity: "error",
          message: "A link has no target.",
        });
      }
      if (VAGUE_LINK_TEXT.has(label)) {
        pushOnce(issues, {
          rule: "link-text",
          severity: "info",
          message: `The link text “${label}” says nothing about its destination.`,
        });
      }
    }

    if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
      if (node.name === "img") {
        const alt = jsxAttribute(node, "alt");
        if (!alt?.trim()) {
          pushOnce(issues, {
            rule: "image-alt",
            severity: "error",
            message: "An image has no alt text.",
          });
        }
        const src = jsxAttribute(node, "src");
        if (src && /^https?:\/\//i.test(src)) {
          pushOnce(issues, {
            rule: "image-remote",
            severity: "warning",
            message: "A remote image bypasses the WebP/R2 pipeline; upload it instead.",
          });
        }
      }
      if (node.name === "a") {
        const href = jsxAttribute(node, "href");
        if (!href?.trim()) {
          pushOnce(issues, {
            rule: "link-empty",
            severity: "error",
            message: "A link has no target.",
          });
        }
      }
    }
  });

  if (h1Count > 0) {
    pushOnce(issues, {
      rule: "heading-h1",
      severity: "warning",
      message: "The body has an h1; the article layout already renders the title as h1.",
    });
  }

  return issues;
}

/** Internal and external links from an article body, including JSX anchors. */
export function collectContentLinks(bodyMdx: string): {
  internal: ContentLink[];
  external: ContentLink[];
} {
  const internal: ContentLink[] = [];
  const external: ContentLink[] = [];
  const { tree } = parseBody(bodyMdx);
  if (!tree) return { internal, external };

  const definitions = new Map<string, string>();
  walk(tree, (node) => {
    if (node.type === "definition" && node.identifier && node.url) {
      definitions.set(node.identifier, node.url);
    }
  });

  const add = (href: string, text: string) => {
    const trimmed = href.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    if (/^https?:\/\//i.test(trimmed)) {
      external.push({ href: trimmed, text });
      return;
    }
    if (trimmed.startsWith("/")) {
      internal.push({ href: trimmed, text });
    }
  };

  walk(tree, (node) => {
    if (node.type === "link") add(node.url ?? "", textOf(node).trim());
    if (node.type === "linkReference") {
      add(definitions.get(node.identifier ?? "") ?? "", textOf(node).trim());
    }
    if (
      (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") &&
      node.name === "a"
    ) {
      add(jsxAttribute(node, "href") ?? "", textOf(node).trim());
    }
  });

  return { internal, external };
}

/**
 * Broken root-relative links per article. `validPaths` is the set of paths the
 * site can answer: article/document slugs, category pages and static routes.
 * Media paths are served by R2 and are not checked here.
 */
export function findBrokenInternalLinks(
  articles: { slug: string; bodyMdx: string }[],
  validPaths: Iterable<string>,
): BrokenLink[] {
  const valid = new Set(validPaths);
  const broken: BrokenLink[] = [];

  for (const article of articles) {
    const { internal } = collectContentLinks(article.bodyMdx);
    for (const link of internal) {
      let pathname: string;
      try {
        pathname = new URL(link.href, `https://example.invalid/${article.slug}/`).pathname;
      } catch {
        pathname = link.href;
      }
      if (pathname.startsWith("/media/")) continue;
      if (valid.has(pathname) || valid.has(`${pathname}/`)) continue;
      broken.push({
        articleSlug: article.slug,
        href: link.href,
        path: pathname,
        text: link.text,
      });
    }
  }

  return broken;
}
