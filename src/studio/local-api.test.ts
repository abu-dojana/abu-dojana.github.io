import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  deleteSafeContentFile,
  isAllowedLocalHost,
  isAllowedLocalOrigin,
  parseGitRemoteInfo,
  readLocalWorkspace,
  resolveSafeRepoPath,
  sanitizeMediaSubfolder,
  sanitizeUploadFilename,
  saveSafeMediaUpload,
  writeSafeContentFile,
} from './local-api-helpers';

const tempRoot = fs.realpathSync(os.tmpdir());
const dirs: string[] = [];

function mkRepo(): string {
  const dir = fs.mkdtempSync(path.join(tempRoot, 'portfolio-studio-test-'));
  dirs.push(dir);
  fs.mkdirSync(path.join(dir, 'content', 'sections'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'content', 'education'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'public', 'images'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'public', 'files'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'content', 'site.json'), JSON.stringify({ siteTitle: 'Studio Test', name: 'Tester' }));
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('Portfolio Studio local API security & file helpers', () => {
  it('strictly allows only localhost hosts and matching same-origin requests', () => {
    expect(isAllowedLocalHost('127.0.0.1:4321')).toBe(true);
    expect(isAllowedLocalHost('localhost:4321')).toBe(true);
    expect(isAllowedLocalHost('evil.example.com')).toBe(false);

    expect(isAllowedLocalOrigin('http://127.0.0.1:4321', '127.0.0.1:4321')).toBe(true);
    expect(isAllowedLocalOrigin('https://evil.example.com', '127.0.0.1:4321')).toBe(false);
    expect(isAllowedLocalOrigin('http://localhost:9999', '127.0.0.1:4321')).toBe(false);
  });

  it('blocks path traversal, dotfiles, and writes outside allowed roots', () => {
    const repo = mkRepo();
    expect(() => resolveSafeRepoPath(repo, '../secret.txt', ['content'])).toThrow();
    expect(() => resolveSafeRepoPath(repo, 'content/../package.json', ['content'])).toThrow();
    expect(() => resolveSafeRepoPath(repo, 'content/.env', ['content'])).toThrow();
    expect(() => resolveSafeRepoPath(repo, 'src/pages/index.astro', ['content'])).toThrow();

    const ok = resolveSafeRepoPath(repo, 'content/education/bsc.md', ['content']);
    expect(ok).toBe(path.join(repo, 'content', 'education', 'bsc.md'));
  });

  it('sanitizes uploaded filenames, prevents collisions, and blocks disallowed extensions', () => {
    const repo = mkRepo();
    expect(() => sanitizeUploadFilename('payload.exe')).toThrow(/Unsupported file type/);
    expect(() => sanitizeUploadFilename('script.js')).toThrow(/Unsupported file type/);
    expect(sanitizeUploadFilename('My B.Sc. Certificate (2026).PDF').safeName).toBe('my-b-sc-certificate-2026.pdf');
    expect(sanitizeMediaSubfolder('Education / Certificates!!')).toBe('education/certificates');

    const first = saveSafeMediaUpload(repo, 'Cert Copy.png', Buffer.from([1, 2, 3]), { folder: 'education' });
    const second = saveSafeMediaUpload(repo, 'Cert Copy.png', Buffer.from([4, 5, 6]), { folder: 'education' });
    expect(first.url).toBe('/images/education/cert-copy.png');
    expect(second.url).toBe('/images/education/cert-copy-2.png');
    expect(fs.existsSync(path.join(repo, first.path))).toBe(true);
    expect(fs.existsSync(path.join(repo, second.path))).toBe(true);
  });

  it('writes, reads, and protects core content files cleanly', () => {
    const repo = mkRepo();
    writeSafeContentFile(
      repo,
      'content/sections/education.md',
      '---\ntitle: Education\nslug: education\ntype: education\n---\n',
    );
    writeSafeContentFile(
      repo,
      'content/education/bsc.md',
      '---\ndegree: B.Sc.\ninstitution: AUST\nblocks:\n  - id: b1\n    type: facts\n    heading: Specs\n    style: grid\n    items:\n      - label: GPA\n        value: "3.9"\n---\n',
    );

    const ws = readLocalWorkspace(repo, parseGitRemoteInfo('https://github.com/abu-dojana/abu-dojana.github.io.git'));
    expect(ws.repo).toEqual({
      owner: 'abu-dojana',
      name: 'abu-dojana.github.io',
      branch: 'main',
      siteUrl: 'https://abu-dojana.github.io',
    });
    expect(ws.entries).toHaveLength(1);
    expect(ws.entries[0].blocks).toHaveLength(1);
    expect(() => deleteSafeContentFile(repo, 'content/site.json')).toThrow(/cannot be deleted/i);
    expect(() => deleteSafeContentFile(repo, 'content/about.md')).toThrow(/cannot be deleted/i);
  });
});
