import { execFileSync } from 'node:child_process';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import {
  deleteSafeContentFile,
  deleteSafeMediaFile,
  isAllowedLocalHost,
  isAllowedLocalOrigin,
  parseGitRemoteInfo,
  readLocalWorkspace,
  saveSafeMediaUpload,
  validateLocalContent,
  writeSafeContentFile,
} from './local-api-helpers';
import type { StudioRepoInfo } from './types';

const MAX_JSON_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

async function readBodyBuffer(req: IncomingMessage, maxBytes: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new Error(`Payload exceeds ${Math.round(maxBytes / (1024 * 1024))} MB limit.`);
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

function runGit(repoRoot: string, args: string[]): string {
  return execFileSync('git', args, {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function getRepoInfo(repoRoot: string): StudioRepoInfo {
  let remoteUrl = '';
  let branch = 'main';
  try {
    remoteUrl = runGit(repoRoot, ['remote', 'get-url', 'origin']);
  } catch {
    // fallback handled by parseGitRemoteInfo
  }
  try {
    const b = runGit(repoRoot, ['rev-parse', '--abbrev-ref', 'HEAD']);
    if (b && b !== 'HEAD') branch = b;
  } catch {
    // default main
  }
  const info = parseGitRemoteInfo(remoteUrl);
  return { ...info, branch };
}

function getDirtyContentFiles(repoRoot: string): Array<{ status: string; path: string }> {
  try {
    const raw = runGit(repoRoot, ['status', '--porcelain', '--', 'content', 'public']);
    if (!raw) return [];
    return raw
      .split(/\r?\n/)
      .filter(Boolean)
      .map(line => ({
        status: line.slice(0, 2).trim() || 'M',
        path: line.slice(3).trim().replace(/^"|"$/g, ''),
      }));
  } catch {
    return [];
  }
}

export function studioLocalApiPlugin(): Plugin {
  return {
    name: 'portfolio-studio-local-api',
    apply: 'serve',
    configureServer(server) {
      const repoRoot = server.config.root;

      server.middlewares.use('/__studio/api', async (req, res, next) => {
        const host = req.headers.host;
        if (!isAllowedLocalHost(host)) {
          sendJson(res, 403, { error: 'Studio local API is restricted to localhost.' });
          return;
        }

        const method = (req.method || 'GET').toUpperCase();
        if (method === 'POST') {
          const origin = req.headers.origin;
          const marker = req.headers['x-studio-request'];
          if (!isAllowedLocalOrigin(origin, host) || marker !== '1') {
            sendJson(res, 403, { error: 'Blocked cross-origin request to local Studio API.' });
            return;
          }
        }

        const parsedUrl = new URL(req.url || '/', `http://${host}`);
        const route = parsedUrl.pathname.replace(/\/+$/, '') || '/';

        try {
          if (method === 'GET' && route === '/status') {
            const repo = getRepoInfo(repoRoot);
            sendJson(res, 200, {
              mode: 'local',
              branch: repo.branch,
              repo,
              dirtyFiles: getDirtyContentFiles(repoRoot),
            });
            return;
          }

          if (method === 'GET' && route === '/workspace') {
            const repo = getRepoInfo(repoRoot);
            const workspace = readLocalWorkspace(repoRoot, repo);
            sendJson(res, 200, workspace);
            return;
          }

          if (method === 'POST' && route === '/save') {
            const buf = await readBodyBuffer(req, MAX_JSON_BYTES);
            const payload = JSON.parse(buf.toString('utf8')) as {
              path: string;
              content: string;
              oldPath?: string;
            };
            const savedPath = writeSafeContentFile(repoRoot, payload.path, payload.content);
            if (payload.oldPath && payload.oldPath !== payload.path) {
              deleteSafeContentFile(repoRoot, payload.oldPath);
            }
            const validation = validateLocalContent(repoRoot);
            sendJson(res, 200, {
              ok: true,
              path: savedPath,
              validation,
              dirtyFiles: getDirtyContentFiles(repoRoot),
            });
            return;
          }

          if (method === 'POST' && route === '/delete') {
            const buf = await readBodyBuffer(req, MAX_JSON_BYTES);
            const payload = JSON.parse(buf.toString('utf8')) as { path: string };
            deleteSafeContentFile(repoRoot, payload.path);
            const validation = validateLocalContent(repoRoot);
            sendJson(res, 200, {
              ok: true,
              validation,
              dirtyFiles: getDirtyContentFiles(repoRoot),
            });
            return;
          }

          if (method === 'POST' && route === '/upload') {
            const filename = decodeURIComponent(String(req.headers['x-file-name'] || 'upload.png'));
            const targetHeader = String(req.headers['x-media-target'] || '');
            const target = targetHeader === 'images' || targetHeader === 'files' ? targetHeader : undefined;
            const folder = decodeURIComponent(String(req.headers['x-media-folder'] || ''));
            const bytes = await readBodyBuffer(req, MAX_UPLOAD_BYTES);
            const asset = saveSafeMediaUpload(repoRoot, filename, bytes, { target, folder });
            sendJson(res, 200, {
              ok: true,
              asset,
              dirtyFiles: getDirtyContentFiles(repoRoot),
            });
            return;
          }

          if (method === 'POST' && route === '/delete-media') {
            const buf = await readBodyBuffer(req, MAX_JSON_BYTES);
            const payload = JSON.parse(buf.toString('utf8')) as { path: string };
            deleteSafeMediaFile(repoRoot, payload.path);
            sendJson(res, 200, {
              ok: true,
              dirtyFiles: getDirtyContentFiles(repoRoot),
            });
            return;
          }

          if (method === 'POST' && route === '/validate') {
            sendJson(res, 200, validateLocalContent(repoRoot));
            return;
          }

          if (method === 'POST' && route === '/publish') {
            const buf = await readBodyBuffer(req, MAX_JSON_BYTES);
            const payload = JSON.parse(buf.toString('utf8') || '{}') as { message?: string };
            const validation = validateLocalContent(repoRoot);
            if (!validation.ok) {
              sendJson(res, 400, { error: validation.errors.join(' '), validation });
              return;
            }

            const dirty = getDirtyContentFiles(repoRoot);
            if (dirty.length === 0) {
              sendJson(res, 400, { error: 'No content or media changes to publish.' });
              return;
            }

            const commitMsg = (payload.message || '').trim() || `Update portfolio content (${dirty.length} files)`;
            runGit(repoRoot, ['add', '--', 'content', 'public']);
            runGit(repoRoot, ['commit', '-m', commitMsg]);
            const sha = runGit(repoRoot, ['rev-parse', 'HEAD']);
            const repo = getRepoInfo(repoRoot);
            runGit(repoRoot, ['push', 'origin', repo.branch]);

            sendJson(res, 200, {
              commitSha: sha,
              commitUrl: `https://github.com/${repo.owner}/${repo.name}/commit/${sha}`,
              actionsUrl: `https://github.com/${repo.owner}/${repo.name}/actions`,
              message: commitMsg,
              filesCommitted: dirty.length,
            });
            return;
          }

          next();
        } catch (err) {
          sendJson(res, 400, {
            error: err instanceof Error ? err.message : String(err),
          });
        }
      });
    },
  };
}
