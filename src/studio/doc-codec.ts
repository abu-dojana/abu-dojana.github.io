import { blocksField, type ContentBlock } from '../lib/blocks';
import { parseMarkdownFrontmatter, serializeMarkdownFrontmatter } from '../lib/frontmatter';
import type {
  EntryKind,
  StudioAboutDoc,
  StudioEntryDoc,
  StudioSectionDoc,
  StudioSiteData,
  StudioWorkspace,
  ValidationResult,
} from './types';

export const RESERVED_SLUGS = new Set([
  'about',
  'cv',
  'pages',
  'entries',
  'sections',
  'images',
  'files',
  'explore',
  'categories',
  'studio',
  'robots.txt',
  '404',
]);

export const BUILTIN_SECTION_TYPES = new Set(['projects', 'experience', 'education', 'skills']);

export function slugifyText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function basenameWithoutExt(filePath: string): string {
  const parts = filePath.replace(/\\/g, '/').split('/');
  const last = parts[parts.length - 1] || '';
  return last.replace(/\.[^.]+$/, '');
}

export function buildEntryFilePath(kind: EntryKind, sectionSlug: string, slug: string): string {
  const safeSlug = slugifyText(slug) || 'untitled';
  if (kind === 'project') return `content/projects/${safeSlug}.md`;
  if (kind === 'experience') return `content/experience/${safeSlug}.md`;
  if (kind === 'education') return `content/education/${safeSlug}.md`;
  const folder = slugifyText(sectionSlug) || 'items';
  return `content/${folder}/${safeSlug}.md`;
}

function asStr(value: unknown, fallback = ''): string {
  if (value == null) return fallback;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? fallback : value.toISOString().slice(0, 10);
  const str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}T/.test(str)) return str.slice(0, 10);
  return str;
}

function asBool(value: unknown, fallback: boolean): boolean {
  return value == null ? fallback : Boolean(value);
}

function asNum(value: unknown, fallback = 0): number {
  if (value == null || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function asStringList(value: unknown): string[] {
  if (value == null) return [];
  const arr = Array.isArray(value) ? value : [value];
  return arr.map(item => asStr(item)).filter(Boolean);
}

function asLinks(value: unknown): Array<{ label: string; url: string }> {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map(item => ({ label: asStr(item.label), url: asStr(item.url) }))
    .filter(item => item.label || item.url);
}

function asDetails(value: unknown): Array<{ label: string; value: string }> {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map(item => ({ label: asStr(item.label), value: asStr(item.value) }))
    .filter(item => item.label || item.value);
}

function asBlocks(value: unknown): ContentBlock[] {
  const parsed = blocksField.safeParse(value);
  return parsed.success ? parsed.data : [];
}

export function parseSiteJson(raw: string): StudioSiteData {
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  const rawSkillGroups = Array.isArray(parsed.skillGroups)
    ? parsed.skillGroups
        .filter((g): g is Record<string, unknown> => Boolean(g && typeof g === 'object'))
        .map(g => ({ category: asStr(g.category), items: asStringList(g.items) }))
        .filter(g => g.category || g.items.length > 0)
    : Array.isArray(parsed.skills) && parsed.skills.length > 0
      ? [{ category: 'Skills', items: asStringList(parsed.skills) }]
      : [];

  return {
    siteTitle: asStr(parsed.siteTitle, 'Portfolio'),
    name: asStr(parsed.name),
    headline: asStr(parsed.headline),
    bio: asStr(parsed.bio),
    avatar: asStr(parsed.avatar),
    email: asStr(parsed.email),
    phone: asStr(parsed.phone),
    location: asStr(parsed.location),
    links: asLinks(parsed.links),
    skillGroups: rawSkillGroups,
    homeEyebrow: asStr(parsed.homeEyebrow),
    homeTitle: asStr(parsed.homeTitle),
    homeDescription: asStr(parsed.homeDescription),
    footerNote: asStr(parsed.footerNote),
    showCvInNavigation: asBool(parsed.showCvInNavigation, true),
    noindex: asBool(parsed.noindex, false),
    externalLinks: asLinks(parsed.externalLinks),
  };
}

export function serializeSiteJson(site: StudioSiteData): string {
  const out: Record<string, unknown> = {
    siteTitle: site.siteTitle.trim() || 'Portfolio',
  };
  if (site.name.trim()) out.name = site.name.trim();
  if (site.headline.trim()) out.headline = site.headline.trim();
  if (site.bio.trim()) out.bio = site.bio.trim();
  if (site.avatar.trim()) out.avatar = site.avatar.trim();
  if (site.email.trim()) out.email = site.email.trim();
  if (site.phone.trim()) out.phone = site.phone.trim();
  if (site.location.trim()) out.location = site.location.trim();
  const links = site.links.filter(l => l.label.trim() && l.url.trim());
  if (links.length) out.links = links;
  const skillGroups = site.skillGroups
    .map(g => ({ category: g.category.trim(), items: g.items.map(s => s.trim()).filter(Boolean) }))
    .filter(g => g.category && g.items.length > 0);
  if (skillGroups.length) out.skillGroups = skillGroups;
  if (site.homeEyebrow.trim()) out.homeEyebrow = site.homeEyebrow.trim();
  if (site.homeTitle.trim()) out.homeTitle = site.homeTitle.trim();
  if (site.homeDescription.trim()) out.homeDescription = site.homeDescription.trim();
  if (site.footerNote.trim()) out.footerNote = site.footerNote.trim();
  out.showCvInNavigation = Boolean(site.showCvInNavigation);
  const externalLinks = site.externalLinks.filter(l => l.label.trim() && l.url.trim());
  if (externalLinks.length) out.externalLinks = externalLinks;
  out.noindex = Boolean(site.noindex);
  return `${JSON.stringify(out, null, 2)}\n`;
}

export function parseAboutMarkdown(raw: string): StudioAboutDoc {
  const { data, body } = parseMarkdownFrontmatter(raw);
  return {
    path: 'content/about.md',
    title: asStr(data.title, 'About'),
    summary: asStr(data.summary),
    published: asBool(data.published, true),
    showInNavigation: asBool(data.showInNavigation, true),
    navigationLabel: asStr(data.navigationLabel, 'About'),
    blocks: asBlocks(data.blocks),
    body,
  };
}

export function serializeAboutDoc(about: StudioAboutDoc): string {
  return serializeMarkdownFrontmatter(
    {
      title: about.title.trim() || 'About',
      summary: about.summary,
      published: about.published,
      showInNavigation: about.showInNavigation,
      navigationLabel: about.navigationLabel,
      blocks: about.blocks,
    },
    about.body,
  );
}

export function parseSectionMarkdown(relPath: string, raw: string): StudioSectionDoc {
  const { data, body } = parseMarkdownFrontmatter(raw);
  const fileSlug = slugifyText(basenameWithoutExt(relPath));
  const title = asStr(data.title, fileSlug || 'Section');
  const slug = asStr(data.slug) || fileSlug || slugifyText(title);
  const rawType = asStr(data.type, 'general');
  const type =
    rawType === 'projects' || rawType === 'experience' || rawType === 'education' || rawType === 'skills'
      ? rawType
      : 'general';
  return {
    path: relPath,
    slug,
    title,
    type,
    summary: asStr(data.summary),
    published: asBool(data.published, true),
    showInNavigation: asBool(data.showInNavigation, true),
    navigationLabel: asStr(data.navigationLabel),
    order: asNum(data.order, 10),
    blocks: asBlocks(data.blocks),
    body,
  };
}

export function serializeSectionDoc(section: StudioSectionDoc): string {
  return serializeMarkdownFrontmatter(
    {
      title: section.title,
      slug: section.slug,
      type: section.type,
      summary: section.summary,
      published: section.published,
      showInNavigation: section.showInNavigation,
      navigationLabel: section.navigationLabel,
      order: section.order,
      blocks: section.blocks,
    },
    section.body,
  );
}

export function parseEntryMarkdown(
  relPath: string,
  raw: string,
  kind: EntryKind,
  fallbackSectionSlug: string,
): StudioEntryDoc {
  const { data, body } = parseMarkdownFrontmatter(raw);
  const fileSlug = slugifyText(basenameWithoutExt(relPath));
  const title = kind === 'education' ? asStr(data.degree || data.title) : asStr(data.title);
  const slug = asStr(data.slug) || fileSlug || slugifyText(title);
  const sectionSlug =
    kind === 'item' ? asStr(data.section) || fallbackSectionSlug : fallbackSectionSlug;
  const images = [...new Set([...asStringList(data.images), ...asStringList(data.cover)])];
  const files = [...new Set([...asStringList(data.files), ...asStringList(data.pdf), ...asStringList(data.file)])];
  const rawStatus = asStr(data.status);
  const status =
    rawStatus === 'planned' || rawStatus === 'in-progress' || rawStatus === 'completed' || rawStatus === 'archived'
      ? rawStatus
      : '';

  return {
    path: relPath,
    kind,
    sectionSlug,
    slug,
    title,
    subtitle: asStr(data.subtitle),
    summary: asStr(data.summary),
    images,
    files,
    coverAlt: asStr(data.coverAlt),
    date: kind === 'item' ? asStr(data.date || data.startDate) : asStr(data.startDate || data.date),
    endDate: asStr(data.endDate),
    current: asBool(data.current, false),
    status,
    role: asStr(data.role),
    organization: asStr(data.organization),
    organizationUrl: asStr(data.organizationUrl),
    employmentType: asStr(data.employmentType),
    institution: asStr(data.institution),
    institutionUrl: asStr(data.institutionUrl),
    field: asStr(data.field),
    grade: asStr(data.grade),
    location: asStr(data.location),
    tech: asStringList(data.tech),
    tags: asStringList(data.tags),
    highlights: asStringList(data.highlights),
    liveUrl: asStr(data.liveUrl),
    repoUrl: asStr(data.repoUrl),
    links: asLinks(data.links),
    details: asDetails(data.details),
    featured: asBool(data.featured, false),
    showOnCv: asBool(data.showOnCv, kind !== 'item'),
    published: asBool(data.published, true),
    order: asNum(data.order, 0),
    blocks: asBlocks(data.blocks),
    body,
  };
}

export function serializeEntryDoc(entry: StudioEntryDoc): string {
  const fileStem = slugifyText(basenameWithoutExt(entry.path));
  const customSlug = entry.slug && entry.slug !== fileStem ? entry.slug : '';

  if (entry.kind === 'project') {
    return serializeMarkdownFrontmatter(
      {
        title: entry.title,
        slug: customSlug,
        summary: entry.summary,
        images: entry.images,
        files: entry.files,
        coverAlt: entry.coverAlt,
        role: entry.role,
        tech: entry.tech,
        liveUrl: entry.liveUrl,
        repoUrl: entry.repoUrl,
        links: entry.links,
        status: entry.status,
        startDate: entry.date,
        endDate: entry.endDate,
        highlights: entry.highlights,
        tags: entry.tags,
        featured: entry.featured,
        showOnCv: entry.showOnCv,
        order: entry.order,
        published: entry.published,
        blocks: entry.blocks,
      },
      entry.body,
    );
  }

  if (entry.kind === 'experience') {
    return serializeMarkdownFrontmatter(
      {
        title: entry.title,
        slug: customSlug,
        organization: entry.organization,
        organizationUrl: entry.organizationUrl,
        employmentType: entry.employmentType,
        location: entry.location,
        startDate: entry.date,
        endDate: entry.endDate,
        current: entry.current,
        summary: entry.summary,
        highlights: entry.highlights,
        tech: entry.tech,
        images: entry.images,
        files: entry.files,
        links: entry.links,
        showOnCv: entry.showOnCv,
        order: entry.order,
        published: entry.published,
        blocks: entry.blocks,
      },
      entry.body,
    );
  }

  if (entry.kind === 'education') {
    return serializeMarkdownFrontmatter(
      {
        degree: entry.title,
        slug: customSlug,
        institution: entry.institution,
        institutionUrl: entry.institutionUrl,
        field: entry.field,
        location: entry.location,
        startDate: entry.date,
        endDate: entry.endDate,
        current: entry.current,
        grade: entry.grade,
        summary: entry.summary,
        highlights: entry.highlights,
        images: entry.images,
        files: entry.files,
        links: entry.links,
        showOnCv: entry.showOnCv,
        order: entry.order,
        published: entry.published,
        blocks: entry.blocks,
      },
      entry.body,
    );
  }

  return serializeMarkdownFrontmatter(
    {
      title: entry.title,
      slug: customSlug,
      section: entry.sectionSlug,
      subtitle: entry.subtitle,
      summary: entry.summary,
      images: entry.images,
      files: entry.files,
      date: entry.date,
      endDate: entry.endDate,
      tags: entry.tags,
      details: entry.details,
      links: entry.links,
      highlights: entry.highlights,
      showOnCv: entry.showOnCv,
      order: entry.order,
      published: entry.published,
      blocks: entry.blocks,
    },
    entry.body,
  );
}

function isValidUrlOrEmpty(v: string): boolean {
  const s = v.trim();
  return !s || /^\/(?!\/)/.test(s) || /^https?:\/\//i.test(s) || /^mailto:/i.test(s);
}

function isValidDateOrEmpty(v: string): boolean {
  const s = v.trim();
  if (!s) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const parsed = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === s;
}

export function validateWorkspaceClient(workspace: StudioWorkspace): ValidationResult {
  const errors: string[] = [];
  if (!workspace.site.siteTitle.trim()) {
    errors.push('Website title is required in Profile & Site Settings.');
  }

  const sectionSlugs = new Set<string>();
  const builtInTypes = new Map<string, string>();
  for (const section of workspace.sections) {
    if (!section.title.trim()) errors.push(`Section (${section.path}) needs a title.`);
    if (!section.slug.trim() || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(section.slug)) {
      errors.push(`Section "${section.title}" has an invalid URL slug "${section.slug}".`);
    }
    if (RESERVED_SLUGS.has(section.slug)) {
      errors.push(`Section "${section.title}" cannot use reserved slug "${section.slug}".`);
    }
    if (sectionSlugs.has(section.slug)) {
      errors.push(`Duplicate section slug "${section.slug}".`);
    }
    sectionSlugs.add(section.slug);

    if (BUILTIN_SECTION_TYPES.has(section.type)) {
      const existing = builtInTypes.get(section.type);
      if (existing) {
        errors.push(`Only one section can use type "${section.type}" ("${existing}" and "${section.title}").`);
      } else {
        builtInTypes.set(section.type, section.title);
      }
    }
  }

  const seenKeys = new Set<string>();
  for (const entry of workspace.entries) {
    if (!entry.title.trim()) {
      errors.push(`Entry (${entry.path}) is missing a title.`);
    }
    if (entry.kind === 'experience' && !entry.organization.trim()) {
      errors.push(`Experience "${entry.title || entry.path}" needs a company / organization.`);
    }
    if (entry.kind === 'education' && !entry.institution.trim()) {
      errors.push(`Education "${entry.title || entry.path}" needs an institution.`);
    }
    if (!isValidDateOrEmpty(entry.date)) {
      errors.push(`"${entry.title}": start/date "${entry.date}" must use YYYY-MM-DD.`);
    }
    if (!isValidDateOrEmpty(entry.endDate)) {
      errors.push(`"${entry.title}": end date "${entry.endDate}" must use YYYY-MM-DD.`);
    }
    for (const [label, url] of [
      ['Live URL', entry.liveUrl],
      ['Repo URL', entry.repoUrl],
      ['Organization URL', entry.organizationUrl],
      ['Institution URL', entry.institutionUrl],
    ]) {
      if (!isValidUrlOrEmpty(url)) {
        errors.push(`"${entry.title}": ${label} must start with https:// or /.`);
      }
    }
    if (entry.kind === 'item') {
      const owner = workspace.sections.find(s => s.slug === entry.sectionSlug);
      if (!owner) {
        errors.push(`Item "${entry.title}" belongs to unknown section "${entry.sectionSlug}".`);
      } else if (owner.type !== 'general') {
        errors.push(`Item "${entry.title}" cannot target built-in section "${owner.title}".`);
      }
    }
    const key = `${entry.sectionSlug}/${entry.slug}`;
    if (seenKeys.has(key)) {
      errors.push(`Duplicate URL slug "${entry.slug}" in section "${entry.sectionSlug}".`);
    }
    seenKeys.add(key);
  }

  return { ok: errors.length === 0, errors };
}

export function createBlankEntry(kind: EntryKind, sectionSlug: string, title: string, existingPaths: Set<string>): StudioEntryDoc {
  const baseSlug = slugifyText(title) || `entry-${Date.now().toString(36)}`;
  let slug = baseSlug;
  let filePath = buildEntryFilePath(kind, sectionSlug, slug);
  let i = 2;
  while (existingPaths.has(filePath)) {
    slug = `${baseSlug}-${i++}`;
    filePath = buildEntryFilePath(kind, sectionSlug, slug);
  }
  return {
    path: filePath,
    kind,
    sectionSlug,
    slug,
    title: title.trim() || 'Untitled Entry',
    subtitle: '',
    summary: '',
    images: [],
    files: [],
    coverAlt: '',
    date: '',
    endDate: '',
    current: false,
    status: kind === 'project' ? 'completed' : '',
    role: '',
    organization: '',
    organizationUrl: '',
    employmentType: '',
    institution: '',
    institutionUrl: '',
    field: '',
    grade: '',
    location: '',
    tech: [],
    tags: [],
    highlights: [],
    liveUrl: '',
    repoUrl: '',
    links: [],
    details: [],
    featured: kind === 'project',
    showOnCv: kind !== 'item',
    published: true,
    order: 0,
    blocks: [],
    body: '',
  };
}
