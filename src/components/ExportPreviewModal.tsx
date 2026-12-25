import { useEffect } from 'react';
import { X, Download } from 'lucide-react';
import type { ClipSegment } from '../types/video';
import { formatBytes } from '../utils/format';

interface ExportPreviewModalProps {
  clip: ClipSegment;
  onClose: () => void;
  onDownload: () => void;
}

export function ExportPreviewModal({
  clip,
  onClose,
  onDownload,
}: ExportPreviewModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (!clip.exported) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-preview-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl overflow-hidden rounded-2xl border border-white/[0.12] bg-[#14171D] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="min-w-0">
            <h2 id="export-preview-title" className="truncate font-display text-base font-semibold text-[#F3F5F8]">
              {clip.exported.fileName}
            </h2>
            <p className="mt-0.5 flex items-center gap-2 font-mono text-xs tabular-nums text-[#8B94A3]">
              <span>{(clip.end - clip.start).toFixed(1)}s</span>
              <span aria-hidden="true">·</span>
              <span>{formatBytes(clip.exported.size)}</span>
              <span aria-hidden="true">·</span>
              <span className="uppercase">{clip.exported.extension}</span>
              <span aria-hidden="true">·</span>
              <span>{clip.exported.aspectRatio === 'original' ? 'Original' : clip.exported.aspectRatio}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#8B94A3] hover:bg-white/[0.08] hover:text-[#F3F5F8] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex max-h-[65vh] items-center justify-center bg-black p-4">
          <video
            src={clip.exported.url}
            controls
            autoPlay
            playsInline
            className="max-h-[58vh] w-auto max-w-full rounded-lg"
          />
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-white/[0.08] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-lg px-4 py-2 text-sm font-medium text-[#9AA3B2] hover:bg-white/[0.06] hover:text-[#F3F5F8] cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={onDownload}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#F59E0B] px-5 py-2 text-sm font-semibold text-[#0C0E12] hover:bg-[#FBBF24] cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download clip</span>
          </button>
        </div>
      </div>
    </div>
  );
}
