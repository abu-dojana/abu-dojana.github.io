import { useMemo, useRef, useState } from 'preact/hooks';
import { isImageUrl, isPdfAsset } from '../../lib/blocks';
import type { StudioMediaAsset } from '../types';
import { formatBytes } from '../utils/image-optimize';
import { CloseIcon, FileIcon, ImageIcon, SearchIcon, TrashIcon, UploadIcon } from './Icons';

export interface MediaPickerFilter {
  accept?: 'all' | 'image' | 'document' | 'media';
  multiple?: boolean;
  defaultFolder?: string;
  targetBucket?: 'images' | 'files';
  title?: string;
}

interface MediaDrawerProps {
  open: boolean;
  media: StudioMediaAsset[];
  filter?: MediaPickerFilter;
  optimizePhotos: boolean;
  onToggleOptimize: (next: boolean) => void;
  resolvePreviewUrl: (url: string) => string;
  onUploadFiles: (files: FileList | File[], opts: { target?: 'images' | 'files'; folder?: string }) => Promise<StudioMediaAsset[]>;
  onDeleteMedia: (asset: StudioMediaAsset) => Promise<void>;
  onSelect?: (assets: StudioMediaAsset[]) => void;
  onClose: () => void;
}

export function MediaDrawer({
  open,
  media,
  filter,
  optimizePhotos,
  onToggleOptimize,
  resolvePreviewUrl,
  onUploadFiles,
  onDeleteMedia,
  onSelect,
  onClose,
}: MediaDrawerProps) {
  const [tab, setTab] = useState<'all' | 'image' | 'document' | 'media'>(filter?.accept || 'all');
  const [query, setQuery] = useState('');
  const [folder, setFolder] = useState(filter?.defaultFolder || '');
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [selectedUrls, setSelectedUrls] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isPicker = Boolean(onSelect);
  const allowMultiple = Boolean(filter?.multiple);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return media.filter(asset => {
      if (tab !== 'all' && asset.kind !== tab) return false;
      if (q && !asset.name.toLowerCase().includes(q) && !asset.url.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [media, tab, query]);

  if (!open) return null;

  const handleFiles = async (files: FileList | File[]) => {
    if (!files.length) return;
    setUploading(true);
    try {
      const uploaded = await onUploadFiles(files, {
        target: filter?.targetBucket,
        folder: folder.trim() || filter?.defaultFolder,
      });
      if (isPicker && onSelect && uploaded.length > 0) {
        if (allowMultiple) {
          onSelect(uploaded);
          onClose();
        } else {
          onSelect([uploaded[0]]);
          onClose();
        }
      }
    } finally {
      setUploading(false);
    }
  };

  const toggleSelect = (asset: StudioMediaAsset) => {
    if (!isPicker || !onSelect) return;
    if (!allowMultiple) {
      onSelect([asset]);
      onClose();
      return;
    }
    setSelectedUrls(prev =>
      prev.includes(asset.url) ? prev.filter(u => u !== asset.url) : [...prev, asset.url],
    );
  };

  const confirmMultiSelect = () => {
    if (!onSelect) return;
    const chosen = selectedUrls
      .map(url => media.find(m => m.url === url))
      .filter((m): m is StudioMediaAsset => Boolean(m));
    if (chosen.length) {
      onSelect(chosen);
      setSelectedUrls([]);
      onClose();
    }
  };

  return (
    <div class="st-modal-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div class="st-drawer" role="dialog" aria-modal="true" aria-label={filter?.title || 'Media Library'}>
        <header class="st-drawer-head">
          <div>
            <h2>{filter?.title || 'Media Library'}</h2>
            <p class="st-muted">Drag &amp; drop photos, scanned certificates, PDFs, or audio/video.</p>
          </div>
          <button type="button" class="st-icon-btn" onClick={onClose} aria-label="Close media library">
            <CloseIcon />
          </button>
        </header>

        <div
          class={`st-dropzone ${dragActive ? 'is-active' : ''}`}
          onDragOver={e => { e.preventDefault(); setDragActive(true); }}
          onDragLeave={() => setDragActive(false)}
          onDrop={e => {
            e.preventDefault();
            setDragActive(false);
            if (e.dataTransfer?.files?.length) void handleFiles(e.dataTransfer.files);
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            hidden
            onChange={e => {
              const files = (e.currentTarget as HTMLInputElement).files;
              if (files?.length) void handleFiles(files);
              (e.currentTarget as HTMLInputElement).value = '';
            }}
          />
          <div class="st-dropzone-main">
            <UploadIcon size={20} />
            <div>
              <strong>{uploading ? 'Uploading...' : 'Drop files here or click to upload'}</strong>
              <span class="st-muted">JPG, PNG, WebP, AVIF, PDF, DOCX, PPTX, ZIP, MP4, MP3</span>
            </div>
            <button
              type="button"
              class="st-btn st-btn-primary"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              Choose files
            </button>
          </div>
          <div class="st-dropzone-opts">
            <label class="st-inline-field">
              <span>Subfolder</span>
              <input
                type="text"
                value={folder}
                placeholder="e.g. education, certificates, projects"
                onInput={e => setFolder((e.currentTarget as HTMLInputElement).value)}
              />
            </label>
            <label class="st-checkbox-label" title="Resizes large camera photos to crisp WebP; never alters PDFs or SVGs">
              <input
                type="checkbox"
                checked={optimizePhotos}
                onChange={e => onToggleOptimize((e.currentTarget as HTMLInputElement).checked)}
              />
              <span>Optimize large photos (WebP)</span>
            </label>
          </div>
        </div>

        <div class="st-drawer-toolbar">
          <div class="st-segmented">
            {(['all', 'image', 'document', 'media'] as const).map(key => (
              <button
                key={key}
                type="button"
                class={tab === key ? 'is-active' : ''}
                onClick={() => setTab(key)}
              >
                {key === 'all' ? 'All' : key === 'image' ? 'Images' : key === 'document' ? 'PDFs & Docs' : 'Video / Audio'}
              </button>
            ))}
          </div>
          <div class="st-search-box">
            <SearchIcon size={14} />
            <input
              type="search"
              value={query}
              placeholder="Search files..."
              onInput={e => setQuery((e.currentTarget as HTMLInputElement).value)}
            />
          </div>
        </div>

        <div class="st-media-grid">
          {filtered.length === 0 ? (
            <div class="st-empty-mini">No matching files yet. Drag and drop files above to upload.</div>
          ) : (
            filtered.map(asset => {
              const isSelected = selectedUrls.includes(asset.url);
              const showImg = asset.kind === 'image' || isImageUrl(asset.url);
              const previewSrc = asset.previewUrl || resolvePreviewUrl(asset.url);
              return (
                <div
                  key={asset.path}
                  class={`st-media-card ${isSelected ? 'is-selected' : ''} ${isPicker ? 'is-pickable' : ''}`}
                  onClick={() => isPicker && toggleSelect(asset)}
                >
                  <div class="st-media-thumb">
                    {showImg ? (
                      <img src={previewSrc} alt={asset.name} loading="lazy" />
                    ) : (
                      <div class="st-media-file-icon">
                        {isPdfAsset(asset.url) ? <span class="st-pdf-tag">PDF</span> : <FileIcon size={24} />}
                      </div>
                    )}
                    {asset.pending && <span class="st-media-pending">Staged</span>}
                  </div>
                  <div class="st-media-info">
                    <span class="st-media-name" title={asset.url}>{asset.name}</span>
                    <span class="st-media-meta">
                      {asset.folder ? `${asset.folder} · ` : ''}
                      {formatBytes(asset.size)}
                    </span>
                  </div>
                  <div class="st-media-actions" onClick={e => e.stopPropagation()}>
                    {isPicker ? (
                      <button
                        type="button"
                        class="st-btn st-btn-sm st-btn-primary"
                        onClick={() => toggleSelect(asset)}
                      >
                        {allowMultiple ? (isSelected ? 'Selected ✓' : 'Select') : 'Use'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        class="st-btn st-btn-sm"
                        onClick={() => navigator.clipboard?.writeText(asset.url)}
                        title="Copy URL path"
                      >
                        Copy path
                      </button>
                    )}
                    <button
                      type="button"
                      class="st-icon-btn st-danger-hover"
                      title="Delete file"
                      onClick={() => {
                        if (window.confirm(`Delete "${asset.url}"? Entries referencing it will lose this file.`)) {
                          void onDeleteMedia(asset);
                        }
                      }}
                    >
                      <TrashIcon size={14} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {isPicker && allowMultiple && (
          <footer class="st-drawer-foot">
            <span class="st-muted">{selectedUrls.length} selected</span>
            <div class="st-row-gap">
              <button type="button" class="st-btn" onClick={onClose}>Cancel</button>
              <button
                type="button"
                class="st-btn st-btn-primary"
                disabled={selectedUrls.length === 0}
                onClick={confirmMultiSelect}
              >
                <ImageIcon size={14} /> Insert {selectedUrls.length || ''} file{selectedUrls.length === 1 ? '' : 's'}
              </button>
            </div>
          </footer>
        )}
      </div>
    </div>
  );
}
