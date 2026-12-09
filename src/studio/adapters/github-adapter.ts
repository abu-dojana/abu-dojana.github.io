import {
  parseAboutMarkdown,
  parseEntryMarkdown,
  parseSectionMarkdown,
  parseSiteJson,
  slugifyText,
  validateWorkspaceClient,
} from '../doc-codec';
import type {
  DeployRunStatus,
  PendingChangeSummary,
  PublishResult,
  StudioEntryDoc,
  StudioMediaAsset,
  StudioRepoInfo,
  StudioSectionDoc,
  StudioWorkspace,
  ValidationResult,
} from '../types';
import type { StudioAdapter, UploadOptions } from './storage';

const API_BASE = 'https://api.github.com';
const TOKEN_STORAGE_KEY = 'portfolio_studio_gh_token';
const CONFIG_STORAGE_KEY = 'portfolio_studio_gh_config';
const IDB_NAME = 'portfolio_studio_drafts_v1';
const IDB_STORE = 'staged_changes';

const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.svg']);
const AV_EXTS = new Set(['.mp4', '.webm', '.ogv', '.mp3', '.wav', '.ogg', '.m4a']);
const DOC_EXTS = new Set(['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.zip']);
const ALLOWED_EXTS = new Set([...IMAGE_EXTS, ...AV_EXTS, ...DOC_EXTS]);

export interface GitHubConfig {
  owner: string;
  name: string;
  branch: string;
  siteUrl: string;
}

export interface GitHubUserInfo {
  login: string;
  avatarUrl: string;
  canPush: boolean;
}

interface StagedRecord {
  path: string;
  action: 'upsert' | 'delete';
  kind: 'content' | 'media';
  label: string;
  textContent?: string;
  binaryBase64?: string;
  mimeType?: string;
  size?: number;
  url?: string;
  updatedAt: number;
}

export function getSavedGitHubConfig(): GitHubConfig {
  const defaults: GitHubConfig = {
    owner: 'abu-dojana',
    name: 'abu-dojana.github.io',
    branch: 'main',
    siteUrl: 'https://abu-dojana.github.io',
  };
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<GitHubConfig>;
    return {
      owner: parsed.owner || defaults.owner,
      name: parsed.name || defaults.name,
      branch: parsed.branch || defaults.branch,
      siteUrl: parsed.siteUrl || defaults.siteUrl,
    };
  } catch {
    return defaults;
  }
}

export function saveGitHubConfig(config: GitHubConfig): void {
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage failures
  }
}

export function getSavedGitHubToken(): string {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY) || localStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveGitHubToken(token: string, remember: boolean): void {
  try {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    if (!token) return;
    if (remember) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // ignore
  }
}

export function clearGitHubToken(): void {
  saveGitHubToken('', false);
}

function openDraftDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'path' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB unavailable'));
  });
}

async function idbGetAll(): Promise<StagedRecord[]> {
  try {
    const db = await openDraftDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => resolve((req.result as StagedRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

async function idbPut(record: StagedRecord): Promise<void> {
  const db = await openDraftDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbClear(): Promise<void> {
  try {
    const db = await openDraftDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBlobUrl(base64: string, mimeType = 'application/octet-stream'): string {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: mimeType }));
}

function decodeGitHubContentBase64(b64: string): string {
  const cleaned = b64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder('utf-8').decode(bytes);
}

function extOf(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx).toLowerCase() : '';
}

export async function verifyGitHubToken(token: string, config: GitHubConfig): Promise<GitHubUserInfo> {
  const headers = {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  const [userRes, repoRes] = await Promise.all([
    fetch(`${API_BASE}/user`, { headers }),
    fetch(`${API_BASE}/repos/${config.owner}/${config.name}`, { headers }),
  ]);

  if (!userRes.ok) {
    throw new Error('Invalid or expired GitHub token. Please check the token and try again.');
  }
  if (!repoRes.ok) {
    throw new Error(`Could not access ${config.owner}/${config.name}. Make sure the token has repository access.`);
  }

  const user = (await userRes.json()) as { login: string; avatar_url: string };
  const repo = (await repoRes.json()) as { permissions?: { push?: boolean } };
  const canPush = Boolean(repo.permissions?.push);
  if (!canPush) {
    throw new Error('This token has read-only access. Grant "Contents: Read and write" to publish edits.');
  }
  return { login: user.login, avatarUrl: user.avatar_url, canPush };
}

export class GitHubStudioAdapter implements StudioAdapter {
  readonly mode = 'github' as const;
  readonly label: string;
  private token: string;
  private repo: StudioRepoInfo;
  private baseCommitSha = '';
  private staged = new Map<string, StagedRecord>();
  private blobPreviewUrls = new Map<string, string>();
  private existingPaths = new Set<string>();

  constructor(token: string, config: GitHubConfig, username?: string) {
    this.token = token.trim();
    this.repo = { ...config };
    this.label = username ? `GitHub (@${username})` : `GitHub (${config.owner}/${config.name})`;
  }

  private async ghFetch<T>(endpoint: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers || {}),
      },
    });
    const data = (await res.json().catch(() => ({}))) as T & { message?: string };
    if (!res.ok) {
      throw new Error(data.message || `GitHub API error (${res.status})`);
    }
    return data;
  }

  private async hydrateStagedFromIdb(): Promise<void> {
    const records = await idbGetAll();
    this.staged.clear();
    for (const rec of records) {
      this.staged.set(rec.path, rec);
      if (rec.kind === 'media' && rec.action === 'upsert' && rec.binaryBase64 && rec.url) {
        if (!this.blobPreviewUrls.has(rec.url)) {
          this.blobPreviewUrls.set(rec.url, base64ToBlobUrl(rec.binaryBase64, rec.mimeType));
        }
      }
    }
  }

  async loadWorkspace(): Promise<StudioWorkspace> {
    await this.hydrateStagedFromIdb();

    const refData = await this.ghFetch<{ object: { sha: string } }>(
      `/repos/${this.repo.owner}/${this.repo.name}/git/ref/heads/${encodeURIComponent(this.repo.branch)}`,
    );
    this.baseCommitSha = refData.object.sha;

    const treeData = await this.ghFetch<{
      tree: Array<{ path: string; type: string; sha: string; size?: number }>;
    }>(`/repos/${this.repo.owner}/${this.repo.name}/git/trees/${this.baseCommitSha}?recursive=1`);

    this.existingPaths = new Set(treeData.tree.filter(t => t.type === 'blob').map(t => t.path));

    const contentBlobs = treeData.tree.filter(
      item =>
        item.type === 'blob' &&
        item.path.startsWith('content/') &&
        (item.path.endsWith('.md') || item.path.endsWith('.json')),
    );

    const fileMap = new Map<string, string>();
    // Fetch content blobs in parallel batches of 8
    const batchSize = 8;
    for (let i = 0; i < contentBlobs.length; i += batchSize) {
      const slice = contentBlobs.slice(i, i + batchSize);
      const results = await Promise.all(
        slice.map(async item => {
          const blob = await this.ghFetch<{ content: string; encoding: string }>(
            `/repos/${this.repo.owner}/${this.repo.name}/git/blobs/${item.sha}`,
          );
          return { path: item.path, text: decodeGitHubContentBase64(blob.content) };
        }),
      );
      for (const r of results) fileMap.set(r.path, r.text);
    }

    // Overlay staged browser drafts onto remote files
    for (const rec of this.staged.values()) {
      if (rec.kind !== 'content') continue;
      if (rec.action === 'delete') fileMap.delete(rec.path);
      else if (rec.textContent !== undefined) fileMap.set(rec.path, rec.textContent);
    }

    const siteRaw = fileMap.get('content/site.json');
    const site = siteRaw ? parseSiteJson(siteRaw) : parseSiteJson(JSON.stringify({ siteTitle: 'Portfolio' }));

    const aboutRaw = fileMap.get('content/about.md');
    const about = aboutRaw ? parseAboutMarkdown(aboutRaw) : parseAboutMarkdown('---\ntitle: About\n---\n');

    const sections: StudioSectionDoc[] = [];
    for (const [filePath, raw] of fileMap.entries()) {
      if (filePath.startsWith('content/sections/') && filePath.endsWith('.md')) {
        sections.push(parseSectionMarkdown(filePath, raw));
      }
    }
    sections.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));

    const projectsSlug = sections.find(s => s.type === 'projects')?.slug || 'projects';
    const experienceSlug = sections.find(s => s.type === 'experience')?.slug || 'experience';
    const educationSlug = sections.find(s => s.type === 'education')?.slug || 'education';
    const customSectionSlugs = new Set(sections.filter(s => s.type === 'general').map(s => s.slug));

    const entries: StudioEntryDoc[] = [];
    for (const [filePath, raw] of fileMap.entries()) {
      if (!filePath.endsWith('.md')) continue;
      if (filePath.startsWith('content/projects/')) {
        entries.push(parseEntryMarkdown(filePath, raw, 'project', projectsSlug));
      } else if (filePath.startsWith('content/experience/')) {
        entries.push(parseEntryMarkdown(filePath, raw, 'experience', experienceSlug));
      } else if (filePath.startsWith('content/education/')) {
        entries.push(parseEntryMarkdown(filePath, raw, 'education', educationSlug));
      } else if (filePath.startsWith('content/items/')) {
        const sub = filePath.slice('content/items/'.length);
        const topFolder = sub.includes('/') ? sub.split('/')[0] : '';
        entries.push(parseEntryMarkdown(filePath, raw, 'item', topFolder));
      } else {
        const match = filePath.match(/^content\/([^/]+)\/.+\.md$/);
        if (match && customSectionSlugs.has(match[1])) {
          entries.push(parseEntryMarkdown(filePath, raw, 'item', match[1]));
        }
      }
    }
    entries.sort((a, b) => a.order - b.order || b.date.localeCompare(a.date) || a.title.localeCompare(b.title));

    // Build media catalog from tree + staged media
    const mediaMap = new Map<string, StudioMediaAsset>();
    for (const item of treeData.tree) {
      if (item.type !== 'blob') continue;
      if (!item.path.startsWith('public/images/') && !item.path.startsWith('public/files/')) continue;
      const ext = extOf(item.path);
      if (!ALLOWED_EXTS.has(ext)) continue;
      const url = `/${item.path.slice('public/'.length)}`;
      const parts = item.path.split('/');
      const name = parts[parts.length - 1];
      const folder = parts.slice(2, -1).join('/');
      const kind = IMAGE_EXTS.has(ext) ? 'image' : AV_EXTS.has(ext) ? 'media' : 'document';
      mediaMap.set(item.path, {
        path: item.path,
        url,
        name,
        folder,
        kind,
        size: item.size || 0,
      });
    }

    for (const rec of this.staged.values()) {
      if (rec.kind !== 'media') continue;
      if (rec.action === 'delete') {
        mediaMap.delete(rec.path);
      } else if (rec.url) {
        const ext = extOf(rec.path);
        const parts = rec.path.split('/');
        const name = parts[parts.length - 1];
        const folder = parts.slice(2, -1).join('/');
        const kind = IMAGE_EXTS.has(ext) ? 'image' : AV_EXTS.has(ext) ? 'media' : 'document';
        mediaMap.set(rec.path, {
          path: rec.path,
          url: rec.url,
          name,
          folder,
          kind,
          size: rec.size || 0,
          previewUrl: this.blobPreviewUrls.get(rec.url),
          pending: true,
        });
      }
    }

    return {
      site,
      about,
      sections,
      entries,
      media: Array.from(mediaMap.values()).sort((a, b) => a.path.localeCompare(b.path)),
      repo: this.repo,
    };
  }

  async saveTextFile(path: string, content: string, label: string, oldPath?: string): Promise<void> {
    const rec: StagedRecord = {
      path,
      action: 'upsert',
      kind: 'content',
      label,
      textContent: content,
      updatedAt: Date.now(),
    };
    this.staged.set(path, rec);
    await idbPut(rec);

    if (oldPath && oldPath !== path) {
      await this.deleteFile(oldPath, `Renamed ${oldPath}`, 'content');
    }
  }

  async deleteFile(path: string, label: string, kind: 'content' | 'media'): Promise<void> {
    const rec: StagedRecord = {
      path,
      action: 'delete',
      kind,
      label,
      updatedAt: Date.now(),
    };
    this.staged.set(path, rec);
    await idbPut(rec);
  }

  async uploadMedia(file: File, options: UploadOptions = {}): Promise<StudioMediaAsset> {
    const ext = extOf(file.name);
    if (!ALLOWED_EXTS.has(ext)) {
      throw new Error(`Unsupported file type "${ext || '(none)'}".`);
    }
    const rawStem = file.name.slice(0, file.name.length - ext.length);
    const stem = slugifyText(rawStem) || 'upload';
    const isImg = IMAGE_EXTS.has(ext);
    const bucket = options.target || (isImg ? 'images' : 'files');
    const cleanFolder = (options.folder || '')
      .split('/')
      .map(p => slugifyText(p))
      .filter(Boolean)
      .join('/');
    const relDir = cleanFolder ? `public/${bucket}/${cleanFolder}` : `public/${bucket}`;

    let candidateName = `${stem}${ext}`;
    let relPath = `${relDir}/${candidateName}`;
    let i = 2;
    while (this.existingPaths.has(relPath) || this.staged.has(relPath)) {
      candidateName = `${stem}-${i++}${ext}`;
      relPath = `${relDir}/${candidateName}`;
    }

    const buffer = await file.arrayBuffer();
    const base64 = arrayBufferToBase64(buffer);
    const url = `/${relPath.slice('public/'.length)}`;
    const previewUrl = URL.createObjectURL(file);
    this.blobPreviewUrls.set(url, previewUrl);

    const rec: StagedRecord = {
      path: relPath,
      action: 'upsert',
      kind: 'media',
      label: `Upload ${candidateName}`,
      binaryBase64: base64,
      mimeType: file.type || 'application/octet-stream',
      size: buffer.byteLength,
      url,
      updatedAt: Date.now(),
    };
    this.staged.set(relPath, rec);
    await idbPut(rec);

    const kind = IMAGE_EXTS.has(ext) ? 'image' : AV_EXTS.has(ext) ? 'media' : 'document';
    return {
      path: relPath,
      url,
      name: candidateName,
      folder: cleanFolder,
      kind,
      size: buffer.byteLength,
      previewUrl,
      pending: true,
    };
  }

  async getPendingChanges(): Promise<PendingChangeSummary[]> {
    return Array.from(this.staged.values())
      .sort((a, b) => a.path.localeCompare(b.path))
      .map(rec => ({
        path: rec.path,
        action: rec.action,
        label: rec.label || rec.path,
        kind: rec.kind,
      }));
  }

  async discardPendingChanges(): Promise<void> {
    this.staged.clear();
    await idbClear();
  }

  async validate(workspace: StudioWorkspace): Promise<ValidationResult> {
    return validateWorkspaceClient(workspace);
  }

  async publish(message: string, workspace: StudioWorkspace): Promise<PublishResult> {
    const validation = await this.validate(workspace);
    if (!validation.ok) {
      throw new Error(validation.errors.join(' '));
    }
    const records = Array.from(this.staged.values());
    if (records.length === 0) {
      throw new Error('No staged changes to publish.');
    }

    // Verify remote head hasn't diverged unexpectedly
    const currentRef = await this.ghFetch<{ object: { sha: string } }>(
      `/repos/${this.repo.owner}/${this.repo.name}/git/ref/heads/${encodeURIComponent(this.repo.branch)}`,
    );
    const headSha = currentRef.object.sha;
    if (this.baseCommitSha && headSha !== this.baseCommitSha) {
      throw new Error(
        'The repository has newer commits on GitHub. Reload the workspace (your staged drafts are kept) and try publishing again.',
      );
    }

    const headCommit = await this.ghFetch<{ tree: { sha: string } }>(
      `/repos/${this.repo.owner}/${this.repo.name}/git/commits/${headSha}`,
    );

    const treeItems: Array<{ path: string; mode: '100644'; type: 'blob'; sha: string | null }> = [];
    for (const rec of records) {
      if (rec.action === 'delete') {
        if (this.existingPaths.has(rec.path)) {
          treeItems.push({ path: rec.path, mode: '100644', type: 'blob', sha: null });
        }
        continue;
      }
      if (rec.kind === 'media' && rec.binaryBase64) {
        const blob = await this.ghFetch<{ sha: string }>(
          `/repos/${this.repo.owner}/${this.repo.name}/git/blobs`,
          {
            method: 'POST',
            body: JSON.stringify({ content: rec.binaryBase64, encoding: 'base64' }),
          },
        );
        treeItems.push({ path: rec.path, mode: '100644', type: 'blob', sha: blob.sha });
      } else if (rec.textContent !== undefined) {
        const blob = await this.ghFetch<{ sha: string }>(
          `/repos/${this.repo.owner}/${this.repo.name}/git/blobs`,
          {
            method: 'POST',
            body: JSON.stringify({ content: rec.textContent, encoding: 'utf-8' }),
          },
        );
        treeItems.push({ path: rec.path, mode: '100644', type: 'blob', sha: blob.sha });
      }
    }

    if (treeItems.length === 0) {
      await this.discardPendingChanges();
      throw new Error('No net changes to commit.');
    }

    const newTree = await this.ghFetch<{ sha: string }>(
      `/repos/${this.repo.owner}/${this.repo.name}/git/trees`,
      {
        method: 'POST',
        body: JSON.stringify({ base_tree: headCommit.tree.sha, tree: treeItems }),
      },
    );

    const commitMsg = message.trim() || `Update portfolio via Studio (${treeItems.length} files)`;
    const newCommit = await this.ghFetch<{ sha: string; html_url: string }>(
      `/repos/${this.repo.owner}/${this.repo.name}/git/commits`,
      {
        method: 'POST',
        body: JSON.stringify({
          message: commitMsg,
          tree: newTree.sha,
          parents: [headSha],
        }),
      },
    );

    await this.ghFetch(
      `/repos/${this.repo.owner}/${this.repo.name}/git/refs/heads/${encodeURIComponent(this.repo.branch)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ sha: newCommit.sha, force: false }),
      },
    );

    this.baseCommitSha = newCommit.sha;
    for (const item of treeItems) {
      if (item.sha === null) this.existingPaths.delete(item.path);
      else this.existingPaths.add(item.path);
    }
    this.staged.clear();
    await idbClear();

    return {
      commitSha: newCommit.sha,
      commitUrl: `https://github.com/${this.repo.owner}/${this.repo.name}/commit/${newCommit.sha}`,
      actionsUrl: `https://github.com/${this.repo.owner}/${this.repo.name}/actions`,
      message: commitMsg,
      filesCommitted: treeItems.length,
    };
  }

  async getLatestDeployStatus(): Promise<DeployRunStatus | null> {
    try {
      const data = await this.ghFetch<{
        workflow_runs?: Array<{
          status: string;
          conclusion: string | null;
          html_url: string;
          updated_at: string;
        }>;
      }>(`/repos/${this.repo.owner}/${this.repo.name}/actions/runs?branch=${encodeURIComponent(this.repo.branch)}&per_page=1`);
      const run = data.workflow_runs?.[0];
      if (!run) return null;
      const status =
        run.status === 'queued' || run.status === 'in_progress' || run.status === 'completed'
          ? run.status
          : 'unknown';
      return {
        status,
        conclusion: run.conclusion,
        htmlUrl: run.html_url,
        updatedAt: run.updated_at,
      };
    } catch {
      return null;
    }
  }

  getPreviewUrlForAsset(assetUrl: string): string {
    return this.blobPreviewUrls.get(assetUrl) || assetUrl;
  }
}
