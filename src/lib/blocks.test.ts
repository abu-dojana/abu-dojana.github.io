import { describe, expect, it } from 'vitest';
import {
  blocksField,
  blocksHaveHeadings,
  createDefaultBlock,
  extractBlockCvLinks,
  extractBlockVisuals,
  extractFirstBlockImage,
  filenameToTitle,
  isImageUrl,
  isPdfAsset,
  type BlockType,
} from './blocks';
import { resolveEmbed } from './embeds';
import { parseMarkdownFrontmatter, serializeMarkdownFrontmatter } from './frontmatter';

describe('content blocks schema and helpers', () => {
  it('validates all 9 default block types cleanly', () => {
    const types: BlockType[] = [
      'text',
      'gallery',
      'documents',
      'facts',
      'callout',
      'links',
      'cards',
      'embed',
      'divider',
    ];
    const defaults = types.map(t => createDefaultBlock(t));
    const parsed = blocksField.parse(defaults);
    expect(parsed).toHaveLength(9);
    expect(parsed.map(b => b.type)).toEqual(types);
  });

  it('defaults null or undefined blocks to an empty array', () => {
    expect(blocksField.parse(undefined)).toEqual([]);
    expect(blocksField.parse(null)).toEqual([]);
  });

  it('extracts thumbnails, documents, cover image, and labeled CV links from blocks', () => {
    const blocks = blocksField.parse([
      {
        id: 'b-docs',
        type: 'documents',
        heading: 'Certificates & Transcripts',
        layout: 'cards',
        items: [
          {
            title: 'B.Sc. Provisional Certificate',
            file: '/images/education/bsc-cert.jpg',
            issuer: 'AUST',
            date: new Date('2026-06-01T00:00:00.000Z'),
            showOnCv: true,
          },
          {
            title: 'Official Transcript',
            file: '/files/transcript.pdf',
            showOnCv: false,
          },
        ],
      },
      {
        id: 'b-gal',
        type: 'gallery',
        heading: 'Campus Photos',
        layout: 'grid',
        columns: 2,
        items: [
          { src: '/images/education/convocation.jpg', caption: 'Convocation Day' },
        ],
      },
    ]);

    const visuals = extractBlockVisuals(blocks);
    expect(visuals.totalDocuments).toBe(2);
    expect(visuals.totalImages).toBe(1);
    expect(visuals.thumbnails.map(t => t.src)).toEqual([
      '/images/education/bsc-cert.jpg',
      '/images/education/convocation.jpg',
    ]);
    expect(extractFirstBlockImage(blocks)).toBe('/images/education/bsc-cert.jpg');
    expect(extractBlockCvLinks(blocks)).toEqual([
      { label: 'B.Sc. Provisional Certificate', url: '/images/education/bsc-cert.jpg' },
    ]);
    expect(blocksHaveHeadings(blocks)).toBe(true);
    expect(blocks[0].type === 'documents' ? blocks[0].items[0].date : '').toBe('2026-06-01');
  });

  it('detects image vs PDF urls and derives clean titles from filenames', () => {
    expect(isImageUrl('/images/cert.png')).toBe(true);
    expect(isImageUrl('/files/paper.pdf')).toBe(false);
    expect(isPdfAsset('/files/paper.pdf')).toBe(true);
    expect(filenameToTitle('/files/bsc-provisional_certificate.pdf')).toBe('Bsc Provisional Certificate');
  });
});

describe('embed URL allowlist and security', () => {
  it('converts YouTube, Vimeo, Loom, Figma, and Google Slides into safe embeds', () => {
    expect(resolveEmbed('https://youtu.be/dQw4w9WgXcQ')).toMatchObject({
      kind: 'iframe',
      provider: 'YouTube',
      src: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    });
    expect(resolveEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toMatchObject({
      kind: 'iframe',
      provider: 'YouTube',
      src: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    });
    expect(resolveEmbed('https://vimeo.com/123456789')).toMatchObject({
      kind: 'iframe',
      provider: 'Vimeo',
      src: 'https://player.vimeo.com/video/123456789',
    });
    expect(resolveEmbed('https://www.loom.com/share/abc12345xyz')).toMatchObject({
      kind: 'iframe',
      provider: 'Loom',
      src: 'https://www.loom.com/embed/abc12345xyz',
    });
    expect(resolveEmbed('https://www.figma.com/design/abc123/Portfolio')).toMatchObject({
      kind: 'iframe',
      provider: 'Figma',
    });
    expect(resolveEmbed('https://docs.google.com/presentation/d/abc12345/edit')).toMatchObject({
      kind: 'iframe',
      provider: 'Google Slides',
      src: 'https://docs.google.com/presentation/d/abc12345/embed',
    });
  });

  it('supports local audio/video and safely degrades unknown or malicious URLs', () => {
    expect(resolveEmbed('/files/demo.mp4')).toMatchObject({ kind: 'video', src: '/files/demo.mp4' });
    expect(resolveEmbed('/files/talk.mp3')).toMatchObject({ kind: 'audio', src: '/files/talk.mp3' });
    expect(resolveEmbed('https://example.com/custom-page')).toEqual({
      kind: 'link',
      href: 'https://example.com/custom-page',
      host: 'example.com',
    });
    expect(resolveEmbed('javascript:alert(1)')).toBeNull();
    expect(resolveEmbed('data:text/html,<script>alert(1)</script>')).toBeNull();
  });
});

describe('browser-safe YAML frontmatter codec', () => {
  it('round-trips frontmatter with nested blocks and markdown body cleanly', () => {
    const blocks = blocksField.parse([
      {
        id: 'blk-1',
        type: 'documents',
        heading: 'Certificates',
        layout: 'cards',
        items: [{ title: 'Dean List Award', file: '/files/deans-list.pdf', issuer: 'AUST', showOnCv: true }],
      },
    ]);
    const serialized = serializeMarkdownFrontmatter(
      { degree: 'B.Sc.', institution: 'AUST', emptyField: '', blocks },
      'Intro notes here.',
    );
    expect(serialized).not.toContain('emptyField');
    const parsed = parseMarkdownFrontmatter(serialized);
    expect(parsed.data.degree).toBe('B.Sc.');
    expect(parsed.data.institution).toBe('AUST');
    expect(Array.isArray(parsed.data.blocks)).toBe(true);
    expect(parsed.body.trim()).toBe('Intro notes here.');
  });
});
