import { marked } from 'marked';

const ALLOWED_TAGS = new Set([
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  'P', 'BR', 'HR', 'BLOCKQUOTE', 'PRE', 'CODE',
  'STRONG', 'EM', 'B', 'I', 'U', 'S', 'DEL', 'MARK', 'SMALL', 'SUB', 'SUP',
  'UL', 'OL', 'LI', 'DL', 'DT', 'DD',
  'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD',
  'A', 'IMG', 'FIGURE', 'FIGCAPTION', 'DETAILS', 'SUMMARY', 'SPAN', 'DIV',
]);

function isSafeUrl(raw: string): boolean {
  const v = raw.trim();
  if (!v) return false;
  return (
    /^\/(?!\/)/.test(v) ||
    /^https?:\/\//i.test(v) ||
    /^mailto:/i.test(v) ||
    /^blob:/i.test(v) ||
    /^#/.test(v)
  );
}

/**
 * Browser-safe HTML sanitizer using DOMParser (zero Node dependencies).
 */
export function sanitizeBrowserHtml(rawHtml: string, resolveUrl?: (url: string) => string): string {
  if (!rawHtml.trim()) return '';
  if (typeof DOMParser === 'undefined') return '';
  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');

  const walk = (node: Node) => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as Element;
        if (!ALLOWED_TAGS.has(el.tagName)) {
          el.remove();
          continue;
        }
        for (const attr of Array.from(el.attributes)) {
          const name = attr.name.toLowerCase();
          if (name.startsWith('on') || name === 'style' || name === 'srcdoc') {
            el.removeAttribute(attr.name);
            continue;
          }
          if (el.tagName === 'A' && name === 'href') {
            if (!isSafeUrl(attr.value)) el.removeAttribute('href');
            else {
              el.setAttribute('target', '_blank');
              el.setAttribute('rel', 'noopener noreferrer');
            }
          } else if (el.tagName === 'IMG' && name === 'src') {
            if (!isSafeUrl(attr.value)) {
              el.removeAttribute('src');
            } else if (resolveUrl) {
              el.setAttribute('src', resolveUrl(attr.value));
            }
          } else if (!['href', 'src', 'alt', 'title', 'width', 'height', 'class', 'open'].includes(name)) {
            el.removeAttribute(attr.name);
          }
        }
        walk(el);
      } else if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
      }
    }
  };

  walk(doc.body);
  return doc.body.innerHTML;
}

export function renderPreviewMarkdown(markdown: string, resolveUrl?: (url: string) => string): string {
  if (!markdown.trim()) return '';
  const raw = marked.parse(markdown, { async: false });
  return sanitizeBrowserHtml(typeof raw === 'string' ? raw : '', resolveUrl);
}
