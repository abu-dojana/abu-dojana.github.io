import { useState } from 'preact/hooks';
import { RESERVED_SLUGS, slugifyText } from '../doc-codec';
import type { StudioEntryDoc, StudioSectionDoc } from '../types';
import { DownIcon, PlusIcon, TrashIcon, UpIcon } from './Icons';

interface SectionsManagerProps {
  sections: StudioSectionDoc[];
  entries: StudioEntryDoc[];
  onCreateSection: (title: string, slug: string, summary: string) => Promise<void>;
  onUpdateSection: (section: StudioSectionDoc) => Promise<void>;
  onDeleteSection: (section: StudioSectionDoc) => Promise<void>;
  onEditSectionOverview: (slug: string) => void;
}

export function SectionsManager({
  sections,
  entries,
  onCreateSection,
  onUpdateSection,
  onDeleteSection,
  onEditSectionOverview,
}: SectionsManagerProps) {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [summary, setSummary] = useState('');
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);

  const sorted = [...sections].sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));

  const handleCreate = async (e: Event) => {
    e.preventDefault();
    setError('');
    const cleanTitle = title.trim();
    const cleanSlug = slugifyText(slug || cleanTitle);
    if (!cleanTitle) {
      setError('Give your new section a title (e.g. Certificates, Awards, Photography, Blog).');
      return;
    }
    if (!cleanSlug) {
      setError('Could not generate a valid URL slug.');
      return;
    }
    if (RESERVED_SLUGS.has(cleanSlug)) {
      setError(`"${cleanSlug}" is a reserved URL slug. Pick another name.`);
      return;
    }
    if (sections.some(s => s.slug === cleanSlug)) {
      setError(`A section with slug "${cleanSlug}" already exists.`);
      return;
    }
    setCreating(true);
    try {
      await onCreateSection(cleanTitle, cleanSlug, summary.trim());
      setTitle('');
      setSlug('');
      setSlugEdited(false);
      setSummary('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setCreating(false);
    }
  };

  const swapOrder = async (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= sorted.length) return;
    const a = sorted[idx];
    const b = sorted[target];
    const orderA = a.order === b.order ? idx : a.order;
    const orderB = a.order === b.order ? target : b.order;
    await onUpdateSection({ ...a, order: orderB });
    await onUpdateSection({ ...b, order: orderA });
  };

  return (
    <div class="st-editor-shell">
      <header class="st-editor-topbar">
        <div class="st-editor-crumb">
          <span class="st-crumb-tag">Sections &amp; Menu Tabs</span>
          <span class="st-crumb-path">content/sections/</span>
        </div>
      </header>

      <div class="st-editor-scroll">
        <section class="st-panel">
          <div class="st-panel-head">
            <h3>Create a New Custom Section</h3>
          </div>
          <form class="st-panel-body st-stack" onSubmit={handleCreate}>
            <div class="st-grid-2">
              <label class="st-field">
                <span>Section title</span>
                <input
                  type="text"
                  value={title}
                  placeholder="e.g. Certificates, Awards, Photography, Blog, Anime"
                  onInput={e => {
                    const val = (e.currentTarget as HTMLInputElement).value;
                    setTitle(val);
                    if (!slugEdited) setSlug(slugifyText(val));
                  }}
                />
              </label>
              <label class="st-field">
                <span>URL path (/{slug || 'slug'}/)</span>
                <input
                  type="text"
                  value={slug}
                  placeholder="certificates"
                  onInput={e => {
                    setSlugEdited(true);
                    setSlug(slugifyText((e.currentTarget as HTMLInputElement).value));
                  }}
                />
              </label>
            </div>
            <label class="st-field">
              <span>Short description (optional)</span>
              <input
                type="text"
                value={summary}
                placeholder="One-sentence intro shown at the top of this section..."
                onInput={e => setSummary((e.currentTarget as HTMLInputElement).value)}
              />
            </label>
            {error && <p class="st-error-text">{error}</p>}
            <button type="submit" class="st-btn st-btn-primary st-self-start" disabled={creating}>
              <PlusIcon size={15} /> {creating ? 'Creating...' : 'Create section'}
            </button>
          </form>
        </section>

        <section class="st-panel">
          <div class="st-panel-head">
            <h3>Existing Sections &amp; Menu Order</h3>
          </div>
          <div class="st-panel-body st-stack">
            {sorted.map((section, idx) => {
              const count = entries.filter(item => item.sectionSlug === section.slug).length;
              return (
                <div key={section.path} class="st-section-row">
                  <div class="st-section-order-btns">
                    <button type="button" class="st-icon-btn" disabled={idx === 0} onClick={() => void swapOrder(idx, -1)} title="Move up">
                      <UpIcon size={14} />
                    </button>
                    <button type="button" class="st-icon-btn" disabled={idx === sorted.length - 1} onClick={() => void swapOrder(idx, 1)} title="Move down">
                      <DownIcon size={14} />
                    </button>
                  </div>
                  <div class="st-section-meta">
                    <div class="st-section-title-line">
                      <strong>{section.title}</strong>
                      <span class="st-crumb-path">/{section.slug}/</span>
                      <span class="pill">{section.type === 'general' ? 'Custom' : `Built-in (${section.type})`}</span>
                      <span class="st-muted">{count} {count === 1 ? 'entry' : 'entries'}</span>
                    </div>
                    {section.summary && <p class="st-muted">{section.summary}</p>}
                  </div>
                  <div class="st-section-controls">
                    <label class="st-checkbox-label">
                      <input
                        type="checkbox"
                        checked={section.published}
                        onChange={e => void onUpdateSection({ ...section, published: (e.currentTarget as HTMLInputElement).checked })}
                      />
                      <span>Published</span>
                    </label>
                    <label class="st-checkbox-label">
                      <input
                        type="checkbox"
                        checked={section.showInNavigation}
                        onChange={e => void onUpdateSection({ ...section, showInNavigation: (e.currentTarget as HTMLInputElement).checked })}
                      />
                      <span>In menu</span>
                    </label>
                    <button
                      type="button"
                      class="st-btn st-btn-sm"
                      onClick={() => onEditSectionOverview(section.slug)}
                    >
                      Edit page &amp; blocks
                    </button>
                    {section.type === 'general' && (
                      <button
                        type="button"
                        class="st-icon-btn st-danger-hover"
                        title="Delete custom section"
                        onClick={() => {
                          if (count > 0) {
                            window.alert(`Delete or move the ${count} entries inside "${section.title}" first.`);
                            return;
                          }
                          if (window.confirm(`Delete section "${section.title}"?`)) {
                            void onDeleteSection(section);
                          }
                        }}
                      >
                        <TrashIcon size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
