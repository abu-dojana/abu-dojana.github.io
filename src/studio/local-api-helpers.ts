import fs from 'node:fs';
import path from 'node:path';
import { getSite, slugify } from '../lib/content';
import {
  parseAboutMarkdown,
  parseEntryMarkdown,
  parseSectionMarkdown,
  parseSiteJson,
  serializeAboutDoc,
  serializeEntryDoc,
  serializeSectionDoc,
} from './doc-codec';
import type {
  StudioEntryDoc,
  StudioMediaAsset,
  StudioRepoInfo,
  StudioSectionDoc,
  StudioWorkspace,
} from './types';

export {
  parseAboutMarkdown,
  parseEntryMarkdown,
  parseSectionMarkdown,
  parseSiteJson,
  serializeAboutDoc,
  serializeEntryDoc,
  serializeSectionDoc,
};

export const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.svg']);
export const ALLOWED_DOC_EXTS = new Set(['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.zip']);
export const ALLOWED_AV_EXTS = new Set(['.mp4', '.webm', '.ogv', '.mp3', '.wav', '.ogg', '.m4a']);
export const ALLOWED_MEDIA_EXTS = new Set([...ALLOWED_IMAGE_EXTS, ...ALLOWED_DOC_EXTS, ...ALLOWED_AV_EXTS]);

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

export function isAllowedLocalHost(hostHeader: string | undefined): boolean {
  if (!hostHeader) return false;
  const host = hostHeader.trim().toLowerCase().replace(/:\d+$/, '');
  return LOCAL_HOSTS.has(host);
}

export function isAllowedLocalOrigin(
  originHeader: string | undefined,
  hostHeader: string | undefined,
): boolean {
  if (!hostHeader || !isAllowedLocalHost(hostHeader)) return false;
  if (!originHeader) return true;
  try {
    const parsed = new URL(originHeader);
    const expectedHost = hostHeader.trim().toLowerCase();
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      isAllowedLocalHost(parsed.hostname) &&
      parsed.host.toLowerCase() === expectedHost
    );
  } catch {
    return false;
  }
}

export function resolveSafeRepoPath(
  repoRoot: string,
  relPath: string,
  allowedRoots: string[],
): string {
  if (!relPath || typeof relPath !== 'string' || relPath.includes('\0')) {
    throw new Error('Invalid file path.');
  }
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const segments = normalized.split('/').filter(Boolean);
  if (segments.length === 0) throw new Error('Empty file path.');
  for (const seg of segments) {
    if (seg === '.' || seg === '..' || seg.startsWith('.')) {
      throw new Error(`Disallowed path segment "${seg}".`);
    }
  }

  const rootResolved = path.resolve(repoRoot);
  const fullPath = path.resolve(rootResolved, normalized);

  const isInside = allowedRoots.some(allowed => {
    const allowedAbs = path.resolve(rootResolved, allowed);
    return fullPath === allowedAbs || fullPath.startsWith(allowedAbs + path.sep);
  });

  if (!isInside) {
    throw new Error(`Path "${relPath}" is outside allowed directories.`);
  }
  return fullPath;
}

export function sanitizeUploadFilename(originalName: string): { stem: string; ext: string; safeName: string } {
  const base = path.basename(originalName || 'file');
  const rawExt = path.extname(base).toLowerCase();
  if (!ALLOWED_MEDIA_EXTS.has(rawExt)) {
    throw new Error(`Unsupported file type "${rawExt || '(none)'}".`);
  }
  const rawStem = base.slice(0, base.length - rawExt.length);
  const cleanStem = slugify(rawStem) || 'upload';
  return { stem: cleanStem, ext: rawExt, safeName: `${cleanStem}${rawExt}` };
}

export function sanitizeMediaSubfolder(folder: string | undefined): string {
  if (!folder) return '';
  const parts = folder
    .replace(/\\/g, '/')
    .split('/')
    .map(part => slugify(part))
    .filter(Boolean);
  return parts.join('/');
}

export function parseGitRemoteInfo(remoteUrl: string): StudioRepoInfo {
  const fallback: StudioRepoInfo = {
    owner: 'abu-dojana',
    name: 'abu-dojana.github.io',
    branch: 'main',
    siteUrl: 'https://abu-dojana.github.io',
  };
  const trimmed = remoteUrl.trim();
  const match = trimmed.match(/github\.com[:/]([^/\s]+)\/([^/\s.]+?)(?:\.git)?$/i);
  if (!match) return fallback;
  const owner = match[1];
  const name = match[2];
  return {
    owner,
    name,
    branch: 'main',
    siteUrl:
      name.toLowerCase() === `${owner.toLowerCase()}.github.io`
        ? `https://${name}`
        : `https://${owner}.github.io/${name}`,
  };
}

function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function toPosixRel(root: string, absPath: string): string {
  return path.relative(root, absPath).replace(/\\/g, '/');
}

export function readLocalWorkspace(repoRoot: string, repoInfo: StudioRepoInfo): StudioWorkspace {
  const contentDir = path.join(repoRoot, 'content');
  const sitePath = path.join(contentDir, 'site.json');
  const site = fs.existsSync(sitePath)
    ? parseSiteJson(fs.readFileSync(sitePath, 'utf8'))
    : parseSiteJson(JSON.stringify({ siteTitle: 'Portfolio' }));

  const aboutPath = path.join(contentDir, 'about.md');
  const about = fs.existsSync(aboutPath)
    ? parseAboutMarkdown(fs.readFileSync(aboutPath, 'utf8'))
    : parseAboutMarkdown('---\ntitle: About\n---\n');

  const sections: StudioSectionDoc[] = walkFiles(path.join(contentDir, 'sections'))
    .filter(f => f.endsWith('.md'))
    .map(abs => parseSectionMarkdown(toPosixRel(repoRoot, abs), fs.readFileSync(abs, 'utf8')))
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));

  const projectsSlug = sections.find(s => s.type === 'projects')?.slug || 'projects';
  const experienceSlug = sections.find(s => s.type === 'experience')?.slug || 'experience';
  const educationSlug = sections.find(s => s.type === 'education')?.slug || 'education';

  const entries: StudioEntryDoc[] = [];

  for (const abs of walkFiles(path.join(contentDir, 'projects')).filter(f => f.endsWith('.md'))) {
    entries.push(parseEntryMarkdown(toPosixRel(repoRoot, abs), fs.readFileSync(abs, 'utf8'), 'project', projectsSlug));
  }
  for (const abs of walkFiles(path.join(contentDir, 'experience')).filter(f => f.endsWith('.md'))) {
    entries.push(parseEntryMarkdown(toPosixRel(repoRoot, abs), fs.readFileSync(abs, 'utf8'), 'experience', experienceSlug));
  }
  for (const abs of walkFiles(path.join(contentDir, 'education')).filter(f => f.endsWith('.md'))) {
    entries.push(parseEntryMarkdown(toPosixRel(repoRoot, abs), fs.readFileSync(abs, 'utf8'), 'education', educationSlug));
  }

  const itemsRoot = path.join(contentDir, 'items');
  for (const abs of walkFiles(itemsRoot).filter(f => f.endsWith('.md'))) {
    const relDir = path.dirname(path.relative(itemsRoot, abs));
    const topFolder = relDir && relDir !== '.' ? relDir.split(path.sep)[0] : '';
    entries.push(parseEntryMarkdown(toPosixRel(repoRoot, abs), fs.readFileSync(abs, 'utf8'), 'item', topFolder));
  }

  const dedicated = new Set(['projects', 'experience', 'education', 'items', 'sections']);
  for (const section of sections) {
    if (section.type === 'general' && !dedicated.has(section.slug)) {
      for (const abs of walkFiles(path.join(contentDir, section.slug)).filter(f => f.endsWith('.md'))) {
        entries.push(parseEntryMarkdown(toPosixRel(repoRoot, abs), fs.readFileSync(abs, 'utf8'), 'item', section.slug));
      }
    }
  }

  entries.sort((a, b) => a.order - b.order || b.date.localeCompare(a.date) || a.title.localeCompare(b.title));

  const media: StudioMediaAsset[] = [];
  for (const bucket of [
    { dir: 'public/images', urlPrefix: '/images', defaultKind: 'image' as const },
    { dir: 'public/files', urlPrefix: '/files', defaultKind: 'document' as const },
  ]) {
    const absBucket = path.join(repoRoot, bucket.dir);
    for (const abs of walkFiles(absBucket)) {
      const ext = path.extname(abs).toLowerCase();
      if (!ALLOWED_MEDIA_EXTS.has(ext)) continue;
      const relFromBucket = path.relative(absBucket, abs).replace(/\\/g, '/');
      const folder = path.dirname(relFromBucket) === '.' ? '' : path.dirname(relFromBucket);
      const stat = fs.statSync(abs);
      const kind = ALLOWED_IMAGE_EXTS.has(ext)
        ? 'image'
        : ALLOWED_AV_EXTS.has(ext)
          ? 'media'
          : bucket.defaultKind;
      media.push({
        path: toPosixRel(repoRoot, abs),
        url: `${bucket.urlPrefix}/${relFromBucket}`,
        name: path.basename(abs),
        folder,
        kind,
        size: stat.size,
      });
    }
  }

  return { site, about, sections, entries, media, repo: repoInfo };
}

export function validateLocalContent(repoRoot: string): { ok: boolean; errors: string[] } {
  try {
    getSite(path.join(repoRoot, 'content'));
    return { ok: true, errors: [] };
  } catch (err) {
    return {
      ok: false,
      errors: [err instanceof Error ? err.message : String(err)],
    };
  }
}

export function writeSafeContentFile(repoRoot: string, relPath: string, content: string): string {
  const ext = path.extname(relPath).toLowerCase();
  if (ext !== '.md' && ext !== '.json') {
    throw new Error('Only .md and .json content files may be saved.');
  }
  const abs = resolveSafeRepoPath(repoRoot, relPath, ['content']);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, 'utf8');
  return toPosixRel(repoRoot, abs);
}

export function deleteSafeContentFile(repoRoot: string, relPath: string): void {
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (normalized === 'content/site.json' || normalized === 'content/about.md') {
    throw new Error('Core site settings and About page cannot be deleted.');
  }
  const abs = resolveSafeRepoPath(repoRoot, normalized, ['content']);
  if (fs.existsSync(abs)) {
    fs.unlinkSync(abs);
  }
}

export function saveSafeMediaUpload(
  repoRoot: string,
  originalName: string,
  bytes: Buffer,
  options: { target?: 'images' | 'files'; folder?: string } = {},
): StudioMediaAsset {
  const { stem, ext } = sanitizeUploadFilename(originalName);
  const isImg = ALLOWED_IMAGE_EXTS.has(ext);
  const bucket = options.target || (isImg ? 'images' : 'files');
  const cleanFolder = sanitizeMediaSubfolder(options.folder);
  const relDir = cleanFolder ? `public/${bucket}/${cleanFolder}` : `public/${bucket}`;

  let candidateName = `${stem}${ext}`;
  let relPath = `${relDir}/${candidateName}`;
  let absPath = resolveSafeRepoPath(repoRoot, relPath, ['public/images', 'public/files']);
  let suffix = 2;
  while (fs.existsSync(absPath)) {
    candidateName = `${stem}-${suffix++}${ext}`;
    relPath = `${relDir}/${candidateName}`;
    absPath = resolveSafeRepoPath(repoRoot, relPath, ['public/images', 'public/files']);
  }

  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, bytes);

  const url = `/${relPath.replace(/^public\//, '')}`;
  const kind = ALLOWED_IMAGE_EXTS.has(ext)
    ? 'image'
    : ALLOWED_AV_EXTS.has(ext)
      ? 'media'
      : 'document';

  return {
    path: relPath,
    url,
    name: candidateName,
    folder: cleanFolder,
    kind,
    size: bytes.length,
  };
}

export function deleteSafeMediaFile(repoRoot: string, relPath: string): void {
  const abs = resolveSafeRepoPath(repoRoot, relPath, ['public/images', 'public/files']);
  if (fs.existsSync(abs)) {
    fs.unlinkSync(abs);
  }
}
