import { useState } from 'preact/hooks';
import type { ContentBlock } from '../../lib/blocks';
import { slugifyText } from '../doc-codec';
import type {
  StudioAboutDoc,
  StudioEntryDoc,
  StudioMediaAsset,
  StudioSectionDoc,
} from '../types';
import { BlockBuilder } from './BlockBuilder';
import { EyeIcon, ImageIcon, SaveIcon, TrashIcon, UploadIcon } from './Icons';
import type { MediaPickerFilter } from './MediaDrawer';

type EditorTarget =
  | { kind: 'entry'; doc: StudioEntryDoc; sectionTitle: string }
  | { kind: 'section'; doc: StudioSectionDoc }
  | { kind: 'about'; doc: StudioAboutDoc };

interface EntryEditorProps {
  target: EditorTarget;
  sections: StudioSectionDoc[];
  dirty: boolean;
  saving: boolean;
  showPreview: boolean;
  resolvePreviewUrl: (url: string) => string;
  onTogglePreview: () => void;
  onUpdateEntry: (next: StudioEntryDoc) => void;
  onUpdateSection: (next: StudioSectionDoc) => void;
  onUpdateAbout: (next: StudioAboutDoc) => void;
  onSave: () => Promise<void>;
  onDelete?: () => Promise<void>;
  onUploadFiles: (files: FileList | File[], opts: { target?: 'images' | 'files'; folder?: string }) => Promise<StudioMediaAsset[]>;
  onOpenMediaPicker: (filter: MediaPickerFilter, onSelect: (assets: StudioMediaAsset[]) => void) => void;
}

export function EntryEditor({
  target,
  sections,
  dirty,
  saving,
  showPreview,
  resolvePreviewUrl,
  onTogglePreview,
  onUpdateEntry,
  onUpdateSection,
  onUpdateAbout,
  onSave,
  onDelete,
  onUploadFiles,
  onOpenMediaPicker,
}: EntryEditorProps) {
  const [metaOpen, setMetaOpen] = useState(true);
  const [legacyBodyOpen, setLegacyBodyOpen] = useState(Boolean(target.doc.body.trim()));

  const defaultFolder =
    target.kind === 'entry'
      ? target.doc.sectionSlug || target.doc.kind
      : target.kind === 'section'
        ? target.doc.slug
        : 'about';

  const setBlocks = (blocks: ContentBlock[]) => {
    if (target.kind === 'entry') onUpdateEntry({ ...target.doc, blocks });
    else if (target.kind === 'section') onUpdateSection({ ...target.doc, blocks });
    else onUpdateAbout({ ...target.doc, blocks });
  };

  const setBody = (body: string) => {
    if (target.kind === 'entry') onUpdateEntry({ ...target.doc, body });
    else if (target.kind === 'section') onUpdateSection({ ...target.doc, body });
    else onUpdateAbout({ ...target.doc, body });
  };

  const titleLabel =
    target.kind === 'entry'
      ? target.doc.kind === 'education'
        ? 'Degree / Qualification'
        : target.doc.kind === 'experience'
          ? 'Role / Job Title'
          : 'Title'
      : target.kind === 'about'
        ? 'About Heading'
        : 'Section Title';

  return (
    <div class="st-editor-shell">
      <header class="st-editor-topbar">
        <div class="st-editor-crumb">
          <span class="st-crumb-tag">
            {target.kind === 'entry'
              ? target.sectionTitle
              : target.kind === 'about'
                ? 'About Page'
                : 'Section Overview'}
          </span>
          <span class="st-crumb-path">{target.doc.path}</span>
        </div>
        <div class="st-editor-actions">
          <button type="button" class="st-btn st-btn-sm" onClick={onTogglePreview}>
            <EyeIcon size={14} /> {showPreview ? 'Hide preview' : 'Preview'}
          </button>
          {onDelete && (
            <button
              type="button"
              class="st-btn st-btn-sm st-btn-danger-outline"
              onClick={() => {
                if (window.confirm(`Delete "${target.doc.title || target.doc.path}"?`)) {
                  void onDelete();
                }
              }}
            >
              <TrashIcon size={14} /> Delete
            </button>
          )}
          <button
            type="button"
            class={`st-btn st-btn-sm ${dirty ? 'st-btn-primary' : ''}`}
            disabled={saving}
            onClick={() => void onSave()}
          >
            <SaveIcon size={14} /> {saving ? 'Saving...' : dirty ? 'Save changes' : 'Saved ✓'}
          </button>
        </div>
      </header>

      <div class="st-editor-scroll">
        <div class="st-title-area">
          <label class="sr-only" for="st-doc-title">{titleLabel}</label>
          <input
            id="st-doc-title"
            class="st-big-title"
            type="text"
            value={target.doc.title}
            placeholder={titleLabel}
            onInput={e => {
              const title = (e.currentTarget as HTMLInputElement).value;
              if (target.kind === 'entry') onUpdateEntry({ ...target.doc, title });
              else if (target.kind === 'section') onUpdateSection({ ...target.doc, title });
              else onUpdateAbout({ ...target.doc, title });
            }}
          />
          <textarea
            class="st-summary-input"
            rows={2}
            value={target.doc.summary}
            placeholder="Short summary shown on cards and at the top of the page (optional)..."
            onInput={e => {
              const summary = (e.currentTarget as HTMLTextAreaElement).value;
              if (target.kind === 'entry') onUpdateEntry({ ...target.doc, summary });
              else if (target.kind === 'section') onUpdateSection({ ...target.doc, summary });
              else onUpdateAbout({ ...target.doc, summary });
            }}
          />

          <div class="st-toggle-bar">
            <label class="st-pill-toggle">
              <input
                type="checkbox"
                checked={target.doc.published}
                onChange={e => {
                  const published = (e.currentTarget as HTMLInputElement).checked;
                  if (target.kind === 'entry') onUpdateEntry({ ...target.doc, published });
                  else if (target.kind === 'section') onUpdateSection({ ...target.doc, published });
                  else onUpdateAbout({ ...target.doc, published });
                }}
              />
              <span>Published</span>
            </label>

            {target.kind === 'entry' && (
              <>
                <label class="st-pill-toggle">
                  <input
                    type="checkbox"
                    checked={target.doc.showOnCv}
                    onChange={e => onUpdateEntry({ ...target.doc, showOnCv: (e.currentTarget as HTMLInputElement).checked })}
                  />
                  <span>Include on CV</span>
                </label>
                {target.doc.kind === 'project' && (
                  <label class="st-pill-toggle">
                    <input
                      type="checkbox"
                      checked={target.doc.featured}
                      onChange={e => onUpdateEntry({ ...target.doc, featured: (e.currentTarget as HTMLInputElement).checked })}
                    />
                    <span>Feature on Homepage</span>
                  </label>
                )}
              </>
            )}

            {target.kind !== 'entry' && (
              <label class="st-pill-toggle">
                <input
                  type="checkbox"
                  checked={target.doc.showInNavigation}
                  onChange={e => {
                    const showInNavigation = (e.currentTarget as HTMLInputElement).checked;
                    if (target.kind === 'section') onUpdateSection({ ...target.doc, showInNavigation });
                    else onUpdateAbout({ ...target.doc, showInNavigation });
                  }}
                />
                <span>Show in Top Menu</span>
              </label>
            )}
          </div>
        </div>

        {/* Collapsible structured metadata */}
        <section class="st-panel">
          <button
            type="button"
            class="st-panel-toggle"
            onClick={() => setMetaOpen(v => !v)}
            aria-expanded={metaOpen}
          >
            <span>Structured Details &amp; Metadata</span>
            <span class="st-muted">{metaOpen ? 'Hide ▴' : 'Show ▾'}</span>
          </button>

          {metaOpen && (
            <div class="st-panel-body">
              {target.kind === 'entry' && (
                <EntryMetadataFields
                  entry={target.doc}
                  sections={sections}
                  defaultFolder={defaultFolder}
                  resolvePreviewUrl={resolvePreviewUrl}
                  onChange={onUpdateEntry}
                  onUploadFiles={onUploadFiles}
                  onOpenMediaPicker={onOpenMediaPicker}
                />
              )}

              {target.kind === 'section' && (
                <div class="st-grid-3">
                  <label class="st-field">
                    <span>URL slug</span>
                    <input
                      type="text"
                      value={target.doc.slug}
                      disabled={target.doc.type !== 'general'}
                      onInput={e => onUpdateSection({ ...target.doc, slug: slugifyText((e.currentTarget as HTMLInputElement).value) })}
                    />
                  </label>
                  <label class="st-field">
                    <span>Short menu tab label (optional)</span>
                    <input
                      type="text"
                      value={target.doc.navigationLabel}
                      placeholder={target.doc.title}
                      onInput={e => onUpdateSection({ ...target.doc, navigationLabel: (e.currentTarget as HTMLInputElement).value })}
                    />
                  </label>
                  <label class="st-field">
                    <span>Menu order (lower first)</span>
                    <input
                      type="number"
                      value={String(target.doc.order)}
                      onInput={e => onUpdateSection({ ...target.doc, order: Number((e.currentTarget as HTMLInputElement).value) || 0 })}
                    />
                  </label>
                </div>
              )}

              {target.kind === 'about' && (
                <div class="st-grid-2">
                  <label class="st-field">
                    <span>Top menu label</span>
                    <input
                      type="text"
                      value={target.doc.navigationLabel}
                      onInput={e => onUpdateAbout({ ...target.doc, navigationLabel: (e.currentTarget as HTMLInputElement).value })}
                    />
                  </label>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Universal Freeform Block Builder */}
        <BlockBuilder
          blocks={target.doc.blocks}
          defaultFolder={defaultFolder}
          resolvePreviewUrl={resolvePreviewUrl}
          onChange={setBlocks}
          onUploadFiles={onUploadFiles}
          onOpenMediaPicker={onOpenMediaPicker}
        />

        {/* Optional Markdown Write-up (keeps existing markdown body 100% editable) */}
        <section class="st-panel">
          <button
            type="button"
            class="st-panel-toggle"
            onClick={() => setLegacyBodyOpen(v => !v)}
            aria-expanded={legacyBodyOpen}
          >
            <span>Long-form Markdown Write-up {target.doc.body.trim() ? '(has content)' : '(optional)'}</span>
            <span class="st-muted">{legacyBodyOpen ? 'Hide ▴' : 'Show ▾'}</span>
          </button>
          {legacyBodyOpen && (
            <div class="st-panel-body">
              <textarea
                class="st-textarea"
                rows={8}
                value={target.doc.body}
                placeholder="Write optional Markdown prose that appears above your content blocks..."
                onInput={e => setBody((e.currentTarget as HTMLTextAreaElement).value)}
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function EntryMetadataFields({
  entry,
  sections,
  defaultFolder,
  resolvePreviewUrl,
  onChange,
  onUploadFiles,
  onOpenMediaPicker,
}: {
  entry: StudioEntryDoc;
  sections: StudioSectionDoc[];
  defaultFolder: string;
  resolvePreviewUrl: (url: string) => string;
  onChange: (next: StudioEntryDoc) => void;
  onUploadFiles: EntryEditorProps['onUploadFiles'];
  onOpenMediaPicker: EntryEditorProps['onOpenMediaPicker'];
}) {
  const customSections = sections.filter(s => s.type === 'general');

  return (
    <div class="st-stack">
      {entry.kind === 'education' && (
        <>
          <div class="st-grid-2">
            <label class="st-field">
              <span>Institution / University *</span>
              <input
                type="text"
                value={entry.institution}
                placeholder="e.g. Ahsanullah University of Science and Technology"
                onInput={e => onChange({ ...entry, institution: (e.currentTarget as HTMLInputElement).value })}
              />
            </label>
            <label class="st-field">
              <span>Field of Study / Major</span>
              <input
                type="text"
                value={entry.field}
                placeholder="e.g. Computer Science & Engineering, Science"
                onInput={e => onChange({ ...entry, field: (e.currentTarget as HTMLInputElement).value })}
              />
            </label>
          </div>
          <div class="st-grid-3">
            <label class="st-field">
              <span>Grade / GPA / Honors</span>
              <input
                type="text"
                value={entry.grade}
                placeholder="e.g. 5.00 or 3.85 / 4.00"
                onInput={e => onChange({ ...entry, grade: (e.currentTarget as HTMLInputElement).value })}
              />
            </label>
            <label class="st-field">
              <span>Location</span>
              <input
                type="text"
                value={entry.location}
                placeholder="City, Country"
                onInput={e => onChange({ ...entry, location: (e.currentTarget as HTMLInputElement).value })}
              />
            </label>
            <label class="st-field">
              <span>Institution website</span>
              <input
                type="text"
                value={entry.institutionUrl}
                placeholder="https://..."
                onInput={e => onChange({ ...entry, institutionUrl: (e.currentTarget as HTMLInputElement).value })}
              />
            </label>
          </div>
        </>
      )}

      {entry.kind === 'experience' && (
        <>
          <div class="st-grid-3">
            <label class="st-field">
              <span>Company / Organization *</span>
              <input
                type="text"
                value={entry.organization}
                onInput={e => onChange({ ...entry, organization: (e.currentTarget as HTMLInputElement).value })}
              />
            </label>
            <label class="st-field">
              <span>Employment Type</span>
              <select
                value={entry.employmentType}
                onChange={e => onChange({ ...entry, employmentType: (e.currentTarget as HTMLSelectElement).value })}
              >
                <option value="">Not specified</option>
                {['Full-time', 'Part-time', 'Internship', 'Contract', 'Freelance', 'Research', 'Volunteer'].map(v => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </label>
            <label class="st-field">
              <span>Location</span>
              <input
                type="text"
                value={entry.location}
                placeholder="Dhaka, Bangladesh or Remote"
                onInput={e => onChange({ ...entry, location: (e.currentTarget as HTMLInputElement).value })}
              />
            </label>
          </div>
          <label class="st-field">
            <span>Organization website</span>
            <input
              type="text"
              value={entry.organizationUrl}
              placeholder="https://..."
              onInput={e => onChange({ ...entry, organizationUrl: (e.currentTarget as HTMLInputElement).value })}
            />
          </label>
        </>
      )}

      {entry.kind === 'project' && (
        <>
          <div class="st-grid-3">
            <label class="st-field">
              <span>Your role</span>
              <input
                type="text"
                value={entry.role}
                placeholder="e.g. Creator, Lead Developer"
                onInput={e => onChange({ ...entry, role: (e.currentTarget as HTMLInputElement).value })}
              />
            </label>
            <label class="st-field">
              <span>Status</span>
              <select
                value={entry.status}
                onChange={e => onChange({ ...entry, status: (e.currentTarget as HTMLSelectElement).value as StudioEntryDoc['status'] })}
              >
                <option value="">Not specified</option>
                <option value="planned">Planned</option>
                <option value="in-progress">In progress</option>
                <option value="completed">Completed</option>
                <option value="archived">Archived</option>
              </select>
            </label>
            <label class="st-field">
              <span>URL Slug</span>
              <input
                type="text"
                value={entry.slug}
                onInput={e => onChange({ ...entry, slug: slugifyText((e.currentTarget as HTMLInputElement).value) })}
              />
            </label>
          </div>
          <div class="st-grid-2">
            <label class="st-field">
              <span>Live demo / Store URL</span>
              <input
                type="text"
                value={entry.liveUrl}
                placeholder="https://..."
                onInput={e => onChange({ ...entry, liveUrl: (e.currentTarget as HTMLInputElement).value })}
              />
            </label>
            <label class="st-field">
              <span>GitHub / Source URL</span>
              <input
                type="text"
                value={entry.repoUrl}
                placeholder="https://github.com/..."
                onInput={e => onChange({ ...entry, repoUrl: (e.currentTarget as HTMLInputElement).value })}
              />
            </label>
          </div>
        </>
      )}

      {entry.kind === 'item' && (
        <div class="st-grid-3">
          <label class="st-field">
            <span>Section</span>
            <select
              value={entry.sectionSlug}
              onChange={e => onChange({ ...entry, sectionSlug: (e.currentTarget as HTMLSelectElement).value })}
            >
              {customSections.map(s => (
                <option key={s.slug} value={s.slug}>{s.title}</option>
              ))}
            </select>
          </label>
          <label class="st-field">
            <span>Subtitle / Venue / Authors</span>
            <input
              type="text"
              value={entry.subtitle}
              placeholder="e.g. First Author · IEEE Access"
              onInput={e => onChange({ ...entry, subtitle: (e.currentTarget as HTMLInputElement).value })}
            />
          </label>
          <label class="st-field">
            <span>URL Slug</span>
            <input
              type="text"
              value={entry.slug}
              onInput={e => onChange({ ...entry, slug: slugifyText((e.currentTarget as HTMLInputElement).value) })}
            />
          </label>
        </div>
      )}

      {/* Dates & Order */}
      <div class="st-grid-3">
        <label class="st-field">
          <span>{entry.kind === 'item' ? 'Date (YYYY-MM-DD)' : 'Start date (YYYY-MM-DD)'}</span>
          <input
            type="date"
            value={entry.date}
            onInput={e => onChange({ ...entry, date: (e.currentTarget as HTMLInputElement).value })}
          />
        </label>
        <label class="st-field">
          <span>End date (optional)</span>
          <input
            type="date"
            value={entry.endDate}
            disabled={entry.current}
            onInput={e => onChange({ ...entry, endDate: (e.currentTarget as HTMLInputElement).value })}
          />
        </label>
        <label class="st-field">
          <span>Display order (lower first)</span>
          <input
            type="number"
            value={String(entry.order)}
            onInput={e => onChange({ ...entry, order: Number((e.currentTarget as HTMLInputElement).value) || 0 })}
          />
        </label>
      </div>

      {(entry.kind === 'experience' || entry.kind === 'education') && (
        <label class="st-checkbox-label">
          <input
            type="checkbox"
            checked={entry.current}
            onChange={e => onChange({ ...entry, current: (e.currentTarget as HTMLInputElement).checked })}
          />
          <span>{entry.kind === 'education' ? 'Currently studying here' : 'I currently work here'}</span>
        </label>
      )}

      {/* Tech & Tags */}
      <div class="st-grid-2">
        {(entry.kind === 'project' || entry.kind === 'experience') && (
          <label class="st-field">
            <span>Tech stack (comma separated)</span>
            <input
              type="text"
              value={entry.tech.join(', ')}
              placeholder="TypeScript, React, Astro, PostgreSQL"
              onInput={e =>
                onChange({
                  ...entry,
                  tech: (e.currentTarget as HTMLInputElement).value.split(',').map(s => s.trim()).filter(Boolean),
                })
              }
            />
          </label>
        )}
        <label class="st-field">
          <span>Tags (comma separated)</span>
          <input
            type="text"
            value={entry.tags.join(', ')}
            placeholder="ai, research, web"
            onInput={e =>
              onChange({
                ...entry,
                tags: (e.currentTarget as HTMLInputElement).value.split(',').map(s => s.trim()).filter(Boolean),
              })
            }
          />
        </label>
      </div>

      {/* Highlights (CV bullets) */}
      <label class="st-field">
        <span>Key highlights / CV bullet points (one per line)</span>
        <textarea
          class="st-textarea"
          rows={3}
          value={entry.highlights.join('\n')}
          placeholder="One concise achievement or bullet point per line..."
          onInput={e =>
            onChange({
              ...entry,
              highlights: (e.currentTarget as HTMLTextAreaElement).value.split(/\r?\n/).map(s => s.trim()).filter(Boolean),
            })
          }
        />
      </label>

      {/* Cover / Top Banner Images */}
      <div class="st-field">
        <span>Cover / Banner images (optional — first image is used as card thumbnail)</span>
        <div class="st-upload-strip">
          <label class="st-btn st-btn-sm">
            <UploadIcon size={14} /> Upload cover
            <input
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={async e => {
                const files = (e.currentTarget as HTMLInputElement).files;
                if (!files?.length) return;
                const assets = await onUploadFiles(files, { target: 'images', folder: defaultFolder });
                onChange({ ...entry, images: [...new Set([...entry.images, ...assets.map(a => a.url)])] });
                (e.currentTarget as HTMLInputElement).value = '';
              }}
            />
          </label>
          <button
            type="button"
            class="st-btn st-btn-sm"
            onClick={() =>
              onOpenMediaPicker({ accept: 'image', multiple: true, defaultFolder, title: 'Select cover images' }, assets => {
                onChange({ ...entry, images: [...new Set([...entry.images, ...assets.map(a => a.url)])] });
              })
            }
          >
            <ImageIcon size={14} /> Choose from Library
          </button>
        </div>
        {entry.images.length > 0 && (
          <div class="st-mini-thumb-row">
            {entry.images.map((url, idx) => (
              <div key={url} class="st-mini-thumb-chip">
                <img src={resolvePreviewUrl(url)} alt="" />
                <button
                  type="button"
                  onClick={() => onChange({ ...entry, images: entry.images.filter((_, i) => i !== idx) })}
                  title="Remove"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Supporting Links */}
      <div class="st-field">
        <span>Sidebar links (optional)</span>
        {entry.links.map((link, idx) => (
          <div key={idx} class="st-inline-row">
            <input
              type="text"
              value={link.label}
              placeholder="Label"
              onInput={e => {
                const links = [...entry.links];
                links[idx] = { ...link, label: (e.currentTarget as HTMLInputElement).value };
                onChange({ ...entry, links });
              }}
            />
            <input
              type="text"
              value={link.url}
              placeholder="https://... or /files/..."
              onInput={e => {
                const links = [...entry.links];
                links[idx] = { ...link, url: (e.currentTarget as HTMLInputElement).value };
                onChange({ ...entry, links });
              }}
            />
            <button
              type="button"
              class="st-icon-btn st-danger-hover"
              onClick={() => onChange({ ...entry, links: entry.links.filter((_, i) => i !== idx) })}
            >
              <TrashIcon size={14} />
            </button>
          </div>
        ))}
        <button
          type="button"
          class="st-btn st-btn-sm st-self-start"
          onClick={() => onChange({ ...entry, links: [...entry.links, { label: '', url: '' }] })}
        >
          + Add link
        </button>
      </div>
    </div>
  );
}
