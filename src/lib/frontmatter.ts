import YAML from 'yaml';

export interface ParsedMarkdownDoc {
  data: Record<string, unknown>;
  body: string;
}

const FRONTMATTER_RE = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n([\s\S]*))?$/;
const EMPTY_FRONTMATTER_RE = /^---[ \t]*\r?\n---[ \t]*(?:\r?\n([\s\S]*))?$/;

/**
 * Browser- and Node-compatible YAML frontmatter parser.
 */
export function parseMarkdownFrontmatter(source: string): ParsedMarkdownDoc {
  const normalized = source.replace(/^\uFEFF/, '');
  const emptyMatch = normalized.match(EMPTY_FRONTMATTER_RE);
  if (emptyMatch) {
    return { data: {}, body: emptyMatch[1] ?? '' };
  }

  const match = normalized.match(FRONTMATTER_RE);
  if (!match) {
    return { data: {}, body: normalized };
  }

  const rawYaml = match[1];
  const body = match[2] ?? '';
  const parsed = YAML.parse(rawYaml);
  const data =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  return { data, body };
}

/**
 * Strip empty/undefined fields recursively where appropriate so serialized YAML stays crisp.
 */
function pruneEmpty(value: unknown, keepEmptyArrays = false): unknown {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string') return value === '' ? undefined : value;
  if (Array.isArray(value)) {
    const cleaned = value
      .map(item => pruneEmpty(item, false))
      .filter(item => item !== undefined);
    if (cleaned.length === 0 && !keepEmptyArrays) return undefined;
    return cleaned;
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v === undefined || v === null) continue;
      if (typeof v === 'string' && v === '') continue;
      if (Array.isArray(v)) {
        const cleanedArr = v
          .map(item => (typeof item === 'object' && item !== null ? pruneEmpty(item, false) : item))
          .filter(item => item !== undefined && item !== '');
        if (cleanedArr.length === 0) continue;
        out[k] = cleanedArr;
        continue;
      }
      if (typeof v === 'object') {
        const nested = pruneEmpty(v, false);
        if (nested !== undefined && Object.keys(nested as Record<string, unknown>).length > 0) {
          out[k] = nested;
        }
        continue;
      }
      out[k] = v;
    }
    return Object.keys(out).length > 0 ? out : undefined;
  }
  return value;
}

/**
 * Serialize frontmatter object + markdown body into canonical YAML-frontmatter Markdown.
 */
export function serializeMarkdownFrontmatter(
  data: Record<string, unknown>,
  body: string,
): string {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'string' && value === '') continue;
    if (Array.isArray(value)) {
      const cleanedArr = value
        .map(item => (typeof item === 'object' && item !== null ? pruneEmpty(item, false) : item))
        .filter(item => item !== undefined && item !== '');
      if (cleanedArr.length === 0) continue;
      cleaned[key] = cleanedArr;
      continue;
    }
    if (typeof value === 'object') {
      const nested = pruneEmpty(value, false);
      if (nested !== undefined) cleaned[key] = nested;
      continue;
    }
    cleaned[key] = value;
  }

  const yamlText =
    Object.keys(cleaned).length > 0
      ? YAML.stringify(cleaned, { lineWidth: 100 }).trimEnd()
      : '';
  const trimmedBody = body.replace(/\r\n/g, '\n');
  const frontmatter = yamlText ? `---\n${yamlText}\n---\n` : `---\n---\n`;
  if (!trimmedBody) return frontmatter;
  return `${frontmatter}${trimmedBody.endsWith('\n') ? trimmedBody : `${trimmedBody}\n`}`;
}
