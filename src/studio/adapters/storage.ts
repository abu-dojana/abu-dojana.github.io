import type {
  DeployRunStatus,
  PendingChangeSummary,
  PublishResult,
  StudioMediaAsset,
  StudioMode,
  StudioWorkspace,
  ValidationResult,
} from '../types';

export interface UploadOptions {
  target?: 'images' | 'files';
  folder?: string;
}

export interface StudioAdapter {
  readonly mode: StudioMode;
  readonly label: string;
  loadWorkspace(): Promise<StudioWorkspace>;
  saveTextFile(path: string, content: string, label: string, oldPath?: string): Promise<void>;
  deleteFile(path: string, label: string, kind: 'content' | 'media'): Promise<void>;
  uploadMedia(file: File, options?: UploadOptions): Promise<StudioMediaAsset>;
  getPendingChanges(): Promise<PendingChangeSummary[]>;
  discardPendingChanges?(): Promise<void>;
  validate(workspace: StudioWorkspace): Promise<ValidationResult>;
  publish(message: string, workspace: StudioWorkspace): Promise<PublishResult>;
  getLatestDeployStatus?(): Promise<DeployRunStatus | null>;
  getPreviewUrlForAsset?(assetUrl: string): string;
}
