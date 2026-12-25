import { useRef, useState } from 'react';
import type { ClipSegment } from '../types/video';
import { formatTime } from '../utils/format';

interface TimelineBarProps {
  duration: number;
  currentTime: number;
  clips: ClipSegment[];
  activeClipId: string | null;
  onSeek: (time: number) => void;
  onSelectClip: (clipId: string) => void;
}

export function TimelineBar({
  duration,
  currentTime,
  clips,
  activeClipId,
  onSeek,
  onSelectClip,
}: TimelineBarProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPercent, setHoverPercent] = useState<number>(0);

  const safeDuration = Math.max(0.01, duration);
  const playheadPercent = Math.max(0, Math.min(100, (currentTime / safeDuration) * 100));

  const getTimeFromClientX = (clientX: number): { time: number; pct: number } => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return { time: 0, pct: 0 };
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return { time: pct * safeDuration, pct: pct * 100 };
  };

  const handleTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const { time } = getTimeFromClientX(e.clientX);
    onSeek(time);
    const matching = clips.find((c) => time >= c.start && time <= c.end);
    if (matching) {
      onSelectClip(matching.id);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const { time, pct } = getTimeFromClientX(e.clientX);
    setHoverTime(time);
    setHoverPercent(pct);
  };

  // Generate clean ruler ticks
  const tickCount = Math.min(10, Math.max(4, Math.floor(safeDuration / 30)));
  const ticks = Array.from({ length: tickCount + 1 }, (_, i) => (safeDuration / tickCount) * i);

  return (
    <div className="select-none rounded-xl border border-white/[0.08] bg-[#14171D] p-4">
      <div className="mb-2 flex items-center justify-between text-xs text-[#8B94A3]">
        <span className="font-mono tabular-nums text-[#F3F5F8]">
          {formatTime(currentTime)} / {formatTime(duration)}
        </span>
        <span className="font-mono tabular-nums">
          {clips.length} segments on timeline
        </span>
      </div>

      {/* Ruler labels */}
      <div className="relative mb-1.5 flex items-center justify-between font-mono text-[11px] tabular-nums text-[#6B7280]">
        {ticks.map((t, idx) => (
          <span key={idx} className={idx === ticks.length - 1 ? 'text-right' : ''}>
            {formatTime(t)}
          </span>
        ))}
      </div>

      {/* Segmented Track */}
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Video timeline scrubber"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(currentTime)}
        onClick={handleTrackClick}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverTime(null)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            onSeek(Math.max(0, currentTime - 5));
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            onSeek(Math.min(duration, currentTime + 5));
          }
        }}
        className="relative h-14 w-full overflow-hidden rounded-lg bg-[#0C0E12] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
      >
        {clips.map((clip, i) => {
          const leftPct = (clip.start / safeDuration) * 100;
          const widthPct = Math.max(0.4, ((clip.end - clip.start) / safeDuration) * 100);
          const isActive = clip.id === activeClipId;
          const isReady = clip.status === 'ready';

          return (
            <button
              key={clip.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectClip(clip.id);
                onSeek(clip.start);
              }}
              title={`${clip.title} (${formatTime(clip.start)} – ${formatTime(clip.end)})`}
              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
              className={`group absolute inset-y-1 flex flex-col justify-between overflow-hidden rounded-[5px] border px-1.5 py-1 text-left transition-colors cursor-pointer ${
                isActive
                  ? 'z-10 border-[#F59E0B] bg-[#F59E0B]/20'
                  : !clip.included
                    ? 'border-white/[0.06] bg-white/[0.02] opacity-40 hover:opacity-70'
                    : isReady
                      ? 'border-[#16A34A]/60 bg-[#16A34A]/15 hover:bg-[#16A34A]/25'
                      : i % 2 === 0
                        ? 'border-white/[0.12] bg-[#1C212B] hover:border-white/30'
                        : 'border-white/[0.10] bg-[#171B23] hover:border-white/30'
              }`}
            >
              {widthPct >= 5 && (
                <span className="truncate font-mono text-[10px] font-medium tabular-nums text-[#F3F5F8]">
                  {clip.index}
                </span>
              )}
              {clip.status === 'exporting' && (
                <div
                  className="h-0.5 rounded-full bg-[#F59E0B] transition-all"
                  style={{ width: `${Math.round(clip.progress * 100)}%` }}
                />
              )}
            </button>
          );
        })}

        {/* Hover Tooltip Line */}
        {hoverTime !== null && (
          <div
            className="pointer-events-none absolute inset-y-0 z-20 w-px bg-white/40"
            style={{ left: `${hoverPercent}%` }}
          >
            <div className="absolute -top-0.5 left-1/2 -translate-x-1/2 rounded bg-[#0C0E12]/90 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[#F3F5F8] border border-white/15">
              {formatTime(hoverTime)}
            </div>
          </div>
        )}

        {/* Playhead */}
        <div
          className="pointer-events-none absolute inset-y-0 z-30 w-0.5 bg-[#F59E0B]"
          style={{ left: `${playheadPercent}%` }}
        >
          <div className="absolute -top-0.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-[#F59E0B]" />
        </div>
      </div>
    </div>
  );
}
