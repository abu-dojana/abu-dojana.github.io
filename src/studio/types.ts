import type { ContentBlock } from '../lib/blocks';
import type { Detail, Link, SectionType, SkillGroup } from '../lib/types';

export type StudioMode = 'local' | 'github';

export interface StudioSiteData {
  siteTitle: string;
  name: string;
  headline: string;
  bio: string;
  avatar: string;
  email: string;
  phone: string;
  location: string;
  links: Link[];
  skillGroups: SkillGroup[];
  homeEyebrow: string;
  homeTitle: string;
  homeDescription: string;
  footerNote: string;
  showCvInNavigation: boolean;
  noindex: boolean;
  externalLinks: Link[];
}

export interface StudioAboutDoc {
  path: 'content/about.md';
  title: string;
  summary: string;
  published: boolean;
  showInNavigation: boolean;
  navigationLabel: string;
  blocks: ContentBlock[];
  body: string;
}

export interface StudioSectionDoc {
  path: string;
  slug: string;
  title: string;
  type: SectionType;
  summary: string;
  published: boolean;
  showInNavigation: boolean;
  navigationLabel: string;
  order: number;
  blocks: ContentBlock[];
  body: string;
}

export type EntryKind = 'project' | 'experience' | 'education' | 'item';

export interface StudioEntryDoc {
  path: string;
  kind: EntryKind;
  sectionSlug: string;
  slug: string;
  title: string;
  subtitle: string;
  summary: string;
  images: string[];
  files: string[];
  coverAlt: string;
  date: string;
  endDate: string;
  current: boolean;
  status: '' | 'planned' | 'in-progress' | 'completed' | 'archived';
  role: string;
  organization: string;
  organizationUrl: string;
  employmentType: string;
  institution: string;
  institutionUrl: string;
  field: string;
  grade: string;
  location: string;
  tech: string[];
  tags: string[];
  highlights: string[];
  liveUrl: string;
  repoUrl: string;
  links: Link[];
  details: Detail[];
  featured: boolean;
  showOnCv: boolean;
  published: boolean;
  order: number;
  blocks: ContentBlock[];
  body: string;
}

export interface StudioMediaAsset {
  path: string;
  url: string;
  name: string;
  folder: string;
  kind: 'image' | 'document' | 'media';
  size: number;
  previewUrl?: string;
  pending?: boolean;
}

export interface StudioRepoInfo {
  owner: string;
  name: string;
  branch: string;
  siteUrl: string;
}

export interface StudioWorkspace {
  site: StudioSiteData;
  about: StudioAboutDoc;
  sections: StudioSectionDoc[];
  entries: StudioEntryDoc[];
  media: StudioMediaAsset[];
  repo: StudioRepoInfo;
}

export interface PendingChangeSummary {
  path: string;
  action: 'upsert' | 'delete';
  label: string;
  kind: 'content' | 'media';
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

export interface PublishResult {
  commitSha: string;
  commitUrl: string;
  actionsUrl: string;
  message: string;
  filesCommitted: number;
}

export interface DeployRunStatus {
  status: 'queued' | 'in_progress' | 'completed' | 'unknown';
  conclusion: string | null;
  htmlUrl: string;
  updatedAt: string;
}

export interface LocalStatusInfo {
  mode: 'local';
  branch: string;
  repo: StudioRepoInfo;
  dirtyFiles: Array<{ status: string; path: string }>;
}
