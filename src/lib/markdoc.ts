import Markdoc, { type RenderableTreeNode } from '@markdoc/markdoc';

/**
 * Render a Keystatic Markdoc content field to an HTML string — no React runtime.
 *
 * Keystatic's reader exposes a Markdoc field as an async function resolving to
 * the parsed document node. We transform it (resolving tags/variables) and emit
 * static HTML, suitable for `set:html` in an Astro template.
 *
 * When we add custom Markdoc tags/nodes later, pass a config into `transform`.
 */
export async function renderMarkdoc(
  content: () => Promise<unknown>,
): Promise<string> {
  const resolved = (await content()) as { node?: unknown } | unknown;
  const node =
    resolved && typeof resolved === 'object' && 'node' in resolved
      ? (resolved as { node: unknown }).node
      : resolved;

  const tree = Markdoc.transform(node as Parameters<typeof Markdoc.transform>[0]);
  return Markdoc.renderers.html(tree as RenderableTreeNode);
}
