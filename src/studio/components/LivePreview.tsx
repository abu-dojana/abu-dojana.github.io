import { useState } from 'preact/hooks';
import { filenameToTitle, isImageUrl, isPdfAsset, type ContentBlock } from '../../lib/blocks';
import { resolveEmbed } from '../../lib/embeds';
import type { StudioAboutDoc, StudioEntryDoc, StudioMode, StudioSectionDoc } from '../types';
import { renderPreviewMarkdown } from '../utils/preview-renderer';
import { CloseIcon, ExternalIcon } from './Icons';

interface LivePreviewProps {
  mode: StudioMode;
  target:
    | { kind: 'entry'; doc: StudioEntryDoc; sectionTitle: string }
    | { kind: 'section'; doc: StudioSectionDoc }
    | { kind: 'about'; doc: StudioAboutDoc };
  livePath: string;
  iframeKey: number;
  resolvePreviewUrl: (url: string) => string;
  onClose: () => void;
}

export function LivePreview({
  mode,
  target,
  livePath,
  iframeKey,
  resolvePreviewUrl,
  onClose,
}: LivePreviewProps) {
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [source, setSource] = useState<'instant' | 'real'>('instant');

  const title = target.doc.title || 'Untitled';
  const summary = target.doc.summary;
  const blocks = target.doc.blocks;
  const body = target.doc.body;
  const eyebrow =
    target.kind === 'entry'
      ? target.sectionTitle
      : target.kind === 'about'
        ? 'About'
        : 'Section overview';

  const subtitle =
    target.kind === 'entry'
      ? target.doc.kind === 'education'
        ? [target.doc.institution, target.doc.field, target.doc.location, target.doc.grade ? `Grade: ${target.doc.grade}` : '']
            .filter(Boolean)
            .join(' · ')
        : target.doc.kind === 'experience'
          ? [target.doc.organization, target.doc.employmentType, target.doc.location].filter(Boolean).join(' · ')
          : target.doc.kind === 'project'
            ? target.doc.role
            : target.doc.subtitle
      : '';

  const images = target.kind === 'entry' ? target.doc.images : [];
  const files = target.kind === 'entry' ? target.doc.files : [];
  const highlights = target.kind === 'entry' ? target.doc.highlights : [];
  const bodyHtml = renderPreviewMarkdown(body, resolvePreviewUrl);

  return (
    <aside class="st-preview-pane" aria-label="Live preview">
      <div class="st-preview-bar">
        <div class="st-segmented">
          <button
            type="button"
            class={source === 'instant' ? 'is-active' : ''}
            onClick={() => setSource('instant')}
          >
            Instant Preview
          </button>
          {mode === 'local' && (
            <button
              type="button"
              class={source === 'real' ? 'is-active' : ''}
              onClick={() => setSource('real')}
            >
              Real Site
            </button>
          )}
        </div>
        <div class="st-row-gap">
          <div class="st-segmented">
            <button type="button" class={viewport === 'desktop' ? 'is-active' : ''} onClick={() => setViewport('desktop')}>
              Desktop
            </button>
            <button type="button" class={viewport === 'mobile' ? 'is-active' : ''} onClick={() => setViewport('mobile')}>
              Phone
            </button>
          </div>
          {mode === 'local' && livePath && (
            <a class="st-icon-btn" href={livePath} target="_blank" rel="noopener noreferrer" title="Open page in new tab">
              <ExternalIcon size={14} />
            </a>
          )}
          <button type="button" class="st-btn st-btn-sm" onClick={onClose} title="Close preview" aria-label="Close preview">
            <CloseIcon size={13} /> <span class="st-preview-close-label">Editor</span>
          </button>
        </div>
      </div>

      <div class={`st-preview-stage ${viewport === 'mobile' ? 'is-mobile' : ''}`}>
        {source === 'real' && mode === 'local' ? (
          <iframe
            key={`${livePath}-${iframeKey}`}
            class="st-preview-iframe"
            src={livePath}
            title="Live site preview"
          />
        ) : (
          <div class="st-preview-doc">
            <header class="reader-heading">
              <p class="reader-eyebrow">{eyebrow}</p>
              <h1>{title}</h1>
              {subtitle && <p class="reader-subtitle">{subtitle}</p>}
              {summary && <p class="reader-summary">{summary}</p>}
            </header>

            {images.length > 0 && (
              <div class="st-preview-legacy-gallery">
                <img src={resolvePreviewUrl(images[0])} alt={title} />
                {images.length > 1 && <span class="st-preview-count">{images.length} gallery photos</span>}
              </div>
            )}

            {files.length > 0 && (
              <div class="st-preview-files-row">
                {files.map(f => (
                  <span key={f} class="pill">{filenameToTitle(f)}</span>
                ))}
              </div>
            )}

            {highlights.length > 0 && (
              <section class="reader-highlights">
                <h2>Key highlights</h2>
                <ul>
                  {highlights.map((h, i) => <li key={i}>{h}</li>)}
                </ul>
              </section>
            )}

            {bodyHtml && <div class="reader-body prose" dangerouslySetInnerHTML={{ __html: bodyHtml }} />}

            {blocks.length > 0 && (
              <div class="blocks-stack">
                {blocks.map(block => (
                  <PreviewBlock key={block.id} block={block} resolveUrl={resolvePreviewUrl} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

function PreviewBlock({ block, resolveUrl }: { block: ContentBlock; resolveUrl: (u: string) => string }) {
  if (block.type === 'text') {
    const html = renderPreviewMarkdown(block.markdown, resolveUrl);
    return (
      <section class="content-block block-text">
        {block.heading && <h2 class="block-heading">{block.heading}</h2>}
        {html && <div class="prose" dangerouslySetInnerHTML={{ __html: html }} />}
      </section>
    );
  }

  if (block.type === 'gallery') {
    const valid = block.items.filter(i => i.src);
    return (
      <section class="content-block block-gallery">
        {block.heading && <h2 class="block-heading">{block.heading}</h2>}
        <div class={block.layout === 'single' ? 'block-gallery-single' : `block-gallery-grid block-cols-${block.columns}`}>
          {valid.map((item, idx) => (
            <figure key={idx} class={`block-figure ${block.layout === 'grid' ? 'block-figure--tile' : ''}`}>
              <div class="block-image-trigger">
                <img src={resolveUrl(item.src)} alt={item.alt || item.caption || ''} />
              </div>
              {item.caption && <figcaption>{item.caption}</figcaption>}
            </figure>
          ))}
        </div>
      </section>
    );
  }

  if (block.type === 'documents') {
    const valid = block.items.filter(i => i.title || i.file || i.verifyUrl);
    return (
      <section class="content-block block-documents">
        {block.heading && <h2 class="block-heading">{block.heading}</h2>}
        <div class={`block-doc-collection block-doc-collection--${block.layout}`}>
          {valid.map((doc, idx) => {
            const title = doc.title || (doc.file ? filenameToTitle(doc.file) : 'Credential');
            const isImg = Boolean(doc.file && isImageUrl(doc.file));
            const isPdf = Boolean(doc.file && isPdfAsset(doc.file));
            const thumb = doc.previewImage || (isImg ? doc.file : '');
            return (
              <article key={idx} class="block-doc-card">
                {thumb && block.layout !== 'list' && (
                  <div class="block-doc-thumb">
                    <img src={resolveUrl(thumb)} alt={title} />
                    <span class="block-doc-zoom-badge">View ⤢</span>
                  </div>
                )}
                <div class="block-doc-body">
                  <div class="block-doc-head">
                    <span class="block-doc-kind">{isPdf ? 'PDF' : isImg ? 'Certificate / Image' : 'Document'}</span>
                    {doc.date && <span class="block-doc-date">{doc.date}</span>}
                  </div>
                  <h3 class="block-doc-title">{title}</h3>
                  {doc.issuer && <p class="block-doc-issuer">{doc.issuer}</p>}
                  {doc.description && <p class="block-doc-desc">{doc.description}</p>}
                  <div class="block-doc-actions">
                    {doc.file && <span class="block-chip-btn">{isPdf ? 'Open PDF ↗' : 'Open file ↗'}</span>}
                    {doc.verifyUrl && <span class="block-chip-btn secondary">Verify ↗</span>}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    );
  }

  if (block.type === 'facts') {
    const valid = block.items.filter(i => i.label || i.value);
    return (
      <section class="content-block block-facts">
        {block.heading && <h2 class="block-heading">{block.heading}</h2>}
        <dl class={`block-facts-list block-facts--${block.style}`}>
          {valid.map((f, idx) => (
            <div key={idx} class="block-fact-item">
              <dt>{f.label}</dt>
              <dd>
                <strong>{f.value}</strong>
                {f.note && <span class="block-fact-note">{f.note}</span>}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    );
  }

  if (block.type === 'callout') {
    const html = renderPreviewMarkdown(block.text, resolveUrl);
    return (
      <aside class={`content-block block-callout block-callout--${block.tone}`}>
        {block.title && <p class="block-callout-title">{block.title}</p>}
        {html && <div class="block-callout-body prose" dangerouslySetInnerHTML={{ __html: html }} />}
      </aside>
    );
  }

  if (block.type === 'links') {
    const valid = block.items.filter(i => i.label && i.url);
    return (
      <section class="content-block block-links">
        {block.heading && <h2 class="block-heading">{block.heading}</h2>}
        <div class="block-links-grid">
          {valid.map((l, idx) => (
            <div key={idx} class="block-link-card">
              <div class="block-link-top">
                <span class="block-link-label">{l.label}</span>
                <span class="block-link-arrow">↗</span>
              </div>
              {l.description && <p class="block-link-desc">{l.description}</p>}
              {l.badge && <span class="pill block-link-badge">{l.badge}</span>}
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (block.type === 'cards') {
    const valid = block.items.filter(i => i.title || i.description || i.image);
    return (
      <section class="content-block block-cards">
        {block.heading && <h2 class="block-heading">{block.heading}</h2>}
        <div class={`block-cards-grid block-cols-${block.columns}`}>
          {valid.map((c, idx) => (
            <article key={idx} class="block-card">
              {c.image && (
                <div class="block-card-media">
                  <img src={resolveUrl(c.image)} alt={c.title} />
                </div>
              )}
              <div class="block-card-body">
                {c.meta && <span class="block-card-meta">{c.meta}</span>}
                {c.title && <h3 class="block-card-title">{c.title}</h3>}
                {c.subtitle && <p class="block-card-sub">{c.subtitle}</p>}
                {c.description && <p class="block-card-desc">{c.description}</p>}
                {c.tags.length > 0 && (
                  <div class="block-card-tags">
                    {c.tags.map((t, ti) => <span key={ti} class="pill">{t}</span>)}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
    );
  }

  if (block.type === 'embed') {
    const resolved = resolveEmbed(block.url, block.heading || block.caption);
    return (
      <section class="content-block block-embed">
        {block.heading && <h2 class="block-heading">{block.heading}</h2>}
        {resolved?.kind === 'iframe' && (
          <figure class="block-embed-figure">
            <div class={`block-embed-frame block-embed--${block.aspect.replace(':', '-')}`}>
              <iframe src={resolved.src} title={resolved.title} />
            </div>
            <figcaption>{block.caption || resolved.provider}</figcaption>
          </figure>
        )}
        {resolved?.kind === 'video' && (
          <figure class="block-embed-figure">
            <video class="block-embed-video" controls src={resolveUrl(resolved.src)} />
            {block.caption && <figcaption>{block.caption}</figcaption>}
          </figure>
        )}
        {resolved?.kind === 'audio' && (
          <figure class="block-embed-figure block-embed-audio-wrap">
            <audio class="block-embed-audio" controls src={resolveUrl(resolved.src)} />
            {block.caption && <figcaption>{block.caption}</figcaption>}
          </figure>
        )}
        {resolved?.kind === 'link' && (
          <div class="block-link-card">
            <div class="block-link-top">
              <span class="block-link-label">{block.caption || resolved.host}</span>
              <span class="block-link-arrow">↗</span>
            </div>
            <p class="block-link-desc">{resolved.href}</p>
          </div>
        )}
      </section>
    );
  }

  if (block.type === 'divider') {
    return (
      <div class="content-block block-divider" role="separator">
        {block.label && <span>{block.label}</span>}
      </div>
    );
  }

  return null;
}
