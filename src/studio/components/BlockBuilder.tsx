import { useRef, useState } from 'preact/hooks';
import {
  BLOCK_CATALOG,
  createBlockId,
  createDefaultBlock,
  filenameToTitle,
  isImageUrl,
  type BlockType,
  type CalloutBlock,
  type CardsBlock,
  type ContentBlock,
  type DividerBlock,
  type DocumentsBlock,
  type EmbedBlock,
  type FactsBlock,
  type GalleryBlock,
  type LinksBlock,
  type TextBlock,
} from '../../lib/blocks';
import { resolveEmbed } from '../../lib/embeds';
import type { StudioMediaAsset } from '../types';
import {
  AwardIcon,
  CopyIcon,
  DownIcon,
  FileIcon,
  GridIcon,
  GripIcon,
  ImageIcon,
  LinkIcon,
  ListIcon,
  PlusIcon,
  SparkleIcon,
  TextIcon,
  TrashIcon,
  UpIcon,
  UploadIcon,
  VideoIcon,
} from './Icons';
import type { MediaPickerFilter } from './MediaDrawer';

interface BlockBuilderProps {
  blocks: ContentBlock[];
  defaultFolder: string;
  resolvePreviewUrl: (url: string) => string;
  onChange: (next: ContentBlock[]) => void;
  onUploadFiles: (files: FileList | File[], opts: { target?: 'images' | 'files'; folder?: string }) => Promise<StudioMediaAsset[]>;
  onOpenMediaPicker: (filter: MediaPickerFilter, onSelect: (assets: StudioMediaAsset[]) => void) => void;
}

function blockIcon(type: BlockType) {
  switch (type) {
    case 'documents': return <AwardIcon size={15} />;
    case 'gallery': return <ImageIcon size={15} />;
    case 'text': return <TextIcon size={15} />;
    case 'cards': return <GridIcon size={15} />;
    case 'facts': return <ListIcon size={15} />;
    case 'callout': return <SparkleIcon size={15} />;
    case 'links': return <LinkIcon size={15} />;
    case 'embed': return <VideoIcon size={15} />;
    case 'divider': return <FileIcon size={15} />;
  }
}

function blockLabel(type: BlockType): string {
  return BLOCK_CATALOG.find(item => item.type === type)?.label || type;
}

export function BlockBuilder({
  blocks,
  defaultFolder,
  resolvePreviewUrl,
  onChange,
  onUploadFiles,
  onOpenMediaPicker,
}: BlockBuilderProps) {
  const [showPalette, setShowPalette] = useState(blocks.length === 0);
  const [insertAt, setInsertAt] = useState<number | null>(null);
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [canvasDropActive, setCanvasDropActive] = useState(false);
  const [busyBlockId, setBusyBlockId] = useState<string | null>(null);
  const quickDropInputRef = useRef<HTMLInputElement>(null);

  const updateBlock = (index: number, nextBlock: ContentBlock) => {
    const next = [...blocks];
    next[index] = nextBlock;
    onChange(next);
  };

  const addBlock = (type: BlockType) => {
    const fresh = createDefaultBlock(type);
    const next = [...blocks];
    if (insertAt !== null && insertAt >= 0 && insertAt <= next.length) {
      next.splice(insertAt, 0, fresh);
    } else {
      next.push(fresh);
    }
    onChange(next);
    setInsertAt(null);
    setShowPalette(false);
  };

  const moveBlock = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    const next = [...blocks];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChange(next);
  };

  const duplicateBlock = (index: number) => {
    const cloned = JSON.parse(JSON.stringify(blocks[index])) as ContentBlock;
    cloned.id = createBlockId();
    const next = [...blocks];
    next.splice(index + 1, 0, cloned);
    onChange(next);
  };

  const removeBlock = (index: number) => {
    const next = blocks.filter((_, idx) => idx !== index);
    onChange(next);
  };

  const handleCanvasFilesDrop = async (files: FileList | File[]) => {
    if (!files.length) return;
    setBusyBlockId('canvas');
    try {
      const fileArray = Array.from(files);
      const imageFiles = fileArray.filter(f => /\.(jpe?g|png|webp|gif|avif|svg)$/i.test(f.name) || f.type.startsWith('image/'));
      const docFiles = fileArray.filter(f => !imageFiles.includes(f));
      const newBlocks: ContentBlock[] = [];

      if (docFiles.length > 0) {
        const uploadedDocs = await onUploadFiles(docFiles, { target: 'files', folder: defaultFolder });
        if (uploadedDocs.length > 0) {
          newBlocks.push({
            id: createBlockId(),
            type: 'documents',
            heading: 'Certificates & Documents',
            layout: 'cards',
            items: uploadedDocs.map(asset => ({
              title: filenameToTitle(asset.name),
              file: asset.url,
              previewImage: '',
              issuer: '',
              date: '',
              description: '',
              verifyUrl: '',
              showOnCv: false,
            })),
          });
        }
      }

      if (imageFiles.length > 0) {
        const uploadedImgs = await onUploadFiles(imageFiles, { target: 'images', folder: defaultFolder });
        if (uploadedImgs.length > 0) {
          newBlocks.push({
            id: createBlockId(),
            type: 'gallery',
            heading: 'Photos',
            layout: 'grid',
            columns: uploadedImgs.length === 1 ? 1 : 2,
            items: uploadedImgs.map(asset => ({
              src: asset.url,
              caption: '',
              alt: filenameToTitle(asset.name),
            })),
          });
        }
      }

      if (newBlocks.length > 0) {
        onChange([...blocks, ...newBlocks]);
      }
    } finally {
      setBusyBlockId(null);
    }
  };

  const handleGalleryUpload = async (blockIdx: number, block: GalleryBlock, files: FileList | File[]) => {
    if (!files.length) return;
    setBusyBlockId(block.id);
    try {
      const assets = await onUploadFiles(files, { target: 'images', folder: defaultFolder });
      if (assets.length > 0) {
        updateBlock(blockIdx, {
          ...block,
          items: [
            ...block.items,
            ...assets.map(a => ({ src: a.url, caption: '', alt: filenameToTitle(a.name) })),
          ],
        });
      }
    } finally {
      setBusyBlockId(null);
    }
  };

  const handleDocumentsUpload = async (blockIdx: number, block: DocumentsBlock, files: FileList | File[]) => {
    if (!files.length) return;
    setBusyBlockId(block.id);
    try {
      const fileArr = Array.from(files);
      const uploaded: StudioMediaAsset[] = [];
      for (const file of fileArr) {
        const isImg = /\.(jpe?g|png|webp|gif|avif|svg)$/i.test(file.name) || file.type.startsWith('image/');
        const res = await onUploadFiles([file], {
          target: isImg ? 'images' : 'files',
          folder: defaultFolder,
        });
        uploaded.push(...res);
      }
      if (uploaded.length > 0) {
        updateBlock(blockIdx, {
          ...block,
          items: [
            ...block.items,
            ...uploaded.map(asset => ({
              title: filenameToTitle(asset.name),
              file: asset.url,
              previewImage: '',
              issuer: '',
              date: '',
              description: '',
              verifyUrl: '',
              showOnCv: false,
            })),
          ],
        });
      }
    } finally {
      setBusyBlockId(null);
    }
  };

  return (
    <section
      class={`st-blocks-wrap ${canvasDropActive ? 'is-canvas-drop' : ''}`}
      onDragOver={e => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          setCanvasDropActive(true);
        }
      }}
      onDragLeave={e => {
        if (e.currentTarget === e.target) setCanvasDropActive(false);
      }}
      onDrop={e => {
        if (e.dataTransfer?.files?.length) {
          e.preventDefault();
          setCanvasDropActive(false);
          void handleCanvasFilesDrop(e.dataTransfer.files);
        }
      }}
    >
      <div class="st-blocks-header">
        <div>
          <h3>Freeform Content Blocks</h3>
          <p class="st-muted">
            Add certificates, photo galleries, PDFs, notes, custom cards, facts, links, or videos in any order.
          </p>
        </div>
        <div class="st-row-gap">
          <input
            ref={quickDropInputRef}
            type="file"
            multiple
            hidden
            onChange={e => {
              const files = (e.currentTarget as HTMLInputElement).files;
              if (files?.length) void handleCanvasFilesDrop(files);
              (e.currentTarget as HTMLInputElement).value = '';
            }}
          />
          <button
            type="button"
            class="st-btn st-btn-sm"
            disabled={busyBlockId === 'canvas'}
            onClick={() => quickDropInputRef.current?.click()}
            title="Upload photos or PDFs straight into a new block"
          >
            <UploadIcon size={14} /> {busyBlockId === 'canvas' ? 'Uploading...' : 'Quick upload media'}
          </button>
          <button
            type="button"
            class="st-btn st-btn-sm st-btn-primary"
            onClick={() => { setInsertAt(null); setShowPalette(v => !v); }}
          >
            <PlusIcon size={14} /> Add block
          </button>
        </div>
      </div>

      {blocks.length === 0 && (
        <div class="st-blocks-empty">
          <p><strong>Your blank canvas is ready.</strong></p>
          <p class="st-muted">
            Drop certificate copies, photos, or PDFs anywhere here — or pick a block below to build exactly what you want.
          </p>
        </div>
      )}

      <div class="st-block-list">
        {blocks.map((block, index) => {
          const isCollapsed = Boolean(collapsedIds[block.id]);
          const summaryHeading = 'heading' in block && block.heading ? block.heading : block.type === 'callout' ? block.title : block.type === 'divider' ? block.label : '';
          return (
            <div
              key={block.id}
              class={`st-block-card ${dragIndex === index ? 'is-dragging' : ''}`}
              onDragOver={e => {
                if (dragIndex !== null && dragIndex !== index) e.preventDefault();
              }}
              onDrop={e => {
                if (dragIndex !== null && dragIndex !== index) {
                  e.preventDefault();
                  const next = [...blocks];
                  const [moved] = next.splice(dragIndex, 1);
                  next.splice(index, 0, moved);
                  onChange(next);
                  setDragIndex(null);
                }
              }}
            >
              <div class="st-block-bar">
                <div
                  class="st-block-handle"
                  draggable
                  onDragStart={() => setDragIndex(index)}
                  onDragEnd={() => setDragIndex(null)}
                  title="Drag to reorder"
                >
                  <GripIcon size={15} />
                </div>
                <button
                  type="button"
                  class="st-block-title-btn"
                  onClick={() => setCollapsedIds(prev => ({ ...prev, [block.id]: !prev[block.id] }))}
                >
                  <span class="st-block-type-pill">
                    {blockIcon(block.type)} {blockLabel(block.type)}
                  </span>
                  {summaryHeading && <span class="st-block-preview-label">{summaryHeading}</span>}
                </button>
                <div class="st-block-controls">
                  <button
                    type="button"
                    class="st-icon-btn"
                    disabled={index === 0}
                    onClick={() => moveBlock(index, -1)}
                    title="Move up"
                    aria-label="Move block up"
                  >
                    <UpIcon size={14} />
                  </button>
                  <button
                    type="button"
                    class="st-icon-btn"
                    disabled={index === blocks.length - 1}
                    onClick={() => moveBlock(index, 1)}
                    title="Move down"
                    aria-label="Move block down"
                  >
                    <DownIcon size={14} />
                  </button>
                  <button
                    type="button"
                    class="st-icon-btn"
                    onClick={() => duplicateBlock(index)}
                    title="Duplicate block"
                    aria-label="Duplicate block"
                  >
                    <CopyIcon size={14} />
                  </button>
                  <button
                    type="button"
                    class="st-icon-btn st-danger-hover"
                    onClick={() => removeBlock(index)}
                    title="Delete block"
                    aria-label="Delete block"
                  >
                    <TrashIcon size={14} />
                  </button>
                </div>
              </div>

              {!isCollapsed && (
                <div class="st-block-body">
                  {block.type === 'text' && (
                    <TextBlockEditor
                      block={block}
                      onChange={next => updateBlock(index, next)}
                      onOpenMediaPicker={onOpenMediaPicker}
                    />
                  )}
                  {block.type === 'gallery' && (
                    <GalleryBlockEditor
                      block={block}
                      busy={busyBlockId === block.id}
                      defaultFolder={defaultFolder}
                      resolvePreviewUrl={resolvePreviewUrl}
                      onChange={next => updateBlock(index, next)}
                      onUploadFiles={files => handleGalleryUpload(index, block, files)}
                      onOpenMediaPicker={onOpenMediaPicker}
                    />
                  )}
                  {block.type === 'documents' && (
                    <DocumentsBlockEditor
                      block={block}
                      busy={busyBlockId === block.id}
                      defaultFolder={defaultFolder}
                      resolvePreviewUrl={resolvePreviewUrl}
                      onChange={next => updateBlock(index, next)}
                      onUploadFiles={files => handleDocumentsUpload(index, block, files)}
                      onUploadSingle={(file, target) => onUploadFiles([file], { target, folder: defaultFolder })}
                      onOpenMediaPicker={onOpenMediaPicker}
                    />
                  )}
                  {block.type === 'facts' && (
                    <FactsBlockEditor block={block} onChange={next => updateBlock(index, next)} />
                  )}
                  {block.type === 'callout' && (
                    <CalloutBlockEditor block={block} onChange={next => updateBlock(index, next)} />
                  )}
                  {block.type === 'links' && (
                    <LinksBlockEditor block={block} onChange={next => updateBlock(index, next)} />
                  )}
                  {block.type === 'cards' && (
                    <CardsBlockEditor
                      block={block}
                      defaultFolder={defaultFolder}
                      resolvePreviewUrl={resolvePreviewUrl}
                      onChange={next => updateBlock(index, next)}
                      onUploadImage={file => onUploadFiles([file], { target: 'images', folder: defaultFolder })}
                      onOpenMediaPicker={onOpenMediaPicker}
                    />
                  )}
                  {block.type === 'embed' && (
                    <EmbedBlockEditor
                      block={block}
                      defaultFolder={defaultFolder}
                      onChange={next => updateBlock(index, next)}
                      onUploadMedia={file => onUploadFiles([file], { target: 'files', folder: defaultFolder })}
                    />
                  )}
                  {block.type === 'divider' && (
                    <DividerBlockEditor block={block} onChange={next => updateBlock(index, next)} />
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {showPalette && (
        <div class="st-palette">
          <div class="st-palette-head">
            <strong>Choose a block to add</strong>
            {blocks.length > 0 && (
              <button type="button" class="st-btn st-btn-sm" onClick={() => setShowPalette(false)}>Close</button>
            )}
          </div>
          <div class="st-palette-grid">
            {BLOCK_CATALOG.map(entry => (
              <button
                key={entry.type}
                type="button"
                class="st-palette-item"
                onClick={() => addBlock(entry.type)}
              >
                <span class="st-palette-icon">{blockIcon(entry.type)}</span>
                <span class="st-palette-copy">
                  <strong>{entry.label}</strong>
                  <span>{entry.description}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {!showPalette && blocks.length > 0 && (
        <button
          type="button"
          class="st-add-block-bar"
          onClick={() => { setInsertAt(null); setShowPalette(true); }}
        >
          <PlusIcon size={15} /> Add another block (certificates, photos, text, cards, facts, video...)
        </button>
      )}
    </section>
  );
}

function TextBlockEditor({
  block,
  onChange,
  onOpenMediaPicker,
}: {
  block: TextBlock;
  onChange: (next: TextBlock) => void;
  onOpenMediaPicker: BlockBuilderProps['onOpenMediaPicker'];
}) {
  const taRef = useRef<HTMLTextAreaElement>(null);

  const wrapSelection = (before: string, after = '') => {
    const el = taRef.current;
    if (!el) {
      onChange({ ...block, markdown: `${block.markdown}${before}${after}` });
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = block.markdown.slice(start, end) || 'text';
    const next = block.markdown.slice(0, start) + before + selected + after + block.markdown.slice(end);
    onChange({ ...block, markdown: next });
  };

  return (
    <div class="st-stack">
      <label class="st-field">
        <span>Section heading (optional)</span>
        <input
          type="text"
          value={block.heading}
          placeholder="e.g. Overview, Coursework Reflections, Architecture"
          onInput={e => onChange({ ...block, heading: (e.currentTarget as HTMLInputElement).value })}
        />
      </label>
      <div class="st-md-toolbar">
        <button type="button" onClick={() => wrapSelection('**', '**')} title="Bold"><strong>B</strong></button>
        <button type="button" onClick={() => wrapSelection('*', '*')} title="Italic"><em>I</em></button>
        <button type="button" onClick={() => wrapSelection('\n### ', '')} title="Subheading">H3</button>
        <button type="button" onClick={() => wrapSelection('\n- ', '')} title="Bullet list">• List</button>
        <button type="button" onClick={() => wrapSelection('[', '](https://)')} title="Link">Link</button>
        <button type="button" onClick={() => wrapSelection('`', '`')} title="Code">Code</button>
        <button
          type="button"
          onClick={() =>
            onOpenMediaPicker({ accept: 'image', multiple: false, title: 'Insert inline image' }, assets => {
              if (assets[0]) {
                onChange({
                  ...block,
                  markdown: `${block.markdown}${block.markdown.endsWith('\n') || !block.markdown ? '' : '\n\n'}![${filenameToTitle(assets[0].name)}](${assets[0].url})\n`,
                });
              }
            })
          }
        >
          + Image
        </button>
      </div>
      <textarea
        ref={taRef}
        class="st-textarea"
        rows={6}
        value={block.markdown}
        placeholder="Write paragraphs, lists, links, or notes in Markdown..."
        onInput={e => onChange({ ...block, markdown: (e.currentTarget as HTMLTextAreaElement).value })}
      />
    </div>
  );
}

function GalleryBlockEditor({
  block,
  busy,
  defaultFolder,
  resolvePreviewUrl,
  onChange,
  onUploadFiles,
  onOpenMediaPicker,
}: {
  block: GalleryBlock;
  busy: boolean;
  defaultFolder: string;
  resolvePreviewUrl: (url: string) => string;
  onChange: (next: GalleryBlock) => void;
  onUploadFiles: (files: FileList | File[]) => Promise<void>;
  onOpenMediaPicker: BlockBuilderProps['onOpenMediaPicker'];
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  const moveItem = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= block.items.length) return;
    const items = [...block.items];
    const [item] = items.splice(idx, 1);
    items.splice(target, 0, item);
    onChange({ ...block, items });
  };

  return (
    <div
      class="st-stack"
      onDragOver={e => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onDrop={e => {
        if (e.dataTransfer?.files?.length) {
          e.preventDefault();
          e.stopPropagation();
          void onUploadFiles(e.dataTransfer.files);
        }
      }}
    >
      <div class="st-grid-3">
        <label class="st-field">
          <span>Gallery heading</span>
          <input
            type="text"
            value={block.heading}
            placeholder="e.g. Campus & Graduation Photos"
            onInput={e => onChange({ ...block, heading: (e.currentTarget as HTMLInputElement).value })}
          />
        </label>
        <label class="st-field">
          <span>Layout</span>
          <select
            value={block.layout}
            onChange={e => onChange({ ...block, layout: (e.currentTarget as HTMLSelectElement).value as GalleryBlock['layout'] })}
          >
            <option value="grid">Photo Grid</option>
            <option value="carousel">Carousel</option>
            <option value="single">Full-width Stack</option>
          </select>
        </label>
        {block.layout === 'grid' && (
          <label class="st-field">
            <span>Columns</span>
            <select
              value={String(block.columns)}
              onChange={e => onChange({ ...block, columns: Number((e.currentTarget as HTMLSelectElement).value) as 1 | 2 | 3 })}
            >
              <option value="1">1 column</option>
              <option value="2">2 columns</option>
              <option value="3">3 columns</option>
            </select>
          </label>
        )}
      </div>

      <div class="st-upload-strip">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={e => {
            const files = (e.currentTarget as HTMLInputElement).files;
            if (files?.length) void onUploadFiles(files);
            (e.currentTarget as HTMLInputElement).value = '';
          }}
        />
        <button type="button" class="st-btn st-btn-sm st-btn-primary" disabled={busy} onClick={() => inputRef.current?.click()}>
          <UploadIcon size={14} /> {busy ? 'Uploading...' : 'Upload photos (or drag here)'}
        </button>
        <button
          type="button"
          class="st-btn st-btn-sm"
          onClick={() =>
            onOpenMediaPicker(
              { accept: 'image', multiple: true, defaultFolder, targetBucket: 'images', title: 'Select photos' },
              assets => {
                onChange({
                  ...block,
                  items: [
                    ...block.items,
                    ...assets.map(a => ({ src: a.url, caption: '', alt: filenameToTitle(a.name) })),
                  ],
                });
              },
            )
          }
        >
          <ImageIcon size={14} /> Choose from Library
        </button>
      </div>

      {block.items.length > 0 && (
        <div class="st-gallery-editor-grid">
          {block.items.map((item, idx) => (
            <div key={`${item.src}-${idx}`} class="st-gallery-editor-tile">
              <div class="st-gallery-editor-thumb">
                <img src={resolvePreviewUrl(item.src)} alt={item.alt || item.caption || ''} />
                <div class="st-tile-overlay-btns">
                  <button type="button" disabled={idx === 0} onClick={() => moveItem(idx, -1)} title="Move left">←</button>
                  <button type="button" disabled={idx === block.items.length - 1} onClick={() => moveItem(idx, 1)} title="Move right">→</button>
                  <button
                    type="button"
                    class="st-danger-btn"
                    onClick={() => onChange({ ...block, items: block.items.filter((_, i) => i !== idx) })}
                    title="Remove"
                  >
                    ×
                  </button>
                </div>
              </div>
              <input
                type="text"
                value={item.caption}
                placeholder="Caption (shown under photo & lightbox)"
                onInput={e => {
                  const items = [...block.items];
                  items[idx] = { ...item, caption: (e.currentTarget as HTMLInputElement).value };
                  onChange({ ...block, items });
                }}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DocumentsBlockEditor({
  block,
  busy,
  defaultFolder,
  resolvePreviewUrl,
  onChange,
  onUploadFiles,
  onUploadSingle,
  onOpenMediaPicker,
}: {
  block: DocumentsBlock;
  busy: boolean;
  defaultFolder: string;
  resolvePreviewUrl: (url: string) => string;
  onChange: (next: DocumentsBlock) => void;
  onUploadFiles: (files: FileList | File[]) => Promise<void>;
  onUploadSingle: (file: File, target: 'images' | 'files') => Promise<StudioMediaAsset[]>;
  onOpenMediaPicker: BlockBuilderProps['onOpenMediaPicker'];
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  const updateItem = (idx: number, patch: Partial<DocumentsBlock['items'][number]>) => {
    const items = [...block.items];
    items[idx] = { ...items[idx], ...patch };
    onChange({ ...block, items });
  };

  return (
    <div
      class="st-stack"
      onDragOver={e => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onDrop={e => {
        if (e.dataTransfer?.files?.length) {
          e.preventDefault();
          e.stopPropagation();
          void onUploadFiles(e.dataTransfer.files);
        }
      }}
    >
      <div class="st-grid-2">
        <label class="st-field">
          <span>Block heading</span>
          <input
            type="text"
            value={block.heading}
            placeholder="e.g. Certificates & Transcripts, Awards, Papers"
            onInput={e => onChange({ ...block, heading: (e.currentTarget as HTMLInputElement).value })}
          />
        </label>
        <label class="st-field">
          <span>Display style</span>
          <select
            value={block.layout}
            onChange={e => onChange({ ...block, layout: (e.currentTarget as HTMLSelectElement).value as DocumentsBlock['layout'] })}
          >
            <option value="cards">Credential Cards (Best for certificates)</option>
            <option value="inline-pdf">Expanded Inline Preview</option>
            <option value="list">Compact List</option>
          </select>
        </label>
      </div>

      <div class="st-upload-strip">
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp,.avif,.doc,.docx,.ppt,.pptx,.zip"
          multiple
          hidden
          onChange={e => {
            const files = (e.currentTarget as HTMLInputElement).files;
            if (files?.length) void onUploadFiles(files);
            (e.currentTarget as HTMLInputElement).value = '';
          }}
        />
        <button type="button" class="st-btn st-btn-sm st-btn-primary" disabled={busy} onClick={() => inputRef.current?.click()}>
          <UploadIcon size={14} /> {busy ? 'Uploading...' : 'Upload certificate photo or PDF'}
        </button>
        <button
          type="button"
          class="st-btn st-btn-sm"
          onClick={() =>
            onOpenMediaPicker(
              { accept: 'all', multiple: true, defaultFolder, title: 'Select certificate images or PDFs' },
              assets => {
                onChange({
                  ...block,
                  items: [
                    ...block.items,
                    ...assets.map(a => ({
                      title: filenameToTitle(a.name),
                      file: a.url,
                      previewImage: '',
                      issuer: '',
                      date: '',
                      description: '',
                      verifyUrl: '',
                      showOnCv: false,
                    })),
                  ],
                });
              },
            )
          }
        >
          Choose from Library
        </button>
        <button
          type="button"
          class="st-btn st-btn-sm"
          onClick={() =>
            onChange({
              ...block,
              items: [
                ...block.items,
                { title: '', file: '', previewImage: '', issuer: '', date: '', description: '', verifyUrl: '', showOnCv: false },
              ],
            })
          }
        >
          + Blank credential
        </button>
      </div>

      {block.items.map((item, idx) => {
        const thumb = item.previewImage || (item.file && isImageUrl(item.file) ? item.file : '');
        return (
          <div key={idx} class="st-subcard">
            <div class="st-subcard-head">
              <strong>{item.title || `Document ${idx + 1}`}</strong>
              <button
                type="button"
                class="st-icon-btn st-danger-hover"
                onClick={() => onChange({ ...block, items: block.items.filter((_, i) => i !== idx) })}
                aria-label="Remove document"
              >
                <TrashIcon size={14} />
              </button>
            </div>
            <div class="st-doc-edit-layout">
              {thumb && (
                <div class="st-doc-mini-thumb">
                  <img src={resolvePreviewUrl(thumb)} alt={item.title} />
                </div>
              )}
              <div class="st-stack st-flex-1">
                <div class="st-grid-2">
                  <label class="st-field">
                    <span>Title</span>
                    <input
                      type="text"
                      value={item.title}
                      placeholder="e.g. B.Sc. Provisional Certificate"
                      onInput={e => updateItem(idx, { title: (e.currentTarget as HTMLInputElement).value })}
                    />
                  </label>
                  <label class="st-field">
                    <span>Issuer / Organization (optional)</span>
                    <input
                      type="text"
                      value={item.issuer}
                      placeholder="e.g. AUST, Coursera, IEEE"
                      onInput={e => updateItem(idx, { issuer: (e.currentTarget as HTMLInputElement).value })}
                    />
                  </label>
                </div>
                <div class="st-grid-2">
                  <label class="st-field">
                    <span>File (image scan or PDF)</span>
                    <div class="st-input-with-btn">
                      <input
                        type="text"
                        value={item.file}
                        placeholder="/files/certificate.pdf or /images/..."
                        onInput={e => updateItem(idx, { file: (e.currentTarget as HTMLInputElement).value })}
                      />
                      <button
                        type="button"
                        class="st-btn st-btn-sm"
                        onClick={() =>
                          onOpenMediaPicker({ accept: 'all', multiple: false, defaultFolder, title: 'Pick file' }, assets => {
                            if (assets[0]) updateItem(idx, { file: assets[0].url });
                          })
                        }
                      >
                        Pick
                      </button>
                    </div>
                  </label>
                  <label class="st-field">
                    <span>Date (optional)</span>
                    <input
                      type="text"
                      value={item.date}
                      placeholder="YYYY-MM-DD or Jun 2026"
                      onInput={e => updateItem(idx, { date: (e.currentTarget as HTMLInputElement).value })}
                    />
                  </label>
                </div>
                <div class="st-grid-2">
                  <label class="st-field">
                    <span>Verification URL (optional)</span>
                    <input
                      type="text"
                      value={item.verifyUrl}
                      placeholder="https://..."
                      onInput={e => updateItem(idx, { verifyUrl: (e.currentTarget as HTMLInputElement).value })}
                    />
                  </label>
                  <label class="st-field">
                    <span>Optional thumbnail image (for PDFs)</span>
                    <div class="st-input-with-btn">
                      <input
                        type="text"
                        value={item.previewImage}
                        placeholder="/images/..."
                        onInput={e => updateItem(idx, { previewImage: (e.currentTarget as HTMLInputElement).value })}
                      />
                      <label class="st-btn st-btn-sm">
                        Upload
                        <input
                          type="file"
                          accept="image/*"
                          hidden
                          onChange={async e => {
                            const file = (e.currentTarget as HTMLInputElement).files?.[0];
                            if (!file) return;
                            const res = await onUploadSingle(file, 'images');
                            if (res[0]) updateItem(idx, { previewImage: res[0].url });
                          }}
                        />
                      </label>
                    </div>
                  </label>
                </div>
                <label class="st-field">
                  <span>Short note (optional)</span>
                  <input
                    type="text"
                    value={item.description}
                    placeholder="Optional caption or credential ID"
                    onInput={e => updateItem(idx, { description: (e.currentTarget as HTMLInputElement).value })}
                  />
                </label>
                <label class="st-checkbox-label">
                  <input
                    type="checkbox"
                    checked={item.showOnCv}
                    onChange={e => updateItem(idx, { showOnCv: (e.currentTarget as HTMLInputElement).checked })}
                  />
                  <span>Also link this credential on my ATS CV</span>
                </label>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function FactsBlockEditor({ block, onChange }: { block: FactsBlock; onChange: (next: FactsBlock) => void }) {
  return (
    <div class="st-stack">
      <div class="st-grid-2">
        <label class="st-field">
          <span>Heading</span>
          <input
            type="text"
            value={block.heading}
            placeholder="e.g. Academic Highlights, Key Metrics"
            onInput={e => onChange({ ...block, heading: (e.currentTarget as HTMLInputElement).value })}
          />
        </label>
        <label class="st-field">
          <span>Style</span>
          <select
            value={block.style}
            onChange={e => onChange({ ...block, style: (e.currentTarget as HTMLSelectElement).value as FactsBlock['style'] })}
          >
            <option value="grid">Detail Grid</option>
            <option value="stats">Big Stat Tiles</option>
            <option value="list">Key-Value List</option>
          </select>
        </label>
      </div>
      {block.items.map((item, idx) => (
        <div key={idx} class="st-inline-row">
          <input
            type="text"
            value={item.label}
            placeholder="Label (e.g. CGPA)"
            onInput={e => {
              const items = [...block.items];
              items[idx] = { ...item, label: (e.currentTarget as HTMLInputElement).value };
              onChange({ ...block, items });
            }}
          />
          <input
            type="text"
            value={item.value}
            placeholder="Value (e.g. 3.85 / 4.00)"
            onInput={e => {
              const items = [...block.items];
              items[idx] = { ...item, value: (e.currentTarget as HTMLInputElement).value };
              onChange({ ...block, items });
            }}
          />
          <input
            type="text"
            value={item.note}
            placeholder="Note (optional)"
            onInput={e => {
              const items = [...block.items];
              items[idx] = { ...item, note: (e.currentTarget as HTMLInputElement).value };
              onChange({ ...block, items });
            }}
          />
          <button
            type="button"
            class="st-icon-btn st-danger-hover"
            onClick={() => onChange({ ...block, items: block.items.filter((_, i) => i !== idx) })}
            aria-label="Remove fact"
          >
            <TrashIcon size={14} />
          </button>
        </div>
      ))}
      <button
        type="button"
        class="st-btn st-btn-sm st-self-start"
        onClick={() => onChange({ ...block, items: [...block.items, { label: '', value: '', note: '' }] })}
      >
        + Add fact row
      </button>
    </div>
  );
}

function CalloutBlockEditor({ block, onChange }: { block: CalloutBlock; onChange: (next: CalloutBlock) => void }) {
  return (
    <div class="st-stack">
      <div class="st-grid-2">
        <label class="st-field">
          <span>Tone</span>
          <select
            value={block.tone}
            onChange={e => onChange({ ...block, tone: (e.currentTarget as HTMLSelectElement).value as CalloutBlock['tone'] })}
          >
            <option value="note">Note</option>
            <option value="highlight">Accent Highlight</option>
            <option value="award">Award / Distinction</option>
            <option value="quote">Editorial Quote</option>
          </select>
        </label>
        <label class="st-field">
          <span>Title (optional)</span>
          <input
            type="text"
            value={block.title}
            placeholder="e.g. Dean's List Honor, Key Takeaway"
            onInput={e => onChange({ ...block, title: (e.currentTarget as HTMLInputElement).value })}
          />
        </label>
      </div>
      <textarea
        class="st-textarea"
        rows={3}
        value={block.text}
        placeholder="Write your highlighted note, achievement, or quote (Markdown supported)..."
        onInput={e => onChange({ ...block, text: (e.currentTarget as HTMLTextAreaElement).value })}
      />
    </div>
  );
}

function LinksBlockEditor({ block, onChange }: { block: LinksBlock; onChange: (next: LinksBlock) => void }) {
  return (
    <div class="st-stack">
      <label class="st-field">
        <span>Heading</span>
        <input
          type="text"
          value={block.heading}
          placeholder="e.g. Resources & Verification"
          onInput={e => onChange({ ...block, heading: (e.currentTarget as HTMLInputElement).value })}
        />
      </label>
      {block.items.map((item, idx) => (
        <div key={idx} class="st-subcard">
          <div class="st-grid-3">
            <input
              type="text"
              value={item.label}
              placeholder="Label"
              onInput={e => {
                const items = [...block.items];
                items[idx] = { ...item, label: (e.currentTarget as HTMLInputElement).value };
                onChange({ ...block, items });
              }}
            />
            <input
              type="text"
              value={item.url}
              placeholder="https://... or /..."
              onInput={e => {
                const items = [...block.items];
                items[idx] = { ...item, url: (e.currentTarget as HTMLInputElement).value };
                onChange({ ...block, items });
              }}
            />
            <div class="st-input-with-btn">
              <input
                type="text"
                value={item.badge}
                placeholder="Badge (optional)"
                onInput={e => {
                  const items = [...block.items];
                  items[idx] = { ...item, badge: (e.currentTarget as HTMLInputElement).value };
                  onChange({ ...block, items });
                }}
              />
              <button
                type="button"
                class="st-icon-btn st-danger-hover"
                onClick={() => onChange({ ...block, items: block.items.filter((_, i) => i !== idx) })}
              >
                <TrashIcon size={14} />
              </button>
            </div>
          </div>
          <input
            type="text"
            value={item.description}
            placeholder="Short description (optional)"
            onInput={e => {
              const items = [...block.items];
              items[idx] = { ...item, description: (e.currentTarget as HTMLInputElement).value };
              onChange({ ...block, items });
            }}
          />
        </div>
      ))}
      <button
        type="button"
        class="st-btn st-btn-sm st-self-start"
        onClick={() => onChange({ ...block, items: [...block.items, { label: '', url: '', description: '', badge: '' }] })}
      >
        + Add link card
      </button>
    </div>
  );
}

function CardsBlockEditor({
  block,
  defaultFolder,
  resolvePreviewUrl,
  onChange,
  onUploadImage,
  onOpenMediaPicker,
}: {
  block: CardsBlock;
  defaultFolder: string;
  resolvePreviewUrl: (url: string) => string;
  onChange: (next: CardsBlock) => void;
  onUploadImage: (file: File) => Promise<StudioMediaAsset[]>;
  onOpenMediaPicker: BlockBuilderProps['onOpenMediaPicker'];
}) {
  const updateCard = (idx: number, patch: Partial<CardsBlock['items'][number]>) => {
    const items = [...block.items];
    items[idx] = { ...items[idx], ...patch };
    onChange({ ...block, items });
  };

  return (
    <div class="st-stack">
      <div class="st-grid-2">
        <label class="st-field">
          <span>Heading</span>
          <input
            type="text"
            value={block.heading}
            placeholder="e.g. Notable Coursework, Awards, Milestones"
            onInput={e => onChange({ ...block, heading: (e.currentTarget as HTMLInputElement).value })}
          />
        </label>
        <label class="st-field">
          <span>Columns</span>
          <select
            value={String(block.columns)}
            onChange={e => onChange({ ...block, columns: Number((e.currentTarget as HTMLSelectElement).value) as 1 | 2 | 3 })}
          >
            <option value="1">1 column</option>
            <option value="2">2 columns</option>
            <option value="3">3 columns</option>
          </select>
        </label>
      </div>
      {block.items.map((card, idx) => (
        <div key={idx} class="st-subcard">
          <div class="st-subcard-head">
            <strong>{card.title || `Card ${idx + 1}`}</strong>
            <button
              type="button"
              class="st-icon-btn st-danger-hover"
              onClick={() => onChange({ ...block, items: block.items.filter((_, i) => i !== idx) })}
            >
              <TrashIcon size={14} />
            </button>
          </div>
          <div class="st-grid-3">
            <input
              type="text"
              value={card.title}
              placeholder="Title"
              onInput={e => updateCard(idx, { title: (e.currentTarget as HTMLInputElement).value })}
            />
            <input
              type="text"
              value={card.subtitle}
              placeholder="Subtitle (optional)"
              onInput={e => updateCard(idx, { subtitle: (e.currentTarget as HTMLInputElement).value })}
            />
            <input
              type="text"
              value={card.meta}
              placeholder="Badge / Date (optional)"
              onInput={e => updateCard(idx, { meta: (e.currentTarget as HTMLInputElement).value })}
            />
          </div>
          <textarea
            class="st-textarea"
            rows={2}
            value={card.description}
            placeholder="Description..."
            onInput={e => updateCard(idx, { description: (e.currentTarget as HTMLTextAreaElement).value })}
          />
          <div class="st-grid-2">
            <div class="st-input-with-btn">
              <input
                type="text"
                value={card.image}
                placeholder="Optional image (/images/...)"
                onInput={e => updateCard(idx, { image: (e.currentTarget as HTMLInputElement).value })}
              />
              <label class="st-btn st-btn-sm">
                Upload
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={async e => {
                    const file = (e.currentTarget as HTMLInputElement).files?.[0];
                    if (!file) return;
                    const res = await onUploadImage(file);
                    if (res[0]) updateCard(idx, { image: res[0].url });
                  }}
                />
              </label>
              <button
                type="button"
                class="st-btn st-btn-sm"
                onClick={() =>
                  onOpenMediaPicker({ accept: 'image', multiple: false, defaultFolder, title: 'Pick card image' }, assets => {
                    if (assets[0]) updateCard(idx, { image: assets[0].url });
                  })
                }
              >
                Pick
              </button>
            </div>
            <input
              type="text"
              value={card.url}
              placeholder="Optional link URL (https://...)"
              onInput={e => updateCard(idx, { url: (e.currentTarget as HTMLInputElement).value })}
            />
          </div>
          {card.image && (
            <img class="st-card-mini-preview" src={resolvePreviewUrl(card.image)} alt={card.title} />
          )}
          <input
            type="text"
            value={card.tags.join(', ')}
            placeholder="Tags (comma separated, optional)"
            onInput={e =>
              updateCard(idx, {
                tags: (e.currentTarget as HTMLInputElement).value
                  .split(',')
                  .map(s => s.trim())
                  .filter(Boolean),
              })
            }
          />
        </div>
      ))}
      <button
        type="button"
        class="st-btn st-btn-sm st-self-start"
        onClick={() =>
          onChange({
            ...block,
            items: [...block.items, { title: '', subtitle: '', meta: '', description: '', image: '', url: '', tags: [] }],
          })
        }
      >
        + Add card
      </button>
    </div>
  );
}

function EmbedBlockEditor({
  block,
  defaultFolder,
  onChange,
  onUploadMedia,
}: {
  block: EmbedBlock;
  defaultFolder: string;
  onChange: (next: EmbedBlock) => void;
  onUploadMedia: (file: File) => Promise<StudioMediaAsset[]>;
}) {
  const detected = block.url ? resolveEmbed(block.url) : null;
  const badge =
    detected?.kind === 'iframe'
      ? `Embed: ${detected.provider}`
      : detected?.kind === 'video'
        ? 'Native Video'
        : detected?.kind === 'audio'
          ? 'Native Audio'
          : detected?.kind === 'link'
            ? `External Link (${detected.host})`
            : '';

  return (
    <div class="st-stack">
      <div class="st-grid-2">
        <label class="st-field">
          <span>Heading (optional)</span>
          <input
            type="text"
            value={block.heading}
            placeholder="e.g. Demo Video, Presentation Slides"
            onInput={e => onChange({ ...block, heading: (e.currentTarget as HTMLInputElement).value })}
          />
        </label>
        <label class="st-field">
          <span>Aspect ratio</span>
          <select
            value={block.aspect}
            onChange={e => onChange({ ...block, aspect: (e.currentTarget as HTMLSelectElement).value as EmbedBlock['aspect'] })}
          >
            <option value="16:9">Widescreen (16:9)</option>
            <option value="4:3">Classic (4:3)</option>
            <option value="1:1">Square (1:1)</option>
            <option value="auto">Tall / Document</option>
          </select>
        </label>
      </div>
      <label class="st-field">
        <span>URL (YouTube, Vimeo, Loom, Figma, CodePen, Google Slides/Drive, or local MP4/MP3)</span>
        <div class="st-input-with-btn">
          <input
            type="text"
            value={block.url}
            placeholder="https://youtube.com/watch?v=... or /files/demo.mp4"
            onInput={e => onChange({ ...block, url: (e.currentTarget as HTMLInputElement).value })}
          />
          <label class="st-btn st-btn-sm" title={`Upload MP4/WebM/MP3 to /files/${defaultFolder}`}>
            Upload AV
            <input
              type="file"
              accept="video/*,audio/*"
              hidden
              onChange={async e => {
                const file = (e.currentTarget as HTMLInputElement).files?.[0];
                if (!file) return;
                const res = await onUploadMedia(file);
                if (res[0]) onChange({ ...block, url: res[0].url });
              }}
            />
          </label>
        </div>
      </label>
      {badge && <span class="st-detected-pill">{badge}</span>}
      <label class="st-field">
        <span>Caption (optional)</span>
        <input
          type="text"
          value={block.caption}
          placeholder="Caption shown beneath the embed"
          onInput={e => onChange({ ...block, caption: (e.currentTarget as HTMLInputElement).value })}
        />
      </label>
    </div>
  );
}

function DividerBlockEditor({ block, onChange }: { block: DividerBlock; onChange: (next: DividerBlock) => void }) {
  return (
    <label class="st-field">
      <span>Optional divider label</span>
      <input
        type="text"
        value={block.label}
        placeholder="Leave blank for a clean horizontal rule, or add a label like 'Awards & Proof'"
        onInput={e => onChange({ ...block, label: (e.currentTarget as HTMLInputElement).value })}
      />
    </label>
  );
}
