import type { StudioMediaAsset, StudioSiteData } from '../types';
import { ImageIcon, SaveIcon, TrashIcon, UploadIcon } from './Icons';
import type { MediaPickerFilter } from './MediaDrawer';

interface SiteSettingsEditorProps {
  site: StudioSiteData;
  dirty: boolean;
  saving: boolean;
  resolvePreviewUrl: (url: string) => string;
  onChange: (next: StudioSiteData) => void;
  onSave: () => Promise<void>;
  onUploadFiles: (files: FileList | File[], opts: { target?: 'images' | 'files'; folder?: string }) => Promise<StudioMediaAsset[]>;
  onOpenMediaPicker: (filter: MediaPickerFilter, onSelect: (assets: StudioMediaAsset[]) => void) => void;
}

export function SiteSettingsEditor({
  site,
  dirty,
  saving,
  resolvePreviewUrl,
  onChange,
  onSave,
  onUploadFiles,
  onOpenMediaPicker,
}: SiteSettingsEditorProps) {
  return (
    <div class="st-editor-shell">
      <header class="st-editor-topbar">
        <div class="st-editor-crumb">
          <span class="st-crumb-tag">Profile &amp; Site Settings</span>
          <span class="st-crumb-path">content/site.json</span>
        </div>
        <button
          type="button"
          class={`st-btn st-btn-sm ${dirty ? 'st-btn-primary' : ''}`}
          disabled={saving}
          onClick={() => void onSave()}
        >
          <SaveIcon size={14} /> {saving ? 'Saving...' : dirty ? 'Save settings' : 'Saved ✓'}
        </button>
      </header>

      <div class="st-editor-scroll">
        <section class="st-panel">
          <div class="st-panel-head"><h3>Identity &amp; Profile (Homepage &amp; CV)</h3></div>
          <div class="st-panel-body st-stack">
            <div class="st-avatar-row">
              {site.avatar ? (
                <img class="st-avatar-preview" src={resolvePreviewUrl(site.avatar)} alt={site.name || 'Profile'} />
              ) : (
                <div class="st-avatar-placeholder">{(site.name || site.siteTitle || 'A')[0]}</div>
              )}
              <div class="st-row-gap">
                <label class="st-btn st-btn-sm st-btn-primary">
                  <UploadIcon size={14} /> Upload photo
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={async e => {
                      const file = (e.currentTarget as HTMLInputElement).files?.[0];
                      if (!file) return;
                      const res = await onUploadFiles([file], { target: 'images', folder: 'profile' });
                      if (res[0]) onChange({ ...site, avatar: res[0].url });
                    }}
                  />
                </label>
                <button
                  type="button"
                  class="st-btn st-btn-sm"
                  onClick={() =>
                    onOpenMediaPicker({ accept: 'image', multiple: false, defaultFolder: 'profile', title: 'Select profile photo' }, assets => {
                      if (assets[0]) onChange({ ...site, avatar: assets[0].url });
                    })
                  }
                >
                  <ImageIcon size={14} /> Pick from Library
                </button>
                {site.avatar && (
                  <button type="button" class="st-btn st-btn-sm" onClick={() => onChange({ ...site, avatar: '' })}>
                    Remove
                  </button>
                )}
              </div>
            </div>

            <div class="st-grid-2">
              <label class="st-field">
                <span>Website title *</span>
                <input
                  type="text"
                  value={site.siteTitle}
                  onInput={e => onChange({ ...site, siteTitle: (e.currentTarget as HTMLInputElement).value })}
                />
              </label>
              <label class="st-field">
                <span>Full name</span>
                <input
                  type="text"
                  value={site.name}
                  onInput={e => onChange({ ...site, name: (e.currentTarget as HTMLInputElement).value })}
                />
              </label>
            </div>
            <label class="st-field">
              <span>Professional headline</span>
              <input
                type="text"
                value={site.headline}
                placeholder="e.g. Full Stack Development · Data Analyst"
                onInput={e => onChange({ ...site, headline: (e.currentTarget as HTMLInputElement).value })}
              />
            </label>
            <label class="st-field">
              <span>Professional bio / CV summary</span>
              <textarea
                class="st-textarea"
                rows={4}
                value={site.bio}
                placeholder="Short summary shown on your homepage sidebar and at the top of your CV..."
                onInput={e => onChange({ ...site, bio: (e.currentTarget as HTMLTextAreaElement).value })}
              />
            </label>
            <div class="st-grid-3">
              <label class="st-field">
                <span>Public email</span>
                <input
                  type="email"
                  value={site.email}
                  onInput={e => onChange({ ...site, email: (e.currentTarget as HTMLInputElement).value })}
                />
              </label>
              <label class="st-field">
                <span>Public phone (optional)</span>
                <input
                  type="text"
                  value={site.phone}
                  onInput={e => onChange({ ...site, phone: (e.currentTarget as HTMLInputElement).value })}
                />
              </label>
              <label class="st-field">
                <span>Location</span>
                <input
                  type="text"
                  value={site.location}
                  placeholder="Dhaka, Bangladesh"
                  onInput={e => onChange({ ...site, location: (e.currentTarget as HTMLInputElement).value })}
                />
              </label>
            </div>
          </div>
        </section>

        <section class="st-panel">
          <div class="st-panel-head"><h3>Profile Links</h3></div>
          <div class="st-panel-body st-stack">
            {site.links.map((link, idx) => (
              <div key={idx} class="st-inline-row">
                <input
                  type="text"
                  value={link.label}
                  placeholder="Label (GitHub, LinkedIn...)"
                  onInput={e => {
                    const links = [...site.links];
                    links[idx] = { ...link, label: (e.currentTarget as HTMLInputElement).value };
                    onChange({ ...site, links });
                  }}
                />
                <input
                  type="text"
                  value={link.url}
                  placeholder="https://..."
                  onInput={e => {
                    const links = [...site.links];
                    links[idx] = { ...link, url: (e.currentTarget as HTMLInputElement).value };
                    onChange({ ...site, links });
                  }}
                />
                <button
                  type="button"
                  class="st-icon-btn st-danger-hover"
                  onClick={() => onChange({ ...site, links: site.links.filter((_, i) => i !== idx) })}
                >
                  <TrashIcon size={14} />
                </button>
              </div>
            ))}
            <button
              type="button"
              class="st-btn st-btn-sm st-self-start"
              onClick={() => onChange({ ...site, links: [...site.links, { label: '', url: '' }] })}
            >
              + Add profile link
            </button>
          </div>
        </section>

        <section class="st-panel">
          <div class="st-panel-head"><h3>Skills by Category (Skills Page &amp; CV)</h3></div>
          <div class="st-panel-body st-stack">
            {site.skillGroups.map((group, idx) => (
              <div key={idx} class="st-subcard">
                <div class="st-inline-row">
                  <input
                    type="text"
                    value={group.category}
                    placeholder="Category (e.g. Languages, Frameworks, Tools)"
                    onInput={e => {
                      const skillGroups = [...site.skillGroups];
                      skillGroups[idx] = { ...group, category: (e.currentTarget as HTMLInputElement).value };
                      onChange({ ...site, skillGroups });
                    }}
                  />
                  <button
                    type="button"
                    class="st-icon-btn st-danger-hover"
                    onClick={() => onChange({ ...site, skillGroups: site.skillGroups.filter((_, i) => i !== idx) })}
                  >
                    <TrashIcon size={14} />
                  </button>
                </div>
                <input
                  type="text"
                  value={group.items.join(', ')}
                  placeholder="Skills separated by commas (e.g. TypeScript, Python, SQL, Astro)"
                  onInput={e => {
                    const skillGroups = [...site.skillGroups];
                    skillGroups[idx] = {
                      ...group,
                      items: (e.currentTarget as HTMLInputElement).value.split(',').map(s => s.trim()).filter(Boolean),
                    };
                    onChange({ ...site, skillGroups });
                  }}
                />
              </div>
            ))}
            <button
              type="button"
              class="st-btn st-btn-sm st-self-start"
              onClick={() => onChange({ ...site, skillGroups: [...site.skillGroups, { category: '', items: [] }] })}
            >
              + Add skill group
            </button>
          </div>
        </section>

        <section class="st-panel">
          <div class="st-panel-head"><h3>Homepage Hero &amp; Navigation</h3></div>
          <div class="st-panel-body st-stack">
            <div class="st-grid-2">
              <label class="st-field">
                <span>Homepage eyebrow label</span>
                <input
                  type="text"
                  value={site.homeEyebrow}
                  placeholder="Portfolio"
                  onInput={e => onChange({ ...site, homeEyebrow: (e.currentTarget as HTMLInputElement).value })}
                />
              </label>
              <label class="st-field">
                <span>Homepage main heading</span>
                <input
                  type="text"
                  value={site.homeTitle}
                  onInput={e => onChange({ ...site, homeTitle: (e.currentTarget as HTMLInputElement).value })}
                />
              </label>
            </div>
            <label class="st-field">
              <span>Homepage introduction</span>
              <textarea
                class="st-textarea"
                rows={3}
                value={site.homeDescription}
                onInput={e => onChange({ ...site, homeDescription: (e.currentTarget as HTMLTextAreaElement).value })}
              />
            </label>
            <label class="st-field">
              <span>Footer note (optional)</span>
              <input
                type="text"
                value={site.footerNote}
                onInput={e => onChange({ ...site, footerNote: (e.currentTarget as HTMLInputElement).value })}
              />
            </label>
            <div class="st-toggle-bar">
              <label class="st-pill-toggle">
                <input
                  type="checkbox"
                  checked={site.showCvInNavigation}
                  onChange={e => onChange({ ...site, showCvInNavigation: (e.currentTarget as HTMLInputElement).checked })}
                />
                <span>Show CV link in top navigation</span>
              </label>
              <label class="st-pill-toggle">
                <input
                  type="checkbox"
                  checked={site.noindex}
                  onChange={e => onChange({ ...site, noindex: (e.currentTarget as HTMLInputElement).checked })}
                />
                <span>Hide website from search engines (noindex)</span>
              </label>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
