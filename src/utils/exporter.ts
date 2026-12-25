import JSZip from 'jszip';
import type {
  ClipExportData,
  ClipSegment,
  ExportSettings,
  VideoMeta,
} from '../types/video';
import {
  detectBestRecorderFormat,
  getBitrateForQuality,
  getOutputDimensions,
  sanitizeFilename,
} from './format';

export interface ExportClipParams {
  videoMeta: VideoMeta;
  clip: ClipSegment;
  totalParts: number;
  settings: ExportSettings;
  onProgress: (fraction: number) => void;
  signal: AbortSignal;
}

function drawFramedVideo(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  outW: number,
  outH: number,
  settings: ExportSettings,
  partLabel: string
) {
  const vw = video.videoWidth || outW;
  const vh = video.videoHeight || outH;
  const srcRatio = vw / vh;
  const dstRatio = outW / outH;

  ctx.save();
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, outW, outH);

  const isSameAspect = Math.abs(srcRatio - dstRatio) < 0.02;

  if (isSameAspect || settings.backdropMode === 'crop') {
    // Cover fit (crop edges cleanly to fill target frame)
    let drawW = outW;
    let drawH = outH;
    let dx = 0;
    let dy = 0;

    if (srcRatio > dstRatio) {
      drawW = outH * srcRatio;
      dx = (outW - drawW) / 2;
    } else {
      drawH = outW / srcRatio;
      dy = (outH - drawH) / 2;
    }
    ctx.drawImage(video, dx, dy, drawW, drawH);
  } else {
    // Blurred backdrop for vertical / square reframing
    if (settings.backdropMode === 'blur') {
      ctx.save();
      let bgW = outW;
      let bgH = outH;
      let bx = 0;
      let by = 0;
      if (srcRatio > dstRatio) {
        bgW = outH * srcRatio;
        bx = (outW - bgW) / 2;
      } else {
        bgH = outW / srcRatio;
        by = (outH - bgH) / 2;
      }
      ctx.filter = 'blur(26px) brightness(0.42)';
      ctx.drawImage(video, bx - 24, by - 24, bgW + 48, bgH + 48);
      ctx.restore();
    }

    // Foreground video contained cleanly inside target frame
    let fgW = outW;
    let fgH = outH;
    let fx = 0;
    let fy = 0;

    if (srcRatio > dstRatio) {
      fgH = outW / srcRatio;
      fy = (outH - fgH) / 2;
    } else {
      fgW = outH * srcRatio;
      fx = (outW - fgW) / 2;
    }
    ctx.drawImage(video, fx, fy, fgW, fgH);
  }

  // Optional clean part stamp burn-in for multi-part Reels/Shorts
  if (settings.showPartOverlay && partLabel) {
    const fontSize = Math.max(18, Math.round(Math.min(outW, outH) * 0.036));
    ctx.font = `600 ${fontSize}px "DM Sans", sans-serif`;
    const metrics = ctx.measureText(partLabel);
    const padX = Math.round(fontSize * 0.72);
    const padY = Math.round(fontSize * 0.42);
    const boxW = metrics.width + padX * 2;
    const boxH = fontSize + padY * 2;
    const x = Math.round(outW * 0.05);
    const y = Math.round(outH * 0.05);
    const r = Math.round(boxH * 0.24);

    ctx.fillStyle = 'rgba(12, 14, 18, 0.72)';
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + boxW - r, y);
    ctx.quadraticCurveTo(x + boxW, y, x + boxW, y + r);
    ctx.lineTo(x + boxW, y + boxH - r);
    ctx.quadraticCurveTo(x + boxW, y + boxH, x + boxW - r, y + boxH);
    ctx.lineTo(x + r, y + boxH);
    ctx.quadraticCurveTo(x, y + boxH, x, y + boxH - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#F3F5F8';
    ctx.textBaseline = 'middle';
    ctx.fillText(partLabel, x + padX, y + boxH / 2 + 1);
  }

  ctx.restore();
}

function waitForLoadedMetadata(video: HTMLVideoElement): Promise<void> {
  if (video.readyState >= 1) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onLoaded = () => {
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new Error('Could not decode video file for export.'));
    };
    const cleanup = () => {
      video.removeEventListener('loadedmetadata', onLoaded);
      video.removeEventListener('error', onErr);
    };
    video.addEventListener('loadedmetadata', onLoaded, { once: true });
    video.addEventListener('error', onErr, { once: true });
  });
}

function waitForSeek(video: HTMLVideoElement, targetTime: number): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      video.removeEventListener('seeked', finish);
      clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, 3000);
    if (Math.abs(video.currentTime - targetTime) < 0.03 && video.readyState >= 2) {
      finish();
      return;
    }
    video.addEventListener('seeked', finish, { once: true });
    video.currentTime = Math.max(0, Math.min(targetTime, Math.max(0, video.duration - 0.02)));
  });
}

export async function exportClipToVideoBlob({
  videoMeta,
  clip,
  totalParts,
  settings,
  onProgress,
  signal,
}: ExportClipParams): Promise<ClipExportData> {
  if (signal.aborted) {
    throw new DOMException('Export cancelled', 'AbortError');
  }

  const format = detectBestRecorderFormat();
  const { width, height } = getOutputDimensions(
    videoMeta.width,
    videoMeta.height,
    settings.aspectRatio,
    settings.quality
  );
  const bitrate = getBitrateForQuality(settings.quality);

  const video = document.createElement('video');
  video.src = videoMeta.url;
  video.playsInline = true;
  video.preload = 'auto';
  // Keep unmuted when routing through AudioContext so captured track keeps full stereo audio
  // without playing aloud on user speakers (destinationNode is NOT connected to audioCtx.destination).
  video.muted = settings.muted;
  video.volume = 1;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas context is unavailable.');
  }

  let audioCtx: AudioContext | null = null;
  let canvasStream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let drawTimer: number | null = null;
  let monitorTimer: number | null = null;
  let aborted = false;

  const cleanupMedia = () => {
    if (drawTimer !== null) {
      clearInterval(drawTimer);
      drawTimer = null;
    }
    if (monitorTimer !== null) {
      clearInterval(monitorTimer);
      monitorTimer = null;
    }
    try {
      video.pause();
    } catch {
      // ignore
    }
    if (canvasStream) {
      canvasStream.getTracks().forEach((t) => t.stop());
      canvasStream = null;
    }
    if (audioCtx) {
      audioCtx.close().catch(() => undefined);
      audioCtx = null;
    }
    video.removeAttribute('src');
    video.load();
  };

  const onAbort = () => {
    aborted = true;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // ignore
      }
    }
  };
  signal.addEventListener('abort', onAbort, { once: true });

  try {
    await waitForLoadedMetadata(video);
    if (signal.aborted) {
      throw new DOMException('Export cancelled', 'AbortError');
    }

    const startTime = Math.max(0, Math.min(clip.start, video.duration - 0.1));
    const endTime = Math.max(startTime + 0.2, Math.min(clip.end, video.duration));
    const clipDuration = endTime - startTime;
    const partLabel = `Part ${clip.index} / ${totalParts}`;

    await waitForSeek(video, startTime);
    drawFramedVideo(ctx, video, width, height, settings, partLabel);

    canvasStream = canvas.captureStream(30);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    // Attach original audio track silently via Web Audio API when not muted
    if (!settings.muted) {
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          audioCtx = new AudioCtx();
          if (audioCtx.state === 'suspended') {
            await audioCtx.resume().catch(() => undefined);
          }
          const sourceNode = audioCtx.createMediaElementSource(video);
          const destNode = audioCtx.createMediaStreamDestination();
          sourceNode.connect(destNode);
          const audioTracks = destNode.stream.getAudioTracks();
          if (audioTracks.length > 0) {
            tracks.push(...audioTracks);
          }
        }
      } catch {
        // Fallback: video-only stream if audio routing is blocked on a codec
      }
    }

    const combinedStream = new MediaStream(tracks);
    const recorderOptions: MediaRecorderOptions = {
      videoBitsPerSecond: bitrate,
      audioBitsPerSecond: 128_000,
    };
    if (format.mimeType) {
      recorderOptions.mimeType = format.mimeType;
    }

    recorder = new MediaRecorder(combinedStream, recorderOptions);
    const chunks: BlobPart[] = [];

    const recordingFinished = new Promise<Blob>((resolve, reject) => {
      if (!recorder) {
        reject(new Error('Recorder failed to initialize.'));
        return;
      }
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunks.push(event.data);
        }
      };
      recorder.onerror = () => {
        reject(new Error('Browser video recording encountered an error.'));
      };
      recorder.onstop = () => {
        if (aborted || signal.aborted) {
          reject(new DOMException('Export cancelled', 'AbortError'));
          return;
        }
        const blobMime = recorder?.mimeType || format.mimeType || 'video/webm';
        resolve(new Blob(chunks, { type: blobMime }));
      };
    });

    // Paint frames on a fixed interval so tab throttling pauses less aggressively than rAF
    drawTimer = window.setInterval(() => {
      if (!video.paused && !video.ended) {
        drawFramedVideo(ctx, video, width, height, settings, partLabel);
      }
    }, 33);

    recorder.start(250);
    await video.play();
    onProgress(0.02);

    monitorTimer = window.setInterval(() => {
      if (aborted || signal.aborted) return;
      const elapsed = Math.max(0, video.currentTime - startTime);
      const fraction = Math.max(0, Math.min(0.99, elapsed / clipDuration));
      onProgress(fraction);

      if (video.currentTime >= endTime - 0.04 || video.ended) {
        if (monitorTimer !== null) {
          clearInterval(monitorTimer);
          monitorTimer = null;
        }
        video.pause();
        drawFramedVideo(ctx, video, width, height, settings, partLabel);
        window.setTimeout(() => {
          if (recorder && recorder.state !== 'inactive') {
            recorder.stop();
          }
        }, 80);
      }
    }, 50);

    const blob = await recordingFinished;
    onProgress(1);

    const actualMime = blob.type || format.mimeType || 'video/webm';
    const actualExt = actualMime.includes('mp4') ? 'mp4' : 'webm';
    const safeBase = sanitizeFilename(videoMeta.baseName);
    const paddedIndex = String(clip.index).padStart(String(Math.max(10, totalParts)).length, '0');
    const customPart = sanitizeFilename(clip.title);
    const fileName = `${safeBase}-part-${paddedIndex}-${customPart}.${actualExt}`;
    const url = URL.createObjectURL(blob);

    return {
      url,
      blob,
      size: blob.size,
      mimeType: actualMime,
      extension: actualExt,
      fileName,
      exportedAt: Date.now(),
      aspectRatio: settings.aspectRatio,
      quality: settings.quality,
    };
  } finally {
    signal.removeEventListener('abort', onAbort);
    cleanupMedia();
  }
}

export function triggerDownload(url: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function downloadClipsAsZip(
  clips: ClipSegment[],
  baseName: string,
  onProgress?: (percent: number) => void
): Promise<void> {
  const readyClips = clips.filter((c) => c.exported?.blob);
  if (!readyClips.length) return;

  const zip = new JSZip();
  for (const clip of readyClips) {
    if (clip.exported) {
      zip.file(clip.exported.fileName, clip.exported.blob);
    }
  }

  const zipBlob = await zip.generateAsync(
    { type: 'blob', compression: 'STORE' },
    (meta) => {
      onProgress?.(meta.percent);
    }
  );

  const url = URL.createObjectURL(zipBlob);
  triggerDownload(url, `${sanitizeFilename(baseName)}-clips.zip`);
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
