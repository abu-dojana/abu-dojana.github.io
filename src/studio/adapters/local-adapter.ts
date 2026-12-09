import type {
  LocalStatusInfo,
  PendingChangeSummary,
  PublishResult,
  StudioMediaAsset,
  StudioWorkspace,
  ValidationResult,
} from '../types';
import type { StudioAdapter, UploadOptions } from './storage';

const HEADERS = {
  'X-Studio-Request': '1',
};

async function jsonPost<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      ...HEADERS,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function probeLocalStudio(): Promise<LocalStatusInfo | null> {
  try {
    const res = await fetch('/__studio/api/status', { cache: 'no-store' });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    const data = (await res.json()) as LocalStatusInfo;
    return data && data.mode === 'local' ? data : null;
  } catch {
    return null;
  }
}

export class LocalStudioAdapter implements StudioAdapter {
  readonly mode = 'local' as const;
  readonly label = 'Local PC (Instant Save)';
  private dirtyFiles: Array<{ status: string; path: string }> = [];

  constructor(initialStatus?: LocalStatusInfo) {
    if (initialStatus) {
      this.dirtyFiles = initialStatus.dirtyFiles || [];
    }
  }

  async loadWorkspace(): Promise<StudioWorkspace> {
    const res = await fetch('/__studio/api/workspace', { cache: 'no-store' });
    if (!res.ok) throw new Error('Could not load local workspace.');
    const workspace = (await res.json()) as StudioWorkspace;
    await this.refreshDirty();
    return workspace;
  }

  private async refreshDirty(): Promise<void> {
    const status = await probeLocalStudio();
    if (status) this.dirtyFiles = status.dirtyFiles || [];
  }

  async saveTextFile(path: string, content: string, _label: string, oldPath?: string): Promise<void> {
    const data = await jsonPost<{ dirtyFiles?: Array<{ status: string; path: string }> }>('/__studio/api/save', {
      path,
      content,
      oldPath,
    });
    if (data.dirtyFiles) this.dirtyFiles = data.dirtyFiles;
  }

  async deleteFile(path: string, _label: string, kind: 'content' | 'media'): Promise<void> {
    const endpoint = kind === 'media' ? '/__studio/api/delete-media' : '/__studio/api/delete';
    const data = await jsonPost<{ dirtyFiles?: Array<{ status: string; path: string }> }>(endpoint, { path });
    if (data.dirtyFiles) this.dirtyFiles = data.dirtyFiles;
  }

  async uploadMedia(file: File, options: UploadOptions = {}): Promise<StudioMediaAsset> {
    const res = await fetch('/__studio/api/upload', {
      method: 'POST',
      headers: {
        ...HEADERS,
        'Content-Type': 'application/octet-stream',
        'X-File-Name': encodeURIComponent(file.name),
        ...(options.target ? { 'X-Media-Target': options.target } : {}),
        ...(options.folder ? { 'X-Media-Folder': encodeURIComponent(options.folder) } : {}),
      },
      body: await file.arrayBuffer(),
    });
    const data = (await res.json().catch(() => ({}))) as {
      asset?: StudioMediaAsset;
      dirtyFiles?: Array<{ status: string; path: string }>;
      error?: string;
    };
    if (!res.ok || !data.asset) {
      throw new Error(data.error || 'Upload failed.');
    }
    if (data.dirtyFiles) this.dirtyFiles = data.dirtyFiles;
    return data.asset;
  }

  async getPendingChanges(): Promise<PendingChangeSummary[]> {
    await this.refreshDirty();
    return this.dirtyFiles.map(item => ({
      path: item.path,
      action: item.status.includes('D') ? 'delete' : 'upsert',
      label: item.path,
      kind: item.path.startsWith('public/') ? 'media' : 'content',
    }));
  }

  async validate(_workspace: StudioWorkspace): Promise<ValidationResult> {
    return jsonPost<ValidationResult>('/__studio/api/validate', {});
  }

  async publish(message: string): Promise<PublishResult> {
    const res = await jsonPost<PublishResult>('/__studio/api/publish', { message });
    this.dirtyFiles = [];
    return res;
  }

  getPreviewUrlForAsset(assetUrl: string): string {
    return assetUrl;
  }
}
