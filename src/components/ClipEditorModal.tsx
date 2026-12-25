import { useEffect, useState } from 'react';
import { X, Scissors } from 'lucide-react';
import type { ClipSegment } from '../types/video';
import { formatTimeDetailed } from '../utils/format';

interface ClipEditorModalProps {
  clip: ClipSegment;
  videoDuration: number;
  currentPlayhead: number;
  onClose: () => void;
  onSave: (clipId: string, updates: { title: string; start: number; end: number }) => void;
  onSplitInHalf: (clipId: string) => void;
}

export function ClipEditorModal({
  clip,
  videoDuration,
  currentPlayhead,
  onClose,
  onSave,
  onSplitInHalf,
}: ClipEditorModalProps) {
  const [title, setTitle] = useState(clip.title);
  const [start, setStart] = useState(clip.start);
  const [end, setEnd] = useState(clip.end);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const clampStart = (val: number) =>
    Number(Math.max(0, Math.min(val, end - 0.5)).toFixed(2));
  const clampEnd = (val: number) =>
    Number(Math.max(start + 0.5, Math.min(val, videoDuration)).toFixed(2));

  const duration = Math.max(0, end - start);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(clip.id, {
      title: title.trim() || `Part ${clip.index}`,
      start,
      end,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="clip-editor-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-white/[0.12] bg-[#14171D] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
          <div>
            <h2 id="clip-editor-title" className="font-display text-lg font-semibold text-[#F3F5F8]">
              Trim clip #{clip.index}
            </h2>
            <p className="mt-0.5 font-mono text-xs tabular-nums text-[#8B94A3]">
              Length: {duration.toFixed(2)}s · Source: {formatTimeDetailed(videoDuration)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#8B94A3] hover:bg-white/[0.08] hover:text-[#F3F5F8] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div>
            <label htmlFor="clip-title-input" className="block text-xs font-medium text-[#9AA3B2]">
              Clip label
            </label>
            <input
              id="clip-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={60}
              className="mt-1.5 w-full rounded-lg border border-white/[0.12] bg-[#0C0E12] px-3.5 py-2.5 text-sm text-[#F3F5F8] placeholder-[#6B7280] focus:border-[#F59E0B] focus:outline-none"
              placeholder="Part 1"
            />
          </div>

          {/* Start time */}
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="clip-start-slider" className="text-xs font-medium text-[#9AA3B2]">
                Start time
              </label>
              <span className="font-mono text-xs tabular-nums text-[#F3F5F8]">
                {formatTimeDetailed(start)}
              </span>
            </div>
            <input
              id="clip-start-slider"
              type="range"
              min={0}
              max={videoDuration}
              step={0.1}
              value={start}
              onChange={(e) => setStart(clampStart(parseFloat(e.target.value)))}
              className="studio-slider mt-2 w-full"
            />
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {[-1, -0.2, 0.2, 1].map((delta) => (
                <button
                  key={delta}
                  type="button"
                  onClick={() => setStart(clampStart(start + delta))}
                  className="rounded border border-white/[0.1] bg-white/[0.03] px-2.5 py-1 font-mono text-xs tabular-nums text-[#9AA3B2] hover:border-white/25 hover:text-[#F3F5F8] cursor-pointer"
                >
                  {delta > 0 ? `+${delta}s` : `${delta}s`}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setStart(clampStart(currentPlayhead))}
                className="ml-auto rounded border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-2.5 py-1 text-xs font-medium text-[#F59E0B] hover:bg-[#F59E0B]/20 cursor-pointer"
              >
                Use playhead
              </button>
            </div>
          </div>

          {/* End time */}
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="clip-end-slider" className="text-xs font-medium text-[#9AA3B2]">
                End time
              </label>
              <span className="font-mono text-xs tabular-nums text-[#F3F5F8]">
                {formatTimeDetailed(end)}
              </span>
            </div>
            <input
              id="clip-end-slider"
              type="range"
              min={0}
              max={videoDuration}
              step={0.1}
              value={end}
              onChange={(e) => setEnd(clampEnd(parseFloat(e.target.value)))}
              className="studio-slider mt-2 w-full"
            />
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {[-1, -0.2, 0.2, 1].map((delta) => (
                <button
                  key={delta}
                  type="button"
                  onClick={() => setEnd(clampEnd(end + delta))}
                  className="rounded border border-white/[0.1] bg-white/[0.03] px-2.5 py-1 font-mono text-xs tabular-nums text-[#9AA3B2] hover:border-white/25 hover:text-[#F3F5F8] cursor-pointer"
                >
                  {delta > 0 ? `+${delta}s` : `${delta}s`}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setEnd(clampEnd(currentPlayhead))}
                className="ml-auto rounded border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-2.5 py-1 text-xs font-medium text-[#F59E0B] hover:bg-[#F59E0B]/20 cursor-pointer"
              >
                Use playhead
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
            <button
              type="button"
              disabled={duration < 4}
              onClick={() => {
                onSplitInHalf(clip.id);
                onClose();
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-[#9AA3B2] hover:border-white/25 hover:text-[#F3F5F8] disabled:opacity-40 cursor-pointer"
            >
              <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Split in half</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] rounded-lg px-4 py-2 text-sm font-medium text-[#9AA3B2] hover:bg-white/[0.06] hover:text-[#F3F5F8] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-[#F59E0B] px-5 py-2 text-sm font-semibold text-[#0C0E12] hover:bg-[#FBBF24] cursor-pointer"
              >
                Save trim
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
