import katex from 'katex';
import { Marked } from 'marked';

const marked = new Marked({
  breaks: false,
  gfm: true,
});

export const KATEX_MACROS: Record<string, string> = {
  '\\hl': '\\htmlData{hl=#1}{\\htmlClass{math-hl math-hl-#2}{#3}}',
};

export const KATEX_TRUST = (ctx: { command: string }): boolean =>
  ctx.command === '\\htmlClass' || ctx.command === '\\htmlData';

export const KATEX_STRICT = (errorCode: string): 'ignore' | 'warn' =>
  errorCode === 'htmlExtension' ? 'ignore' : 'warn';

export function renderInlineMath(tex: string, displayMode = false): string {
  try {
    return katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
      trust: KATEX_TRUST,
      macros: KATEX_MACROS,
    });
  } catch {
    return tex;
  }
}

function escapeHtmlText(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function unescapeTexEntities(s: string): string {
  return s
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');
}

const CODE_BLOCK_RE = /```[\s\S]*?```|<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>/gi;
const DISPLAY_MATH_RE = /\$\$([\s\S]+?)\$\$/g;
const INLINE_MATH_RE = /(^|[^\\$])\$([^\s$][^$\n]*?[^\s$]|[^\s$0-9])\$/g;

export interface ExtractedMath {
  tex: string;
  displayMode: boolean;
}

/**
 * Extracts inline $...$ TeX expressions from plain text using the exact same
 * matching and currency-skip rules as `renderTextWithMath`.
 */
export function extractInlineMathExpressions(text: string): string[] {
  const escaped = escapeHtmlText(text);
  const out: string[] = [];
  escaped.replace(INLINE_MATH_RE, (m, _lead: string, expr: string) => {
    const trimmed = expr.trim();
    if (/^\d[\d,.\s]*$/.test(trimmed)) return m;
    out.push(unescapeTexEntities(trimmed));
    return m;
  });
  return out;
}

/**
 * Extracts display $$...$$ and inline $...$ TeX expressions from lesson
 * Markdown while skipping fenced code, <pre>, and <code> blocks.
 */
export function extractLessonMathExpressions(md: string): ExtractedMath[] {
  const out: ExtractedMath[] = [];
  let prepared = md.replace(CODE_BLOCK_RE, ' ');
  prepared = prepared.replace(DISPLAY_MATH_RE, (_m, expr: string) => {
    out.push({ tex: expr.trim(), displayMode: true });
    return ' ';
  });
  prepared.replace(INLINE_MATH_RE, (m, _lead: string, expr: string) => {
    const trimmed = expr.trim();
    if (/^\d[\d,.\s]*$/.test(trimmed)) return m;
    out.push({ tex: trimmed, displayMode: false });
    return m;
  });
  return out;
}

/**
 * HTML-escapes plain text and renders inline $...$ math expressions with KaTeX
 * (skipping plain currency amounts like $1,000).
 */
export function renderTextWithMath(text: string): string {
  const escaped = escapeHtmlText(text);
  return escaped.replace(INLINE_MATH_RE, (m, lead: string, expr: string) => {
    if (/^\d[\d,.\s]*$/.test(expr.trim())) return m;
    return `${lead}${renderInlineMath(unescapeTexEntities(expr.trim()), false)}`;
  });
}

/**
 * Renders Markdown (with embedded semantic HTML blocks for viz slots,
 * aha-boxes, quizzes, and code-twin drawers) while converting $$...$$ and
 * $...$ math delimiters via KaTeX without touching <code> or <pre> blocks.
 */
export function renderLessonMarkdown(md: string): string {
  const protectedBlocks: string[] = [];
  const token = (i: number) => `@@VP_BLOCK_${i}@@`;

  // Protect fenced code blocks and inline code from math substitution
  let prepared = md.replace(CODE_BLOCK_RE, (m) => {
    const id = protectedBlocks.length;
    protectedBlocks.push(m);
    return token(id);
  });

  // Render display math $$...$$
  prepared = prepared.replace(DISPLAY_MATH_RE, (_m, expr: string) => {
    const id = protectedBlocks.length;
    protectedBlocks.push(`<div class="math-display">${renderInlineMath(expr.trim(), true)}</div>`);
    return token(id);
  });

  // Render inline math $...$ (avoid matching currency like $1,000 or $5)
  prepared = prepared.replace(INLINE_MATH_RE, (_m, lead: string, expr: string) => {
    // Skip plain dollar numbers such as "$1,000"
    if (/^\d[\d,.\s]*$/.test(expr.trim())) return _m;
    const id = protectedBlocks.length;
    protectedBlocks.push(renderInlineMath(expr.trim(), false));
    return `${lead}${token(id)}`;
  });

  let html = marked.parse(prepared, { async: false });
  if (typeof html !== 'string') html = '';

  // Unescape literal \$ outside protected code/math blocks
  html = html.replace(/\\\$/g, '$');

  // Restore protected code & KaTeX blocks (repeat in case nested)
  for (let pass = 0; pass < 2; pass++) {
    html = html.replace(/@@VP_BLOCK_(\d+)@@/g, (_m, idxStr: string) => {
      return protectedBlocks[Number(idxStr)] ?? '';
    });
  }

  return html;
}
