import {
  Play,
  Download,
  Scissors,
  Trash2,
  Eye,
  Film,
  Check,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import type { ClipSegment } from '../types/video';
import { formatBytes, formatTime } from '../utils/format';

interface ClipCardProps {
  clip: ClipSegment;
  isActive: boolean;
  isExportBusy: boolean;
  onSelect: () => void;
  onToggleInclude: () => void;
  onEdit: () => void;
  onExportSingle: () => void;
  onDownload: () => void;
  onPreviewExport: () => void;
  onDelete: () => void;
}

export function ClipCard({
  clip,
  isActive,
  isExportBusy,
  onSelect,
  onToggleInclude,
  onEdit,
  onExportSingle,
  onDownload,
  onPreviewExport,
  onDelete,
}: ClipCardProps) {
  const duration = Math.max(0, clip.end - clip.start);

  return (
    <article
      className={`group flex flex-col overflow-hidden rounded-xl border transition-colors ${
        isActive
          ? 'border-[#F59E0B] bg-[#171B23]'
          : 'border-white/[0.08] bg-[#14171D] hover:border-white/20'
      } ${!clip.included ? 'opacity-60' : ''}`}
    >
      {/* Thumbnail Preview */}
      <button
        type="button"
        onClick={onSelect}
        className="relative aspect-video w-full overflow-hidden bg-[#0C0E12] text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F59E0B]"
        aria-label={`Preview ${clip.title}`}
      >
        {clip.thumbnail ? (
          <img
            src={clip.thumbnail}
            alt={`Frame preview for ${clip.title}`}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[#101319] text-[#4B5563]">
            <Film className="h-6 w-6" aria-hidden="true" />
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />

        {/* Play affordance */}
        <div
          className={`absolute inset-0 flex items-center justify-center transition-opacity ${
            isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0C0E12]/80 text-[#F3F5F8] border border-white/20">
            <Play className="h-4 w-4 fill-current ml-0.5" aria-hidden="true" />
          </span>
        </div>

        {/* Bottom timecode overlay */}
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between px-2.5 pb-2 font-mono text-[11px] tabular-nums text-[#F3F5F8]">
          <span>
            {formatTime(clip.start)} – {formatTime(clip.end)}
          </span>
          <span>{duration.toFixed(1)}s</span>
        </div>
      </button>

      {/* Content */}
      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2.5">
            <button
              type="button"
              role="checkbox"
              aria-checked={clip.included}
              aria-label={`Include ${clip.title} in batch export`}
              onClick={onToggleInclude}
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
                clip.included
                  ? 'border-[#F59E0B] bg-[#F59E0B] text-[#0C0E12]'
                  : 'border-white/25 bg-transparent text-transparent hover:border-white/50'
              }`}
            >
              <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
            </button>
            <h3 className="truncate text-sm font-medium text-[#F3F5F8]">
              {clip.title}
            </h3>
          </div>
          <span className="font-mono text-xs tabular-nums text-[#6B7280] shrink-0">
            #{String(clip.index).padStart(2, '0')}
          </span>
        </div>

        {/* Clean unboxed metadata / export state */}
        <div className="mt-2 min-h-[20px] text-xs">
          {clip.status === 'exporting' && (
            <div>
              <div className="flex items-center justify-between text-[#F59E0B]">
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  Rendering
                </span>
                <span className="font-mono tabular-nums">
                  {Math.round(clip.progress * 100)}%
                </span>
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-[#F59E0B] transition-all duration-100"
                  style={{ width: `${Math.round(clip.progress * 100)}%` }}
                />
              </div>
            </div>
          )}

          {clip.status === 'queued' && (
            <p className="text-[#8B94A3]">Queued for export</p>
          )}

          {clip.status === 'ready' && clip.exported && (
            <p className="flex items-center gap-1.5 text-[#4ADE80]">
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Ready</span>
              <span aria-hidden="true" className="text-white/25">·</span>
              <span className="font-mono tabular-nums text-[#9AA3B2]">
                {formatBytes(clip.exported.size)}
              </span>
              <span aria-hidden="true" className="text-white/25">·</span>
              <span className="uppercase text-[#9AA3B2]">
                {clip.exported.extension}
              </span>
            </p>
          )}

          {clip.status === 'error' && (
            <p className="flex items-center gap-1.5 text-[#FCA5A5] truncate" title={clip.error}>
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{clip.error || 'Export failed'}</span>
            </p>
          )}

          {clip.status === 'idle' && (
            <p className="text-[#6B7280] flex items-center gap-1.5">
              <span>{clip.included ? 'Included' : 'Skipped'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{duration.toFixed(1)}s</span>
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onEdit}
              title="Trim clip timing"
              aria-label={`Trim ${clip.title}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#8B94A3] transition-colors hover:bg-white/[0.08] hover:text-[#F3F5F8] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
            >
              <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            {clip.status === 'ready' && clip.exported && (
              <button
                type="button"
                onClick={onPreviewExport}
                title="Preview exported file"
                aria-label={`Preview exported ${clip.title}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#8B94A3] transition-colors hover:bg-white/[0.08] hover:text-[#F3F5F8] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onDelete}
              title="Delete clip"
              aria-label={`Delete ${clip.title}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#8B94A3] transition-colors hover:bg-[#DC2626]/15 hover:text-[#FCA5A5] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {clip.status === 'ready' && clip.exported ? (
            <button
              type="button"
              onClick={onDownload}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#F59E0B] px-3 py-1.5 text-xs font-semibold text-[#0C0E12] transition-colors hover:bg-[#FBBF24] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isExportBusy || clip.status === 'exporting'}
              onClick={onExportSingle}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-white/[0.14] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#F3F5F8] transition-colors hover:border-[#F59E0B]/60 hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{clip.status === 'exporting' ? 'Exporting' : 'Export clip'}</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
