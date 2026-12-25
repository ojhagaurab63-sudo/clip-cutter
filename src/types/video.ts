export type AspectRatioMode = 'original' | '9:16' | '1:1' | '16:9';

export type BackdropMode = 'blur' | 'crop' | 'black';

export type QualityPreset = 'compact' | 'balanced' | 'high';

export type TailMode = 'keep' | 'merge' | 'skip';

export type ClipFilter = 'all' | 'included' | 'ready';

export interface VideoMeta {
  name: string;
  baseName: string;
  size: number;
  type: string;
  duration: number;
  width: number;
  height: number;
  url: string;
  file: File;
}

export interface ClipExportData {
  url: string;
  blob: Blob;
  size: number;
  mimeType: string;
  extension: string;
  fileName: string;
  exportedAt: number;
  aspectRatio: AspectRatioMode;
  quality: QualityPreset;
}

export interface ClipSegment {
  id: string;
  index: number;
  title: string;
  start: number;
  end: number;
  included: boolean;
  thumbnail?: string;
  status: 'idle' | 'queued' | 'exporting' | 'ready' | 'error';
  progress: number;
  error?: string;
  exported?: ClipExportData;
}

export interface ExportSettings {
  clipDuration: number;
  overlap: number;
  tailMode: TailMode;
  rangeStart: number;
  rangeEnd: number;
  aspectRatio: AspectRatioMode;
  backdropMode: BackdropMode;
  quality: QualityPreset;
  showPartOverlay: boolean;
  muted: boolean;
}

export interface RecorderFormatInfo {
  mimeType: string;
  extension: string;
  label: string;
}

export interface BatchExportState {
  active: boolean;
  currentClipId: string | null;
  currentIndex: number;
  totalCount: number;
  clipProgress: number;
  overallProgress: number;
  startedAt: number | null;
  estimatedRemainingSec: number | null;
}
