import type { AspectRatioMode, QualityPreset, RecorderFormatInfo } from '../types/video';

export function formatTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalSec = Math.floor(safe);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatTimeDetailed(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);

  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, exp);
  return `${value >= 100 || exp === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[exp]}`;
}

export function stripExtension(fileName: string): string {
  const lastDot = fileName.lastIndexOf('.');
  return lastDot > 0 ? fileName.slice(0, lastDot) : fileName;
}

export function sanitizeFilename(value: string): string {
  return value
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 72) || 'clip';
}

export function getBitrateForQuality(quality: QualityPreset): number {
  switch (quality) {
    case 'compact':
      return 2_500_000;
    case 'high':
      return 8_000_000;
    case 'balanced':
    default:
      return 5_000_000;
  }
}

export function getOutputDimensions(
  sourceWidth: number,
  sourceHeight: number,
  mode: AspectRatioMode,
  quality: QualityPreset
): { width: number; height: number } {
  const maxLongEdge = quality === 'high' ? 1920 : quality === 'balanced' ? 1280 : 960;
  const makeEven = (n: number) => Math.max(2, Math.round(n / 2) * 2);

  if (mode === '9:16') {
    const height = quality === 'high' ? 1920 : quality === 'balanced' ? 1280 : 960;
    return { width: makeEven((height * 9) / 16), height: makeEven(height) };
  }
  if (mode === '1:1') {
    const side = quality === 'high' ? 1080 : quality === 'balanced' ? 960 : 720;
    return { width: makeEven(side), height: makeEven(side) };
  }
  if (mode === '16:9') {
    const width = quality === 'high' ? 1920 : quality === 'balanced' ? 1280 : 960;
    return { width: makeEven(width), height: makeEven((width * 9) / 16) };
  }

  // Original aspect ratio, capped cleanly for browser encoding stability
  const safeW = Math.max(2, sourceWidth || 1280);
  const safeH = Math.max(2, sourceHeight || 720);
  const longest = Math.max(safeW, safeH);
  const scale = longest > maxLongEdge ? maxLongEdge / longest : 1;
  return {
    width: makeEven(safeW * scale),
    height: makeEven(safeH * scale),
  };
}

export function detectBestRecorderFormat(): RecorderFormatInfo {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'video/webm', extension: 'webm', label: 'WebM' };
  }

  const candidates: RecorderFormatInfo[] = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4', label: 'MP4' },
    { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', extension: 'mp4', label: 'MP4' },
    { mimeType: 'video/mp4', extension: 'mp4', label: 'MP4' },
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm', label: 'WebM (VP9)' },
    { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm', label: 'WebM (VP8)' },
    { mimeType: 'video/webm', extension: 'webm', label: 'WebM' },
  ];

  for (const candidate of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
        return candidate;
      }
    } catch {
      // Continue checking fallbacks
    }
  }

  return { mimeType: '', extension: 'webm', label: 'WebM' };
}
