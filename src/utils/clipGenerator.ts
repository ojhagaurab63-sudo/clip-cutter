import type { ClipSegment, TailMode } from '../types/video';

let clipIdCounter = 1;

export function makeClipId(): string {
  clipIdCounter += 1;
  return `clip-${Date.now()}-${clipIdCounter}`;
}

export interface SliceOptions {
  totalDuration: number;
  clipDuration: number;
  overlap?: number;
  tailMode?: TailMode;
  rangeStart?: number;
  rangeEnd?: number;
  baseName?: string;
}

export function generateClipSegments(options: SliceOptions): ClipSegment[] {
  const safeTotal = Math.max(0, options.totalDuration);
  const segLength = Math.max(2, Math.min(options.clipDuration, safeTotal || options.clipDuration));
  const overlap = Math.max(0, Math.min(options.overlap ?? 0, segLength - 1));
  const tailMode: TailMode = options.tailMode ?? 'keep';

  const windowStart = Math.max(0, Math.min(options.rangeStart ?? 0, safeTotal));
  const rawEnd = options.rangeEnd ?? safeTotal;
  const windowEnd = Math.max(windowStart, Math.min(rawEnd, safeTotal));
  const effectiveDuration = windowEnd - windowStart;

  if (effectiveDuration <= 0.25) {
    return [];
  }

  const step = Math.max(1, segLength - overlap);
  const rawBounds: Array<{ start: number; end: number }> = [];

  let cursor = windowStart;
  const shortThreshold = Math.min(5, segLength * 0.25);

  while (cursor < windowEnd - 0.1) {
    const remaining = windowEnd - cursor;
    const isLast = remaining <= segLength + 0.05;

    if (isLast) {
      if (rawBounds.length > 0 && remaining < shortThreshold) {
        if (tailMode === 'merge') {
          rawBounds[rawBounds.length - 1].end = windowEnd;
          break;
        }
        if (tailMode === 'skip') {
          break;
        }
      }
      rawBounds.push({ start: cursor, end: windowEnd });
      break;
    }

    const end = Math.min(cursor + segLength, windowEnd);
    rawBounds.push({ start: cursor, end });
    cursor += step;
  }

  return rawBounds.map((bounds, idx) => ({
    id: makeClipId(),
    index: idx + 1,
    title: `Part ${idx + 1}`,
    start: Number(bounds.start.toFixed(2)),
    end: Number(bounds.end.toFixed(2)),
    included: true,
    status: 'idle',
    progress: 0,
  }));
}

export function reindexClips(clips: ClipSegment[]): ClipSegment[] {
  return clips.map((clip, idx) => {
    const isDefaultTitle = /^Part \d+$/.test(clip.title.trim());
    return {
      ...clip,
      index: idx + 1,
      title: isDefaultTitle ? `Part ${idx + 1}` : clip.title,
    };
  });
}

function waitForEvent(target: EventTarget, event: string, timeoutMs = 4000): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      target.removeEventListener(event, done);
      clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(done, timeoutMs);
    target.addEventListener(event, done, { once: true });
  });
}

/**
 * Generates lightweight JPEG frame thumbnails for clips using a single
 * dedicated offscreen <video> element so the main preview never flickers.
 */
export async function generateClipThumbnails(
  videoUrl: string,
  clips: ClipSegment[],
  onThumbnail: (clipId: string, dataUrl: string) => void,
  signal: AbortSignal
): Promise<void> {
  if (!clips.length || signal.aborted) return;

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = videoUrl;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  try {
    if (video.readyState < 1) {
      await waitForEvent(video, 'loadedmetadata', 8000);
    }
    if (signal.aborted) return;

    const srcW = video.videoWidth || 640;
    const srcH = video.videoHeight || 360;
    const thumbW = 360;
    const thumbH = Math.max(120, Math.round((srcH / srcW) * thumbW));
    canvas.width = thumbW;
    canvas.height = thumbH;

    for (const clip of clips) {
      if (signal.aborted) break;
      const targetTime = Math.max(
        0,
        Math.min(video.duration - 0.05, clip.start + Math.min(2, (clip.end - clip.start) * 0.25))
      );

      const seekPromise = waitForEvent(video, 'seeked', 3500);
      video.currentTime = targetTime;
      await seekPromise;

      if (signal.aborted) break;
      try {
        ctx.drawImage(video, 0, 0, thumbW, thumbH);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        onThumbnail(clip.id, dataUrl);
      } catch {
        // Ignore single-frame capture failures
      }
    }
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
}
