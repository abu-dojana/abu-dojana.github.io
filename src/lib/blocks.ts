import { z } from 'zod';
import type { Link } from './types';

const cleanText = () =>
  z.preprocess(v => {
    if (v == null) return '';
    if (v instanceof Date) {
      return Number.isNaN(v.getTime()) ? '' : v.toISOString().slice(0, 10);
    }
    const str = String(v);
    if (/^\d{4}-\d{2}-\d{2}T00:00:00(?:\.000)?Z$/.test(str.trim())) {
      return str.trim().slice(0, 10);
    }
    return str;
  }, z.string().trim().default(''));

const rawText = () =>
  z.preprocess(v => (v == null ? '' : String(v)), z.string().default(''));

const cleanUrl = () =>
  cleanText().refine(
    v => !v || /^\/(?!\/)/.test(v) || /^https?:\/\//i.test(v) || /^mailto:/i.test(v),
    'Use an https:// link or a /local/path',
  );

const cleanBool = (fallback: boolean) =>
  z.preprocess(v => (v == null ? fallback : Boolean(v)), z.boolean().default(fallback));

const cleanStringList = () =>
  z.preprocess(
    v => (v == null ? [] : Array.isArray(v) ? v : [v]),
    z.array(cleanText()).default([]),
  ).transform(items => items.filter(Boolean));

const cleanColumns = () =>
  z.preprocess(v => {
    const n = Number(v);
    if (n === 1 || n === 2 || n === 3) return n;
    return 2;
  }, z.union([z.literal(1), z.literal(2), z.literal(3)]).default(2));

let blockIdCounter = 0;
export function createBlockId(prefix = 'blk'): string {
  blockIdCounter += 1;
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now().toString(36)}-${blockIdCounter.toString(36)}${rand}`;
}

const blockIdField = () =>
  z.preprocess(
    v => (typeof v === 'string' && v.trim() ? v.trim() : createBlockId()),
    z.string(),
  );

export const textBlockSchema = z.object({
  id: blockIdField(),
  type: z.literal('text'),
  heading: cleanText(),
  markdown: rawText(),
});

export const galleryItemSchema = z.object({
  src: cleanUrl(),
  caption: cleanText(),
  alt: cleanText(),
});

export const galleryBlockSchema = z.object({
  id: blockIdField(),
  type: z.literal('gallery'),
  heading: cleanText(),
  layout: z.preprocess(
    v => (v === 'carousel' || v === 'single' ? v : 'grid'),
    z.enum(['grid', 'carousel', 'single']).default('grid'),
  ),
  columns: cleanColumns(),
  items: z.preprocess(
    v => (Array.isArray(v) ? v : []),
    z.array(galleryItemSchema).default([]),
  ),
});

export const documentItemSchema = z.object({
  title: cleanText(),
  file: cleanUrl(),
  previewImage: cleanUrl(),
  issuer: cleanText(),
  date: cleanText(),
  description: cleanText(),
  verifyUrl: cleanUrl(),
  showOnCv: cleanBool(false),
});

export const documentsBlockSchema = z.object({
  id: blockIdField(),
  type: z.literal('documents'),
  heading: cleanText(),
  layout: z.preprocess(
    v => (v === 'inline-pdf' || v === 'list' ? v : 'cards'),
    z.enum(['cards', 'inline-pdf', 'list']).default('cards'),
  ),
  items: z.preprocess(
    v => (Array.isArray(v) ? v : []),
    z.array(documentItemSchema).default([]),
  ),
});

export const factItemSchema = z.object({
  label: cleanText(),
  value: cleanText(),
  note: cleanText(),
});

export const factsBlockSchema = z.object({
  id: blockIdField(),
  type: z.literal('facts'),
  heading: cleanText(),
  style: z.preprocess(
    v => (v === 'list' || v === 'stats' ? v : 'grid'),
    z.enum(['grid', 'list', 'stats']).default('grid'),
  ),
  items: z.preprocess(
    v => (Array.isArray(v) ? v : []),
    z.array(factItemSchema).default([]),
  ),
});

export const calloutBlockSchema = z.object({
  id: blockIdField(),
  type: z.literal('callout'),
  tone: z.preprocess(
    v => (v === 'highlight' || v === 'award' || v === 'quote' ? v : 'note'),
    z.enum(['note', 'highlight', 'award', 'quote']).default('note'),
  ),
  title: cleanText(),
  text: rawText(),
});

export const linkCardItemSchema = z.object({
  label: cleanText(),
  url: cleanUrl(),
  description: cleanText(),
  badge: cleanText(),
});

export const linksBlockSchema = z.object({
  id: blockIdField(),
  type: z.literal('links'),
  heading: cleanText(),
  items: z.preprocess(
    v => (Array.isArray(v) ? v : []),
    z.array(linkCardItemSchema).default([]),
  ),
});

export const customCardItemSchema = z.object({
  title: cleanText(),
  subtitle: cleanText(),
  meta: cleanText(),
  description: cleanText(),
  image: cleanUrl(),
  url: cleanUrl(),
  tags: cleanStringList(),
});

export const cardsBlockSchema = z.object({
  id: blockIdField(),
  type: z.literal('cards'),
  heading: cleanText(),
  columns: cleanColumns(),
  items: z.preprocess(
    v => (Array.isArray(v) ? v : []),
    z.array(customCardItemSchema).default([]),
  ),
});

export const embedBlockSchema = z.object({
  id: blockIdField(),
  type: z.literal('embed'),
  heading: cleanText(),
  url: cleanUrl(),
  caption: cleanText(),
  aspect: z.preprocess(
    v => (v === '4:3' || v === '1:1' || v === 'auto' ? v : '16:9'),
    z.enum(['16:9', '4:3', '1:1', 'auto']).default('16:9'),
  ),
});

export const dividerBlockSchema = z.object({
  id: blockIdField(),
  type: z.literal('divider'),
  label: cleanText(),
});

export const contentBlockSchema = z.discriminatedUnion('type', [
  textBlockSchema,
  galleryBlockSchema,
  documentsBlockSchema,
  factsBlockSchema,
  calloutBlockSchema,
  linksBlockSchema,
  cardsBlockSchema,
  embedBlockSchema,
  dividerBlockSchema,
]);

export const blocksField = z.preprocess(
  v => (v == null ? [] : Array.isArray(v) ? v : []),
  z.array(contentBlockSchema).default([]),
);

export type TextBlock = z.infer<typeof textBlockSchema>;
export type GalleryItem = z.infer<typeof galleryItemSchema>;
export type GalleryBlock = z.infer<typeof galleryBlockSchema>;
export type DocumentItem = z.infer<typeof documentItemSchema>;
export type DocumentsBlock = z.infer<typeof documentsBlockSchema>;
export type FactItem = z.infer<typeof factItemSchema>;
export type FactsBlock = z.infer<typeof factsBlockSchema>;
export type CalloutBlock = z.infer<typeof calloutBlockSchema>;
export type LinkCardItem = z.infer<typeof linkCardItemSchema>;
export type LinksBlock = z.infer<typeof linksBlockSchema>;
export type CustomCardItem = z.infer<typeof customCardItemSchema>;
export type CardsBlock = z.infer<typeof cardsBlockSchema>;
export type EmbedBlock = z.infer<typeof embedBlockSchema>;
export type DividerBlock = z.infer<typeof dividerBlockSchema>;
export type ContentBlock = z.infer<typeof contentBlockSchema>;
export type BlockType = ContentBlock['type'];

export const BLOCK_CATALOG: Array<{
  type: BlockType;
  label: string;
  description: string;
  category: 'media' | 'content' | 'structure';
}> = [
  {
    type: 'documents',
    label: 'Certificates & PDFs',
    description: 'Certificate copies (image or PDF), transcripts, papers, or slides with issuer, date & verify link.',
    category: 'media',
  },
  {
    type: 'gallery',
    label: 'Photo Gallery',
    description: 'Captioned photo grid, carousel, or full-width image with click-to-zoom lightbox.',
    category: 'media',
  },
  {
    type: 'text',
    label: 'Rich Text',
    description: 'Paragraphs, subheadings, lists, tables, and formatted Markdown notes.',
    category: 'content',
  },
  {
    type: 'cards',
    label: 'Custom Cards',
    description: 'Flexible cards for coursework, awards, milestones, gear, or any structured list.',
    category: 'structure',
  },
  {
    type: 'facts',
    label: 'Key-Value Facts',
    description: 'Clean metadata grid or stat tiles (CGPA, rank, benchmarks, specs).',
    category: 'structure',
  },
  {
    type: 'callout',
    label: 'Callout / Quote',
    description: 'Highlighted note, achievement banner, or editorial pull quote.',
    category: 'content',
  },
  {
    type: 'links',
    label: 'Link Cards',
    description: 'Styled buttons and resource cards with descriptions and badges.',
    category: 'structure',
  },
  {
    type: 'embed',
    label: 'Video / Embed',
    description: 'YouTube, Vimeo, Loom, Figma, CodePen, Google Slides, or uploaded MP4/audio.',
    category: 'media',
  },
  {
    type: 'divider',
    label: 'Section Divider',
    description: 'Visual separator with an optional eyebrow label.',
    category: 'structure',
  },
];

export function createDefaultBlock(type: BlockType): ContentBlock {
  const id = createBlockId();
  switch (type) {
    case 'text':
      return { id, type: 'text', heading: '', markdown: '' };
    case 'gallery':
      return { id, type: 'gallery', heading: 'Photos', layout: 'grid', columns: 2, items: [] };
    case 'documents':
      return { id, type: 'documents', heading: 'Certificates & Documents', layout: 'cards', items: [] };
    case 'facts':
      return {
        id,
        type: 'facts',
        heading: 'Details',
        style: 'grid',
        items: [{ label: '', value: '', note: '' }],
      };
    case 'callout':
      return { id, type: 'callout', tone: 'highlight', title: '', text: '' };
    case 'links':
      return {
        id,
        type: 'links',
        heading: 'Links',
        items: [{ label: '', url: '', description: '', badge: '' }],
      };
    case 'cards':
      return {
        id,
        type: 'cards',
        heading: '',
        columns: 2,
        items: [{ title: '', subtitle: '', meta: '', description: '', image: '', url: '', tags: [] }],
      };
    case 'embed':
      return { id, type: 'embed', heading: '', url: '', caption: '', aspect: '16:9' };
    case 'divider':
      return { id, type: 'divider', label: '' };
  }
}

export function isImageUrl(url: string): boolean {
  return /\.(jpe?g|png|webp|gif|avif|svg)(?:$|[?#])/i.test(url.trim());
}

export function isPdfAsset(url: string): boolean {
  return /\.pdf(?:$|[?#])/i.test(url.trim());
}

export function filenameToTitle(filePath: string): string {
  const raw = filePath.split('/').pop()?.split(/[?#]/)[0] || 'Document';
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  const stem = decoded.replace(/\.[^.]+$/, '');
  const spaced = stem.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!spaced) return 'Document';
  return spaced.replace(/\b\w/g, ch => ch.toUpperCase());
}

export interface BlockVisualSummary {
  thumbnails: Array<{ src: string; label: string }>;
  documents: Array<{ title: string; file: string; isImage: boolean; isPdf: boolean }>;
  totalImages: number;
  totalDocuments: number;
}

export function extractBlockVisuals(blocks: ContentBlock[]): BlockVisualSummary {
  const thumbnails: Array<{ src: string; label: string }> = [];
  const seenThumbs = new Set<string>();
  const documents: Array<{ title: string; file: string; isImage: boolean; isPdf: boolean }> = [];
  let totalImages = 0;
  let totalDocuments = 0;

  const pushThumb = (src: string, label: string) => {
    const clean = src.trim();
    if (!clean || seenThumbs.has(clean)) return;
    seenThumbs.add(clean);
    thumbnails.push({ src: clean, label });
  };

  for (const block of blocks) {
    if (block.type === 'gallery') {
      for (const item of block.items) {
        if (!item.src) continue;
        totalImages += 1;
        pushThumb(item.src, item.caption || item.alt || block.heading || 'Photo');
      }
    } else if (block.type === 'documents') {
      for (const doc of block.items) {
        const target = doc.file || doc.previewImage;
        if (!target) continue;
        totalDocuments += 1;
        const imgFile = isImageUrl(doc.file);
        const pdfFile = isPdfAsset(doc.file);
        const title = doc.title || filenameToTitle(target);
        documents.push({ title, file: doc.file || doc.previewImage, isImage: imgFile, isPdf: pdfFile });
        if (doc.previewImage) {
          pushThumb(doc.previewImage, title);
        } else if (imgFile) {
          pushThumb(doc.file, title);
        }
      }
    } else if (block.type === 'cards') {
      for (const card of block.items) {
        if (card.image) {
          totalImages += 1;
          pushThumb(card.image, card.title || block.heading || 'Card image');
        }
      }
    }
  }

  return { thumbnails, documents, totalImages, totalDocuments };
}

export function extractFirstBlockImage(blocks: ContentBlock[]): string {
  return extractBlockVisuals(blocks).thumbnails[0]?.src || '';
}

export function extractBlockCvLinks(blocks: ContentBlock[]): Link[] {
  const links: Link[] = [];
  for (const block of blocks) {
    if (block.type !== 'documents') continue;
    for (const item of block.items) {
      if (!item.showOnCv) continue;
      const url = item.verifyUrl || item.file;
      if (!url) continue;
      links.push({
        label: item.title || filenameToTitle(url),
        url,
      });
    }
  }
  return links;
}

export function blocksHaveHeadings(blocks: ContentBlock[]): boolean {
  for (const block of blocks) {
    if ('heading' in block && block.heading.trim()) return true;
    if (block.type === 'text' && /^#{2,4}\s+\S/m.test(block.markdown)) return true;
  }
  return false;
}
