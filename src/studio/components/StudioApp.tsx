import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  defaultDarkTheme,
  defaultLightTheme,
  themeStorageKey,
} from '../../lib/themes';
import {
  clearGitHubToken,
  getSavedGitHubConfig,
  getSavedGitHubToken,
  GitHubStudioAdapter,
  saveGitHubConfig,
  saveGitHubToken,
  verifyGitHubToken,
  type GitHubConfig,
} from '../adapters/github-adapter';
import { LocalStudioAdapter, probeLocalStudio } from '../adapters/local-adapter';
import type { StudioAdapter, UploadOptions } from '../adapters/storage';
import {
  buildEntryFilePath,
  createBlankEntry,
  serializeAboutDoc,
  serializeEntryDoc,
  serializeSectionDoc,
  serializeSiteJson,
  slugifyText,
} from '../doc-codec';
import type {
  EntryKind,
  PendingChangeSummary,
  StudioAboutDoc,
  StudioEntryDoc,
  StudioMediaAsset,
  StudioSectionDoc,
  StudioSiteData,
  StudioWorkspace,
  ValidationResult,
} from '../types';
import { formatBytes, maybeOptimizeImage } from '../utils/image-optimize';
import { EntryEditor } from './EntryEditor';
import {
  CloudIcon,
  ExternalIcon,
  FileIcon,
  FolderIcon,
  ImageIcon,
  MenuIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
} from './Icons';
import { LivePreview } from './LivePreview';
import { MediaDrawer, type MediaPickerFilter } from './MediaDrawer';
import { PublishModal } from './PublishModal';
import { SectionsManager } from './SectionsManager';
import { SiteSettingsEditor } from './SiteSettingsEditor';

type ActiveRoute =
  | { type: 'site' }
  | { type: 'about' }
  | { type: 'sections' }
  | { type: 'section'; slug: string }
  | { type: 'entry'; path: string };

interface ToastMsg {
  id: number;
  text: string;
  tone: 'info' | 'ok' | 'error';
}

export function StudioApp() {
  const [bootState, setBootState] = useState<'probing' | 'auth' | 'loading' | 'ready' | 'error'>('probing');
  const [bootError, setBootError] = useState('');
  const [adapter, setAdapter] = useState<StudioAdapter | null>(null);
  const [workspace, setWorkspace] = useState<StudioWorkspace | null>(null);
  const [route, setRoute] = useState<ActiveRoute>({ type: 'site' });
  const [dirtyPaths, setDirtyPaths] = useState<Set<string>>(new Set());
  const [pendingChanges, setPendingChanges] = useState<PendingChangeSummary[]>([]);
  const [saving, setSaving] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showPreview, setShowPreview] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1180 : true,
  );
  const [search, setSearch] = useState('');
  const [iframeKey, setIframeKey] = useState(0);
  const [optimizePhotos, setOptimizePhotos] = useState(true);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'light';
    const explicit = document.documentElement.dataset.theme;
    if (explicit?.startsWith('dark')) return 'dark';
    if (explicit?.startsWith('light')) return 'light';
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  // Media drawer & picker state
  const [mediaOpen, setMediaOpen] = useState(false);
  const [mediaPickerFilter, setMediaPickerFilter] = useState<MediaPickerFilter | undefined>(undefined);
  const mediaCallbackRef = useRef<((assets: StudioMediaAsset[]) => void) | null>(null);

  // Publish modal state
  const [publishOpen, setPublishOpen] = useState(false);
  const [validation, setValidation] = useState<ValidationResult | null>(null);

  // Toasts
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const pushToast = useCallback((text: string, tone: ToastMsg['tone'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4200);
  }, []);

  // GitHub auth form state
  const [ghConfig, setGhConfig] = useState<GitHubConfig>(() => getSavedGitHubConfig());
  const [ghToken, setGhToken] = useState('');
  const [ghRemember, setGhRemember] = useState(true);
  const [ghAuthBusy, setGhAuthBusy] = useState(false);
  const [ghAuthError, setGhAuthError] = useState('');

  const hydrateAdapter = useCallback(
    async (activeAdapter: StudioAdapter, preserveRoute = false) => {
      setBootState('loading');
      setBootError('');
      try {
        const ws = await activeAdapter.loadWorkspace();
        const changes = await activeAdapter.getPendingChanges();
        setAdapter(activeAdapter);
        setWorkspace(ws);
        setPendingChanges(changes);
        if (!preserveRoute) {
          const firstEducation = ws.entries.find(e => e.kind === 'education');
          const firstEntry = firstEducation || ws.entries[0];
          if (firstEntry) setRoute({ type: 'entry', path: firstEntry.path });
          else setRoute({ type: 'site' });
        }
        setBootState('ready');
      } catch (err) {
        setBootError(err instanceof Error ? err.message : String(err));
        setBootState('error');
      }
    },
    [],
  );

  // Auto-detect Local vs Online GitHub Mode
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const localStatus = await probeLocalStudio();
      if (cancelled) return;
      if (localStatus) {
        const localAdapter = new LocalStudioAdapter(localStatus);
        await hydrateAdapter(localAdapter);
        return;
      }
      // Static GitHub Pages mode
      const savedToken = getSavedGitHubToken();
      const savedConfig = getSavedGitHubConfig();
      if (savedToken) {
        try {
          const user = await verifyGitHubToken(savedToken, savedConfig);
          if (cancelled) return;
          const ghAdapter = new GitHubStudioAdapter(savedToken, savedConfig, user.login);
          await hydrateAdapter(ghAdapter);
          return;
        } catch {
          clearGitHubToken();
        }
      }
      if (!cancelled) setBootState('auth');
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrateAdapter]);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    const val = next === 'dark' ? defaultDarkTheme : defaultLightTheme;
    document.documentElement.dataset.theme = val;
    try {
      localStorage.setItem(themeStorageKey, val);
    } catch {
      // ignore
    }
  };

  // Keep split preview out of the way when resizing down from desktop to tablet/mobile
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1120px)');
    const onResize = (event: MediaQueryListEvent) => {
      if (event.matches) setShowPreview(false);
    };
    mq.addEventListener('change', onResize);
    return () => mq.removeEventListener('change', onResize);
  }, []);

  const handleGitHubConnect = async (e: Event) => {
    e.preventDefault();
    setGhAuthError('');
    if (!ghToken.trim()) {
      setGhAuthError('Paste your GitHub Fine-Grained Personal Access Token.');
      return;
    }
    setGhAuthBusy(true);
    try {
      const cleanConfig: GitHubConfig = {
        owner: ghConfig.owner.trim() || 'abu-dojana',
        name: ghConfig.name.trim() || 'abu-dojana.github.io',
        branch: ghConfig.branch.trim() || 'main',
        siteUrl: ghConfig.siteUrl.trim() || 'https://abu-dojana.github.io',
      };
      const user = await verifyGitHubToken(ghToken, cleanConfig);
      saveGitHubConfig(cleanConfig);
      saveGitHubToken(ghToken.trim(), ghRemember);
      const ghAdapter = new GitHubStudioAdapter(ghToken.trim(), cleanConfig, user.login);
      await hydrateAdapter(ghAdapter);
      pushToast(`Connected as @${user.login}`, 'ok');
    } catch (err) {
      setGhAuthError(err instanceof Error ? err.message : String(err));
    } finally {
      setGhAuthBusy(false);
    }
  };

  const handleSignOut = () => {
    clearGitHubToken();
    setAdapter(null);
    setWorkspace(null);
    setGhToken('');
    setBootState('auth');
  };

  const markDirty = (path: string) => {
    setDirtyPaths(prev => {
      const next = new Set(prev);
      next.add(path);
      return next;
    });
  };

  const clearDirty = (path: string) => {
    setDirtyPaths(prev => {
      const next = new Set(prev);
      next.delete(path);
      return next;
    });
  };

  const refreshPending = useCallback(async () => {
    if (!adapter) return;
    setPendingChanges(await adapter.getPendingChanges());
  }, [adapter]);

  const resolvePreviewUrl = useCallback(
    (url: string) => (adapter?.getPreviewUrlForAsset ? adapter.getPreviewUrlForAsset(url) : url),
    [adapter],
  );

  const handleSaveCurrent = useCallback(async () => {
    if (!adapter || !workspace) return;
    setSaving(true);
    try {
      if (route.type === 'site') {
        await adapter.saveTextFile('content/site.json', serializeSiteJson(workspace.site), 'Profile & Site Settings');
        clearDirty('content/site.json');
      } else if (route.type === 'about') {
        await adapter.saveTextFile('content/about.md', serializeAboutDoc(workspace.about), 'About Page');
        clearDirty('content/about.md');
      } else if (route.type === 'section') {
        const sec = workspace.sections.find(s => s.slug === route.slug);
        if (sec) {
          await adapter.saveTextFile(sec.path, serializeSectionDoc(sec), `Section: ${sec.title}`);
          clearDirty(sec.path);
        }
      } else if (route.type === 'entry') {
        const entry = workspace.entries.find(e => e.path === route.path);
        if (entry) {
          // If custom item moved to another section folder, keep path clean
          let nextPath = entry.path;
          let oldPath: string | undefined;
          if (entry.kind === 'item') {
            const desiredPrefix = `content/${entry.sectionSlug}/`;
            if (!entry.path.startsWith('content/items/') && !entry.path.startsWith(desiredPrefix)) {
              oldPath = entry.path;
              nextPath = buildEntryFilePath('item', entry.sectionSlug, entry.slug || slugifyText(entry.title));
            }
          }
          const updatedEntry = nextPath !== entry.path ? { ...entry, path: nextPath } : entry;
          await adapter.saveTextFile(nextPath, serializeEntryDoc(updatedEntry), `${updatedEntry.title}`, oldPath);
          if (oldPath) {
            setWorkspace(prev =>
              prev
                ? { ...prev, entries: prev.entries.map(e => (e.path === oldPath ? updatedEntry : e)) }
                : prev,
            );
            setRoute({ type: 'entry', path: nextPath });
            clearDirty(oldPath);
          }
          clearDirty(nextPath);
        }
      }
      setIframeKey(k => k + 1);
      await refreshPending();
      pushToast(
        adapter.mode === 'local' ? 'Saved to disk — live preview updated' : 'Draft saved — click Publish when ready',
        'ok',
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  }, [adapter, workspace, route, refreshPending, pushToast]);

  // Ctrl+S / Cmd+S shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSaveCurrent();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSaveCurrent]);

  const handleUploadFiles = useCallback(
    async (files: FileList | File[], opts: UploadOptions = {}): Promise<StudioMediaAsset[]> => {
      if (!adapter) return [];
      const arr = Array.from(files);
      const uploaded: StudioMediaAsset[] = [];
      let totalSaved = 0;
      for (const rawFile of arr) {
        if (rawFile.size > 20 * 1024 * 1024) {
          pushToast(`"${rawFile.name}" is ${formatBytes(rawFile.size)} (large files may slow down Git).`, 'info');
        }
        const { file, savedBytes } = await maybeOptimizeImage(rawFile, { enabled: optimizePhotos });
        totalSaved += savedBytes;
        try {
          const asset = await adapter.uploadMedia(file, opts);
          uploaded.push(asset);
        } catch (err) {
          pushToast(`Failed to upload ${rawFile.name}: ${err instanceof Error ? err.message : String(err)}`, 'error');
        }
      }
      if (uploaded.length > 0) {
        setWorkspace(prev => (prev ? { ...prev, media: [...uploaded, ...prev.media] } : prev));
        await refreshPending();
        const savedNote = totalSaved > 10 * 1024 ? ` (saved ${formatBytes(totalSaved)})` : '';
        pushToast(`Uploaded ${uploaded.length} file${uploaded.length === 1 ? '' : 's'}${savedNote}`, 'ok');
      }
      return uploaded;
    },
    [adapter, optimizePhotos, refreshPending, pushToast],
  );

  const handleDeleteMedia = useCallback(
    async (asset: StudioMediaAsset) => {
      if (!adapter) return;
      await adapter.deleteFile(asset.path, `Delete ${asset.name}`, 'media');
      setWorkspace(prev =>
        prev ? { ...prev, media: prev.media.filter(m => m.path !== asset.path) } : prev,
      );
      await refreshPending();
      pushToast(`Removed ${asset.name}`, 'info');
    },
    [adapter, refreshPending, pushToast],
  );

  const openMediaPicker = useCallback(
    (filter: MediaPickerFilter, onSelect: (assets: StudioMediaAsset[]) => void) => {
      mediaCallbackRef.current = onSelect;
      setMediaPickerFilter(filter);
      setMediaOpen(true);
    },
    [],
  );

  const openMediaLibrary = () => {
    mediaCallbackRef.current = null;
    setMediaPickerFilter({ accept: 'all', title: 'Media Library' });
    setMediaOpen(true);
  };

  const handleCreateEntry = async (section: StudioSectionDoc) => {
    if (!adapter || !workspace) return;
    const promptLabel =
      section.type === 'education'
        ? 'Degree / Qualification name (e.g. M.Sc. in Computer Science):'
        : section.type === 'experience'
          ? 'Role / Job title:'
          : `New entry title for ${section.title}:`;
    const title = window.prompt(promptLabel);
    if (!title || !title.trim()) return;

    const kind: EntryKind =
      section.type === 'projects'
        ? 'project'
        : section.type === 'experience'
          ? 'experience'
          : section.type === 'education'
            ? 'education'
            : 'item';
    const existing = new Set(workspace.entries.map(e => e.path));
    const fresh = createBlankEntry(kind, section.slug, title.trim(), existing);
    await adapter.saveTextFile(fresh.path, serializeEntryDoc(fresh), `New: ${fresh.title}`);
    setWorkspace(prev => (prev ? { ...prev, entries: [fresh, ...prev.entries] } : prev));
    setRoute({ type: 'entry', path: fresh.path });
    setSidebarOpen(false);
    await refreshPending();
    pushToast(`Created "${fresh.title}"`, 'ok');
  };

  const handleDeleteEntry = async (entry: StudioEntryDoc) => {
    if (!adapter || !workspace) return;
    await adapter.deleteFile(entry.path, `Delete ${entry.title}`, 'content');
    const remaining = workspace.entries.filter(e => e.path !== entry.path);
    setWorkspace({ ...workspace, entries: remaining });
    clearDirty(entry.path);
    setRoute(remaining[0] ? { type: 'entry', path: remaining[0].path } : { type: 'site' });
    await refreshPending();
    pushToast(`Deleted "${entry.title}"`, 'info');
  };

  const handleCreateSection = async (title: string, slug: string, summary: string) => {
    if (!adapter || !workspace) return;
    const maxOrder = workspace.sections.reduce((acc, s) => Math.max(acc, s.order), 0);
    const fresh: StudioSectionDoc = {
      path: `content/sections/${slug}.md`,
      slug,
      title,
      type: 'general',
      summary,
      published: true,
      showInNavigation: true,
      navigationLabel: '',
      order: maxOrder + 1,
      blocks: [],
      body: '',
    };
    await adapter.saveTextFile(fresh.path, serializeSectionDoc(fresh), `New section: ${title}`);
    setWorkspace({ ...workspace, sections: [...workspace.sections, fresh] });
    setRoute({ type: 'section', slug });
    await refreshPending();
    pushToast(`Created section "${title}" (/${slug}/)`, 'ok');
  };

  const handleSaveSectionDirect = async (sec: StudioSectionDoc) => {
    if (!adapter || !workspace) return;
    await adapter.saveTextFile(sec.path, serializeSectionDoc(sec), `Section: ${sec.title}`);
    setWorkspace(prev =>
      prev
        ? { ...prev, sections: prev.sections.map(s => (s.path === sec.path ? sec : s)) }
        : prev,
    );
    clearDirty(sec.path);
    await refreshPending();
  };

  const handleDeleteSection = async (sec: StudioSectionDoc) => {
    if (!adapter || !workspace) return;
    await adapter.deleteFile(sec.path, `Delete section ${sec.title}`, 'content');
    setWorkspace({ ...workspace, sections: workspace.sections.filter(s => s.path !== sec.path) });
    await refreshPending();
    pushToast(`Deleted section "${sec.title}"`, 'info');
  };

  const openPublishModal = async () => {
    if (!adapter || !workspace) return;
    // Automatically save currently open dirty document so nothing is missed!
    if (dirtyPaths.size > 0) {
      await handleSaveCurrent();
    }
    const changes = await adapter.getPendingChanges();
    setPendingChanges(changes);
    const val = await adapter.validate(workspace);
    setValidation(val);
    setPublishOpen(true);
  };

  const handlePublish = async (commitMessage: string) => {
    if (!adapter || !workspace) throw new Error('Studio not ready');
    const res = await adapter.publish(commitMessage, workspace);
    setPendingChanges([]);
    if (adapter.mode === 'github') {
      // Clear pending badges on uploaded media
      setWorkspace(prev =>
        prev ? { ...prev, media: prev.media.map(m => ({ ...m, pending: false })) } : prev,
      );
    }
    return res;
  };

  const handleDiscardAll = async () => {
    if (!adapter?.discardPendingChanges) return;
    await adapter.discardPendingChanges();
    await hydrateAdapter(adapter, true);
    setDirtyPaths(new Set());
    pushToast('Discarded browser drafts and reloaded from GitHub', 'info');
  };

  // Filtered sidebar sections + entries
  const sortedSections = useMemo(() => {
    if (!workspace) return [];
    return [...workspace.sections].sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  }, [workspace]);

  const query = search.trim().toLowerCase();

  // Compute active target & live path
  const activeEditorTarget = useMemo(() => {
    if (!workspace) return null;
    if (route.type === 'about') {
      return {
        target: { kind: 'about' as const, doc: workspace.about },
        livePath: '/about/',
        dirty: dirtyPaths.has('content/about.md'),
      };
    }
    if (route.type === 'section') {
      const sec = workspace.sections.find(s => s.slug === route.slug);
      if (!sec) return null;
      return {
        target: { kind: 'section' as const, doc: sec },
        livePath: `/${sec.slug}/`,
        dirty: dirtyPaths.has(sec.path),
      };
    }
    if (route.type === 'entry') {
      const entry = workspace.entries.find(e => e.path === route.path);
      if (!entry) return null;
      const sec = workspace.sections.find(s => s.slug === entry.sectionSlug);
      return {
        target: { kind: 'entry' as const, doc: entry, sectionTitle: sec?.title || entry.sectionSlug },
        livePath: `/${entry.sectionSlug}/${entry.slug}/`,
        dirty: dirtyPaths.has(entry.path),
      };
    }
    return null;
  }, [workspace, route, dirtyPaths]);

  if (bootState === 'probing' || bootState === 'loading') {
    return (
      <div class="st-center-screen">
        <div class="st-boot-card">
          <p class="eyebrow">Portfolio Studio</p>
          <h1>{bootState === 'probing' ? 'Detecting workspace...' : 'Loading your portfolio...'}</h1>
          <p class="st-muted">Preparing sections, content blocks, and media library.</p>
        </div>
      </div>
    );
  }

  if (bootState === 'error') {
    return (
      <div class="st-center-screen">
        <div class="st-boot-card">
          <p class="eyebrow">Portfolio Studio</p>
          <h1>Could not load workspace</h1>
          <p class="st-error-text">{bootError}</p>
          <div class="st-row-gap">
            <button type="button" class="st-btn st-btn-primary" onClick={() => window.location.reload()}>
              Retry
            </button>
            {adapter?.mode === 'github' && (
              <button type="button" class="st-btn" onClick={handleSignOut}>
                Switch GitHub token
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (bootState === 'auth') {
    return (
      <div class="st-center-screen">
        <div class="st-auth-card">
          <div class="st-auth-top">
            <p class="eyebrow">Portfolio Studio · Online Mode</p>
            <h1>Sign in with GitHub</h1>
            <p class="st-muted">
              Edit your portfolio, upload certificate copies and photos, and publish straight from any browser or phone—100% free on GitHub Pages.
            </p>
          </div>

          <ol class="st-auth-steps">
            <li>
              Open{' '}
              <a
                href="https://github.com/settings/personal-access-tokens/new"
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub Fine-Grained Tokens ↗
              </a>
            </li>
            <li>
              Under <strong>Repository access</strong>, pick <em>Only select repositories</em> →{' '}
              <code>{ghConfig.owner}/{ghConfig.name}</code>.
            </li>
            <li>
              Under <strong>Repository permissions</strong>, set <strong>Contents</strong> to{' '}
              <em>Read and write</em> (and <strong>Actions</strong> to <em>Read-only</em>), generate the token, and paste it below.
            </li>
          </ol>

          <form class="st-stack" onSubmit={handleGitHubConnect}>
            <label class="st-field">
              <span>GitHub Fine-Grained Token</span>
              <input
                type="password"
                autocomplete="current-password"
                value={ghToken}
                placeholder="github_pat_..."
                onInput={e => setGhToken((e.currentTarget as HTMLInputElement).value)}
              />
            </label>

            <details class="st-auth-advanced">
              <summary>Repository settings ({ghConfig.owner}/{ghConfig.name} · {ghConfig.branch})</summary>
              <div class="st-grid-3">
                <label class="st-field">
                  <span>Owner</span>
                  <input
                    type="text"
                    value={ghConfig.owner}
                    onInput={e => setGhConfig({ ...ghConfig, owner: (e.currentTarget as HTMLInputElement).value })}
                  />
                </label>
                <label class="st-field">
                  <span>Repository</span>
                  <input
                    type="text"
                    value={ghConfig.name}
                    onInput={e => setGhConfig({ ...ghConfig, name: (e.currentTarget as HTMLInputElement).value })}
                  />
                </label>
                <label class="st-field">
                  <span>Branch</span>
                  <input
                    type="text"
                    value={ghConfig.branch}
                    onInput={e => setGhConfig({ ...ghConfig, branch: (e.currentTarget as HTMLInputElement).value })}
                  />
                </label>
              </div>
            </details>

            <label class="st-checkbox-label">
              <input
                type="checkbox"
                checked={ghRemember}
                onChange={e => setGhRemember((e.currentTarget as HTMLInputElement).checked)}
              />
              <span>Remember token on this device</span>
            </label>

            {ghAuthError && <p class="st-error-text">{ghAuthError}</p>}

            <div class="st-row-gap">
              <button type="submit" class="st-btn st-btn-primary" disabled={ghAuthBusy}>
                {ghAuthBusy ? 'Connecting...' : 'Open Portfolio Studio'}
              </button>
              <a class="st-btn" href="/">Back to Website</a>
            </div>
          </form>

          <p class="st-auth-note">
            Your token stays strictly in this browser and talks directly to <code>api.github.com</code>. On your own PC, run{' '}
            <code>npm run studio</code> to edit locally with zero token needed.
          </p>
        </div>
      </div>
    );
  }

  if (!workspace || !adapter) return null;

  return (
    <div class="st-app">
      <header class="st-topbar">
        <div class="st-topbar-left">
          <button
            type="button"
            class="st-icon-btn st-mobile-only"
            onClick={() => setSidebarOpen(v => !v)}
            aria-label="Toggle navigation sidebar"
          >
            <MenuIcon />
          </button>
          <span class="st-brand">
            <strong>Portfolio Studio</strong>
            <span class={`st-mode-badge ${adapter.mode === 'local' ? 'is-local' : 'is-gh'}`}>
              ● {adapter.label}
            </span>
          </span>
        </div>

        <div class="st-topbar-right">
          <button type="button" class="st-btn st-btn-sm" onClick={openMediaLibrary} title="Media Library">
            <ImageIcon size={14} /> <span class="st-hide-xs">Media</span> <span class="st-hide-sm">({workspace.media.length})</span>
          </button>
          <button
            type="button"
            class="st-btn st-btn-sm"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme'}
            aria-label={theme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme'}
          >
            {theme === 'dark' ? '☀' : '☾'} <span class="st-hide-sm">{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
          <a class="st-btn st-btn-sm st-hide-sm" href="/" target="_blank" rel="noopener noreferrer">
            Site <ExternalIcon size={13} />
          </a>
          <button
            type="button"
            class={`st-btn st-btn-sm ${pendingChanges.length > 0 || dirtyPaths.size > 0 ? 'st-btn-primary' : ''}`}
            onClick={() => void openPublishModal()}
          >
            <CloudIcon size={14} /> Publish
            {(pendingChanges.length > 0 || dirtyPaths.size > 0) && (
              <span class="st-count-pill">{Math.max(pendingChanges.length, dirtyPaths.size)}</span>
            )}
          </button>
          {adapter.mode === 'github' && (
            <button type="button" class="st-btn st-btn-sm st-hide-sm" onClick={handleSignOut}>
              Sign out
            </button>
          )}
        </div>
      </header>

      <div class={`st-workspace ${showPreview && activeEditorTarget ? 'with-preview' : ''}`}>
        {sidebarOpen && <div class="st-sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}
        <aside class={`st-sidebar ${sidebarOpen ? 'is-open' : ''}`} aria-label="Portfolio sections and entries">
          <div class="st-sidebar-search">
            <SearchIcon size={14} />
            <input
              type="search"
              value={search}
              placeholder="Jump to entry or section..."
              onInput={e => setSearch((e.currentTarget as HTMLInputElement).value)}
            />
          </div>

          <div class="st-sidebar-scroll">
            <div class="st-nav-group">
              <p class="st-nav-label">Site &amp; Structure</p>
              <button
                type="button"
                class={`st-nav-item ${route.type === 'site' ? 'is-active' : ''}`}
                onClick={() => { setRoute({ type: 'site' }); setSidebarOpen(false); }}
              >
                <SettingsIcon size={15} />
                <span>Profile &amp; Site Settings</span>
                {dirtyPaths.has('content/site.json') && <span class="st-dot" />}
              </button>
              <button
                type="button"
                class={`st-nav-item ${route.type === 'about' ? 'is-active' : ''}`}
                onClick={() => { setRoute({ type: 'about' }); setSidebarOpen(false); }}
              >
                <FileIcon size={15} />
                <span>About Page</span>
                {dirtyPaths.has('content/about.md') && <span class="st-dot" />}
              </button>
              <button
                type="button"
                class={`st-nav-item ${route.type === 'sections' ? 'is-active' : ''}`}
                onClick={() => { setRoute({ type: 'sections' }); setSidebarOpen(false); }}
              >
                <FolderIcon size={15} />
                <span>Sections &amp; Menu Tabs</span>
              </button>
            </div>

            {sortedSections.map(section => {
              const secEntries = workspace.entries.filter(e => e.sectionSlug === section.slug);
              const matchedEntries = query
                ? secEntries.filter(
                    e =>
                      e.title.toLowerCase().includes(query) ||
                      e.institution.toLowerCase().includes(query) ||
                      e.organization.toLowerCase().includes(query),
                  )
                : secEntries;
              const secTitleMatches = !query || section.title.toLowerCase().includes(query);
              if (query && !secTitleMatches && matchedEntries.length === 0) return null;

              const isOverviewActive = route.type === 'section' && route.slug === section.slug;
              return (
                <div key={section.path} class="st-nav-group">
                  <div class="st-nav-section-head">
                    <button
                      type="button"
                      class={`st-nav-section-title ${isOverviewActive ? 'is-active' : ''}`}
                      onClick={() => { setRoute({ type: 'section', slug: section.slug }); setSidebarOpen(false); }}
                      title={`Edit ${section.title} overview & blocks`}
                    >
                      <span>{section.title}</span>
                      {!section.published && <span class="st-draft-tag">Hidden</span>}
                    </button>
                    {section.type !== 'skills' && (
                      <button
                        type="button"
                        class="st-icon-btn st-add-mini"
                        title={`Add new entry to ${section.title}`}
                        aria-label={`Add new entry to ${section.title}`}
                        onClick={() => void handleCreateEntry(section)}
                      >
                        <PlusIcon size={13} />
                      </button>
                    )}
                  </div>

                  {section.type === 'skills' ? (
                    <button
                      type="button"
                      class="st-nav-sub-hint"
                      onClick={() => { setRoute({ type: 'site' }); setSidebarOpen(false); }}
                    >
                      Edit skills in Profile Settings →
                    </button>
                  ) : matchedEntries.length === 0 ? (
                    <button
                      type="button"
                      class="st-nav-sub-hint"
                      onClick={() => void handleCreateEntry(section)}
                    >
                      + Add first entry
                    </button>
                  ) : (
                    matchedEntries.map(entry => {
                      const active = route.type === 'entry' && route.path === entry.path;
                      return (
                        <button
                          key={entry.path}
                          type="button"
                          class={`st-nav-item st-nav-entry ${active ? 'is-active' : ''}`}
                          onClick={() => { setRoute({ type: 'entry', path: entry.path }); setSidebarOpen(false); }}
                        >
                          <span class="st-nav-entry-title">{entry.title || 'Untitled'}</span>
                          {entry.blocks.length > 0 && (
                            <span class="st-mini-badge" title={`${entry.blocks.length} content blocks`}>
                              {entry.blocks.length}
                            </span>
                          )}
                          {!entry.published && <span class="st-draft-tag">Draft</span>}
                          {dirtyPaths.has(entry.path) && <span class="st-dot" />}
                        </button>
                      );
                    })
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        <main class="st-main">
          {route.type === 'site' && (
            <SiteSettingsEditor
              site={workspace.site}
              dirty={dirtyPaths.has('content/site.json')}
              saving={saving}
              resolvePreviewUrl={resolvePreviewUrl}
              onChange={(nextSite: StudioSiteData) => {
                setWorkspace({ ...workspace, site: nextSite });
                markDirty('content/site.json');
              }}
              onSave={handleSaveCurrent}
              onUploadFiles={handleUploadFiles}
              onOpenMediaPicker={openMediaPicker}
            />
          )}

          {route.type === 'sections' && (
            <SectionsManager
              sections={workspace.sections}
              entries={workspace.entries}
              onCreateSection={handleCreateSection}
              onUpdateSection={handleSaveSectionDirect}
              onDeleteSection={handleDeleteSection}
              onEditSectionOverview={slug => setRoute({ type: 'section', slug })}
            />
          )}

          {activeEditorTarget && (
            <EntryEditor
              key={activeEditorTarget.target.doc.path}
              target={activeEditorTarget.target}
              sections={workspace.sections}
              dirty={activeEditorTarget.dirty}
              saving={saving}
              showPreview={showPreview}
              resolvePreviewUrl={resolvePreviewUrl}
              onTogglePreview={() => setShowPreview(v => !v)}
              onUpdateEntry={(nextEntry: StudioEntryDoc) => {
                setWorkspace({
                  ...workspace,
                  entries: workspace.entries.map(e => (e.path === nextEntry.path ? nextEntry : e)),
                });
                markDirty(nextEntry.path);
              }}
              onUpdateSection={(nextSec: StudioSectionDoc) => {
                setWorkspace({
                  ...workspace,
                  sections: workspace.sections.map(s => (s.path === nextSec.path ? nextSec : s)),
                });
                markDirty(nextSec.path);
              }}
              onUpdateAbout={(nextAbout: StudioAboutDoc) => {
                setWorkspace({ ...workspace, about: nextAbout });
                markDirty('content/about.md');
              }}
              onSave={handleSaveCurrent}
              onDelete={
                activeEditorTarget.target.kind === 'entry'
                  ? (() => {
                      const entryDoc = activeEditorTarget.target.doc;
                      return () => handleDeleteEntry(entryDoc);
                    })()
                  : undefined
              }
              onUploadFiles={handleUploadFiles}
              onOpenMediaPicker={openMediaPicker}
            />
          )}
        </main>

        {showPreview && activeEditorTarget && (
          <LivePreview
            mode={adapter.mode}
            target={activeEditorTarget.target}
            livePath={activeEditorTarget.livePath}
            iframeKey={iframeKey}
            resolvePreviewUrl={resolvePreviewUrl}
            onClose={() => setShowPreview(false)}
          />
        )}
      </div>

      <MediaDrawer
        open={mediaOpen}
        media={workspace.media}
        filter={mediaPickerFilter}
        optimizePhotos={optimizePhotos}
        onToggleOptimize={setOptimizePhotos}
        resolvePreviewUrl={resolvePreviewUrl}
        onUploadFiles={handleUploadFiles}
        onDeleteMedia={handleDeleteMedia}
        onSelect={mediaCallbackRef.current || undefined}
        onClose={() => {
          setMediaOpen(false);
          mediaCallbackRef.current = null;
        }}
      />

      <PublishModal
        open={publishOpen}
        mode={adapter.mode}
        siteUrl={workspace.repo.siteUrl}
        changes={pendingChanges}
        validation={validation}
        onPublish={handlePublish}
        onDiscardAll={adapter.mode === 'github' ? handleDiscardAll : undefined}
        onPollDeploy={adapter.getLatestDeployStatus ? () => adapter.getLatestDeployStatus!() : undefined}
        onClose={() => setPublishOpen(false)}
      />

      {toasts.length > 0 && (
        <div class="st-toasts" aria-live="polite">
          {toasts.map(t => (
            <div key={t.id} class={`st-toast st-toast--${t.tone}`}>
              {t.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
