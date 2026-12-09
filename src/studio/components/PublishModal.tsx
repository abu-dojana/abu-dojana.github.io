import { useEffect, useState } from 'preact/hooks';
import type {
  DeployRunStatus,
  PendingChangeSummary,
  PublishResult,
  StudioMode,
  ValidationResult,
} from '../types';
import { CheckIcon, CloseIcon, CloudIcon, ExternalIcon } from './Icons';

interface PublishModalProps {
  open: boolean;
  mode: StudioMode;
  siteUrl: string;
  changes: PendingChangeSummary[];
  validation: ValidationResult | null;
  onPublish: (message: string) => Promise<PublishResult>;
  onDiscardAll?: () => Promise<void>;
  onPollDeploy?: () => Promise<DeployRunStatus | null>;
  onClose: () => void;
}

export function PublishModal({
  open,
  mode,
  siteUrl,
  changes,
  validation,
  onPublish,
  onDiscardAll,
  onPollDeploy,
  onClose,
}: PublishModalProps) {
  const [message, setMessage] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<PublishResult | null>(null);
  const [deploy, setDeploy] = useState<DeployRunStatus | null>(null);

  useEffect(() => {
    if (!open) {
      setError('');
      setResult(null);
      setDeploy(null);
    } else {
      const defaultMsg =
        changes.length === 1
          ? `Update ${changes[0].label}`
          : `Update portfolio content (${changes.length} files)`;
      setMessage(defaultMsg);
    }
  }, [open, changes.length]);

  useEffect(() => {
    if (!result || !onPollDeploy) return;
    let active = true;
    const tick = async () => {
      const status = await onPollDeploy();
      if (active && status) setDeploy(status);
    };
    const timer = window.setInterval(() => void tick(), 5000);
    const first = window.setTimeout(() => void tick(), 2500);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.clearTimeout(first);
    };
  }, [result, onPollDeploy]);

  if (!open) return null;

  const handlePublish = async () => {
    setError('');
    setPublishing(true);
    try {
      const res = await onPublish(message);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div class="st-modal-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div class="st-modal" role="dialog" aria-modal="true" aria-label="Publish to live website">
        <header class="st-drawer-head">
          <div>
            <h2>Publish to Live Website</h2>
            <p class="st-muted">
              {mode === 'local'
                ? 'Commits content & media changes locally and pushes to GitHub.'
                : 'Commits all staged changes & uploads to GitHub in one single atomic commit.'}
            </p>
          </div>
          <button type="button" class="st-icon-btn" onClick={onClose} aria-label="Close">
            <CloseIcon />
          </button>
        </header>

        <div class="st-modal-body st-stack">
          {result ? (
            <div class="st-publish-success">
              <div class="st-success-badge"><CheckIcon size={18} /> Published to GitHub!</div>
              <p>
                Committed <strong>{result.filesCommitted}</strong> file{result.filesCommitted === 1 ? '' : 's'} (
                <code>{result.commitSha.slice(0, 7)}</code>). GitHub Actions is now building and deploying your site.
              </p>
              {deploy && (
                <div class="st-deploy-pill">
                  <span>
                    Deploy status:{' '}
                    <strong>
                      {deploy.status === 'completed'
                        ? deploy.conclusion === 'success'
                          ? 'Live ✓'
                          : `Finished (${deploy.conclusion || 'check logs'})`
                        : deploy.status === 'in_progress'
                          ? 'Building & deploying...'
                          : 'Queued...'}
                    </strong>
                  </span>
                  <a href={deploy.htmlUrl} target="_blank" rel="noopener noreferrer">View log ↗</a>
                </div>
              )}
              <div class="st-row-gap">
                <a class="st-btn st-btn-primary" href={siteUrl} target="_blank" rel="noopener noreferrer">
                  Open Live Site <ExternalIcon size={14} />
                </a>
                <a class="st-btn" href={result.actionsUrl} target="_blank" rel="noopener noreferrer">
                  GitHub Actions <ExternalIcon size={14} />
                </a>
                <button type="button" class="st-btn" onClick={onClose}>Done</button>
              </div>
            </div>
          ) : (
            <>
              {validation && !validation.ok && (
                <div class="st-alert-error">
                  <strong>Fix before publishing:</strong>
                  <ul>
                    {validation.errors.map((err, i) => <li key={i}>{err}</li>)}
                  </ul>
                </div>
              )}

              {validation?.ok && (
                <div class="st-alert-ok">
                  <CheckIcon size={15} /> All content, slugs, and blocks passed validation.
                </div>
              )}

              <div class="st-changes-box">
                <div class="st-changes-head">
                  <strong>Pending changes ({changes.length})</strong>
                  {mode === 'github' && changes.length > 0 && onDiscardAll && (
                    <button
                      type="button"
                      class="st-link-danger"
                      onClick={() => {
                        if (window.confirm('Discard all unpublished browser drafts and reload from GitHub?')) {
                          void onDiscardAll().then(onClose);
                        }
                      }}
                    >
                      Discard drafts
                    </button>
                  )}
                </div>
                {changes.length === 0 ? (
                  <p class="st-muted">Everything is already published and up to date.</p>
                ) : (
                  <ul class="st-changes-list">
                    {changes.map(c => (
                      <li key={c.path}>
                        <span class={`st-change-tag ${c.action === 'delete' ? 'is-del' : 'is-up'}`}>
                          {c.action === 'delete' ? 'DEL' : 'MOD'}
                        </span>
                        <code>{c.path}</code>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <label class="st-field">
                <span>Commit note</span>
                <input
                  type="text"
                  value={message}
                  placeholder="Describe your update..."
                  onInput={e => setMessage((e.currentTarget as HTMLInputElement).value)}
                />
              </label>

              {error && <p class="st-error-text">{error}</p>}

              <div class="st-modal-foot">
                <button type="button" class="st-btn" onClick={onClose}>Cancel</button>
                <button
                  type="button"
                  class="st-btn st-btn-primary"
                  disabled={publishing || changes.length === 0 || Boolean(validation && !validation.ok)}
                  onClick={() => void handlePublish()}
                >
                  <CloudIcon size={15} /> {publishing ? 'Publishing...' : 'Publish to Live Site'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
