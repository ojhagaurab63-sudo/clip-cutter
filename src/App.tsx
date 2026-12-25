import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Scissors,
  Plus,
  Download,
  FolderArchive,
  X,
  Upload,
  Volume2,
  VolumeX,
  Repeat,
  RotateCcw,
  Loader2,
  Check,
  Search,
} from 'lucide-react';
import { Header } from './components/Header';
import { LandingUpload } from './components/LandingUpload';
import { TimelineBar } from './components/TimelineBar';
import { ClipCard } from './components/ClipCard';
import { ClipEditorModal } from './components/ClipEditorModal';
import { ExportPreviewModal } from './components/ExportPreviewModal';
import type {
  AspectRatioMode,
  BackdropMode,
  BatchExportState,
  ClipFilter,
  ClipSegment,
  ExportSettings,
  QualityPreset,
  TailMode,
  VideoMeta,
} from './types/video';
import {
  detectBestRecorderFormat,
  formatBytes,
  formatTime,
  stripExtension,
} from './utils/format';
import {
  generateClipSegments,
  generateClipThumbnails,
  makeClipId,
  reindexClips,
} from './utils/clipGenerator';
import {
  downloadClipsAsZip,
  exportClipToVideoBlob,
  triggerDownload,
} from './utils/exporter';

const PREFS_KEY = 'sliceframe_prefs_v1';

const DURATION_PRESETS = [15, 30, 45, 60, 90];
const OVERLAP_PRESETS = [0, 2, 3, 5];
const ASPECT_OPTIONS: Array<{ value: AspectRatioMode; label: string }> = [
  { value: 'original', label: 'Original' },
  { value: '9:16', label: '9:16' },
  { value: '1:1', label: '1:1' },
  { value: '16:9', label: '16:9' },
];
const BACKDROP_OPTIONS: Array<{ value: BackdropMode; label: string }> = [
  { value: 'blur', label: 'Blurred fill' },
  { value: 'crop', label: 'Crop center' },
  { value: 'black', label: 'Black bars' },
];
const QUALITY_OPTIONS: Array<{ value: QualityPreset; label: string; hint: string }> = [
  { value: 'compact', label: 'Compact', hint: '2.5 Mbps' },
  { value: 'balanced', label: 'Balanced', hint: '5 Mbps' },
  { value: 'high', label: 'High', hint: '8 Mbps' },
];
const TAIL_OPTIONS: Array<{ value: TailMode; label: string }> = [
  { value: 'keep', label: 'Keep short tail' },
  { value: 'merge', label: 'Merge into last' },
  { value: 'skip', label: 'Skip short tail' },
];

interface SavedPrefs {
  clipDuration: number;
  overlap: number;
  tailMode: TailMode;
  aspectRatio: AspectRatioMode;
  backdropMode: BackdropMode;
  quality: QualityPreset;
  showPartOverlay: boolean;
  muted: boolean;
}

const DEFAULT_PREFS: SavedPrefs = {
  clipDuration: 30,
  overlap: 0,
  tailMode: 'keep',
  aspectRatio: 'original',
  backdropMode: 'blur',
  quality: 'balanced',
  showPartOverlay: false,
  muted: false,
};

function loadSavedPrefs(): SavedPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<SavedPrefs>;
    return {
      clipDuration:
        typeof parsed.clipDuration === 'number' && parsed.clipDuration >= 5 && parsed.clipDuration <= 300
          ? parsed.clipDuration
          : DEFAULT_PREFS.clipDuration,
      overlap:
        typeof parsed.overlap === 'number' && parsed.overlap >= 0 && parsed.overlap <= 15
          ? parsed.overlap
          : DEFAULT_PREFS.overlap,
      tailMode:
        parsed.tailMode === 'keep' || parsed.tailMode === 'merge' || parsed.tailMode === 'skip'
          ? parsed.tailMode
          : DEFAULT_PREFS.tailMode,
      aspectRatio:
        parsed.aspectRatio === 'original' ||
        parsed.aspectRatio === '9:16' ||
        parsed.aspectRatio === '1:1' ||
        parsed.aspectRatio === '16:9'
          ? parsed.aspectRatio
          : DEFAULT_PREFS.aspectRatio,
      backdropMode:
        parsed.backdropMode === 'blur' || parsed.backdropMode === 'crop' || parsed.backdropMode === 'black'
          ? parsed.backdropMode
          : DEFAULT_PREFS.backdropMode,
      quality:
        parsed.quality === 'compact' || parsed.quality === 'balanced' || parsed.quality === 'high'
          ? parsed.quality
          : DEFAULT_PREFS.quality,
      showPartOverlay: Boolean(parsed.showPartOverlay),
      muted: Boolean(parsed.muted),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export default function App() {
  const initialPrefs = useMemo(() => loadSavedPrefs(), []);
  const recorderFormat = useMemo(() => detectBestRecorderFormat(), []);

  const [videoMeta, setVideoMeta] = useState<VideoMeta | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [clips, setClips] = useState<ClipSegment[]>([]);
  const [activeClipId, setActiveClipId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopActiveClip, setLoopActiveClip] = useState(true);
  const [previewMuted, setPreviewMuted] = useState(false);

  const [settings, setSettings] = useState<ExportSettings>({
    ...initialPrefs,
    rangeStart: 0,
    rangeEnd: 0,
  });
  const [customSecondsInput, setCustomSecondsInput] = useState(String(initialPrefs.clipDuration));

  const [filter, setFilter] = useState<ClipFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingClipId, setEditingClipId] = useState<string | null>(null);
  const [previewExportClipId, setPreviewExportClipId] = useState<string | null>(null);
  const [zipBusy, setZipBusy] = useState(false);
  const [zipProgress, setZipProgress] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const [batchExport, setBatchExport] = useState<BatchExportState>({
    active: false,
    currentClipId: null,
    currentIndex: 0,
    totalCount: 0,
    clipProgress: 0,
    overallProgress: 0,
    startedAt: null,
    estimatedRemainingSec: null,
  });

  const videoRef = useRef<HTMLVideoElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const thumbAbortRef = useRef<AbortController | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Persist user preferences in localStorage
  useEffect(() => {
    const toSave: SavedPrefs = {
      clipDuration: settings.clipDuration,
      overlap: settings.overlap,
      tailMode: settings.tailMode,
      aspectRatio: settings.aspectRatio,
      backdropMode: settings.backdropMode,
      quality: settings.quality,
      showPartOverlay: settings.showPartOverlay,
      muted: settings.muted,
    };
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(toSave));
    } catch {
      // Ignore storage quota issues
    }
  }, [settings]);

  // Revoke object URLs safely on unmount
  useEffect(() => {
    return () => {
      thumbAbortRef.current?.abort();
      exportAbortRef.current?.abort();
      if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const revokeClipExports = useCallback((list: ClipSegment[]) => {
    for (const c of list) {
      if (c.exported?.url) {
        URL.revokeObjectURL(c.exported.url);
      }
    }
  }, []);

  const runThumbnails = useCallback((url: string, clipList: ClipSegment[]) => {
    thumbAbortRef.current?.abort();
    const controller = new AbortController();
    thumbAbortRef.current = controller;

    generateClipThumbnails(
      url,
      clipList,
      (clipId, dataUrl) => {
        if (controller.signal.aborted) return;
        setClips((prev) =>
          prev.map((c) => (c.id === clipId ? { ...c, thumbnail: dataUrl } : c))
        );
      },
      controller.signal
    ).catch(() => undefined);
  }, []);

  const handleLoadFile = useCallback(
    (file: File) => {
      setUploadError(null);
      if (!file.type.startsWith('video/') && !/\.(mp4|mov|webm|m4v|mkv|ogv)$/i.test(file.name)) {
        setUploadError('Please select a valid video file (MP4, MOV, WebM, or M4V).');
        return;
      }

      // Cancel active export if switching video
      if (batchExport.active) {
        exportAbortRef.current?.abort();
      }
      thumbAbortRef.current?.abort();

      const nextUrl = URL.createObjectURL(file);
      const probe = document.createElement('video');
      probe.preload = 'metadata';
      probe.muted = true;
      probe.playsInline = true;
      probe.src = nextUrl;

      const onLoaded = () => {
        const duration = probe.duration;
        if (!Number.isFinite(duration) || duration <= 0) {
          URL.revokeObjectURL(nextUrl);
          setUploadError('Could not read the duration of this video. Try converting it to MP4 or WebM.');
          return;
        }

        const nextMeta: VideoMeta = {
          name: file.name,
          baseName: stripExtension(file.name),
          size: file.size,
          type: file.type || 'video/mp4',
          duration,
          width: probe.videoWidth || 1280,
          height: probe.videoHeight || 720,
          url: nextUrl,
          file,
        };

        setVideoMeta((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return nextMeta;
        });

        setClips((prev) => {
          revokeClipExports(prev);
          return [];
        });

        const nextSettings: ExportSettings = {
          ...settings,
          rangeStart: 0,
          rangeEnd: Number(duration.toFixed(2)),
        };
        setSettings(nextSettings);

        const generated = generateClipSegments({
          totalDuration: duration,
          clipDuration: nextSettings.clipDuration,
          overlap: nextSettings.overlap,
          tailMode: nextSettings.tailMode,
          rangeStart: 0,
          rangeEnd: duration,
          baseName: nextMeta.baseName,
        });

        setClips(generated);
        setActiveClipId(generated[0]?.id ?? null);
        setCurrentTime(0);
        setIsPlaying(false);
        setFilter('all');
        setSearchQuery('');
        showToast(`Created ${generated.length} clips of ${nextSettings.clipDuration}s`);
        runThumbnails(nextUrl, generated);

        probe.removeAttribute('src');
        probe.load();
      };

      const onError = () => {
        URL.revokeObjectURL(nextUrl);
        setUploadError('This browser cannot decode that video format. Try MP4 (H.264) or WebM.');
        probe.removeAttribute('src');
        probe.load();
      };

      probe.addEventListener('loadedmetadata', onLoaded, { once: true });
      probe.addEventListener('error', onError, { once: true });
    },
    [batchExport.active, revokeClipExports, runThumbnails, settings, showToast]
  );

  // Re-slice all clips whenever slicing parameters change explicitly
  const resliceClips = useCallback(
    (overrides?: Partial<ExportSettings>) => {
      if (!videoMeta) return;
      const merged: ExportSettings = { ...settings, ...overrides };
      setSettings(merged);

      const generated = generateClipSegments({
        totalDuration: videoMeta.duration,
        clipDuration: merged.clipDuration,
        overlap: merged.overlap,
        tailMode: merged.tailMode,
        rangeStart: merged.rangeStart,
        rangeEnd: merged.rangeEnd > 0 ? merged.rangeEnd : videoMeta.duration,
        baseName: videoMeta.baseName,
      });

      setClips((prev) => {
        revokeClipExports(prev);
        return generated;
      });
      setActiveClipId(generated[0]?.id ?? null);
      if (videoRef.current && generated[0]) {
        videoRef.current.currentTime = generated[0].start;
        setCurrentTime(generated[0].start);
      }
      runThumbnails(videoMeta.url, generated);
      showToast(`Split into ${generated.length} clip${generated.length === 1 ? '' : 's'}`);
    },
    [revokeClipExports, runThumbnails, settings, showToast, videoMeta]
  );

  const activeClip = useMemo(
    () => clips.find((c) => c.id === activeClipId) ?? null,
    [clips, activeClipId]
  );

  const includedCount = useMemo(
    () => clips.filter((c) => c.included).length,
    [clips]
  );

  const readyCount = useMemo(
    () => clips.filter((c) => c.status === 'ready' && Boolean(c.exported)).length,
    [clips]
  );

  const readyIncludedCount = useMemo(
    () => clips.filter((c) => c.included && c.status === 'ready' && Boolean(c.exported)).length,
    [clips]
  );

  const hasStaleExports = useMemo(() => {
    return clips.some(
      (c) =>
        c.exported &&
        (c.exported.aspectRatio !== settings.aspectRatio || c.exported.quality !== settings.quality)
    );
  }, [clips, settings.aspectRatio, settings.quality]);

  const filteredClips = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clips.filter((c) => {
      if (filter === 'included' && !c.included) return false;
      if (filter === 'ready' && c.status !== 'ready') return false;
      if (q) {
        const range = `${formatTime(c.start)} ${formatTime(c.end)}`;
        return (
          c.title.toLowerCase().includes(q) ||
          String(c.index).includes(q) ||
          range.includes(q)
        );
      }
      return true;
    });
  }, [clips, filter, searchQuery]);

  // Preview playback helpers
  const seekTo = useCallback((time: number) => {
    const video = videoRef.current;
    if (!video || !videoMeta) return;
    const clamped = Math.max(0, Math.min(time, videoMeta.duration));
    video.currentTime = clamped;
    setCurrentTime(clamped);
  }, [videoMeta]);

  const handleSelectClip = useCallback(
    (clipId: string) => {
      const target = clips.find((c) => c.id === clipId);
      if (!target) return;
      setActiveClipId(target.id);
      seekTo(target.start);
    },
    [clips, seekTo]
  );

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      if (activeClip && (video.currentTime < activeClip.start || video.currentTime >= activeClip.end - 0.1)) {
        video.currentTime = activeClip.start;
      }
      video.play().catch(() => undefined);
    } else {
      video.pause();
    }
  }, [activeClip]);

  const jumpRelativeClip = useCallback(
    (direction: -1 | 1) => {
      if (!clips.length) return;
      const idx = clips.findIndex((c) => c.id === activeClipId);
      const nextIdx = idx === -1 ? 0 : Math.max(0, Math.min(clips.length - 1, idx + direction));
      handleSelectClip(clips[nextIdx].id);
    },
    [activeClipId, clips, handleSelectClip]
  );

  // Split active clip at current playhead
  const handleSplitAtPlayhead = useCallback(() => {
    if (!videoMeta) return;
    const idx = clips.findIndex((c) => currentTime > c.start + 0.8 && currentTime < c.end - 0.8);
    if (idx === -1) {
      showToast('Move playhead inside a clip (at least 0.8s from edges) to split.');
      return;
    }
    const target = clips[idx];
    const splitPoint = Number(currentTime.toFixed(2));
    if (target.exported?.url) URL.revokeObjectURL(target.exported.url);

    const first: ClipSegment = {
      ...target,
      end: splitPoint,
      status: 'idle',
      progress: 0,
      exported: undefined,
    };
    const second: ClipSegment = {
      id: makeClipId(),
      index: target.index + 1,
      title: `Part ${target.index + 1}`,
      start: splitPoint,
      end: target.end,
      included: target.included,
      status: 'idle',
      progress: 0,
    };

    const updated = reindexClips([
      ...clips.slice(0, idx),
      first,
      second,
      ...clips.slice(idx + 1),
    ]);
    setClips(updated);
    setActiveClipId(second.id);
    runThumbnails(videoMeta.url, [first, second]);
    showToast(`Split clip at ${formatTime(splitPoint)}`);
  }, [clips, currentTime, runThumbnails, showToast, videoMeta]);

  const handleAddCustomClip = useCallback(() => {
    if (!videoMeta) return;
    const start = Math.max(0, Math.min(currentTime, videoMeta.duration - 2));
    const end = Math.min(videoMeta.duration, start + Math.min(settings.clipDuration, 30));
    const newClip: ClipSegment = {
      id: makeClipId(),
      index: clips.length + 1,
      title: `Clip ${clips.length + 1}`,
      start: Number(start.toFixed(2)),
      end: Number(end.toFixed(2)),
      included: true,
      status: 'idle',
      progress: 0,
    };
    const updated = reindexClips([...clips, newClip]);
    setClips(updated);
    setActiveClipId(newClip.id);
    setEditingClipId(newClip.id);
    runThumbnails(videoMeta.url, [newClip]);
  }, [clips, currentTime, runThumbnails, settings.clipDuration, videoMeta]);

  const handleSaveClipEdit = useCallback(
    (clipId: string, updates: { title: string; start: number; end: number }) => {
      if (!videoMeta) return;
      const existing = clips.find((c) => c.id === clipId);
      if (!existing) return;

      const timingChanged =
        Math.abs(existing.start - updates.start) > 0.05 ||
        Math.abs(existing.end - updates.end) > 0.05;
      if (timingChanged && existing.exported?.url) {
        URL.revokeObjectURL(existing.exported.url);
      }

      const updated: ClipSegment = {
        ...existing,
        title: updates.title,
        start: updates.start,
        end: updates.end,
        status: timingChanged ? 'idle' : existing.status,
        progress: timingChanged ? 0 : existing.progress,
        exported: timingChanged ? undefined : existing.exported,
      };

      setClips((prev) => prev.map((c) => (c.id === clipId ? updated : c)));
      if (timingChanged) {
        runThumbnails(videoMeta.url, [updated]);
      }
      showToast('Clip updated');
    },
    [clips, runThumbnails, showToast, videoMeta]
  );

  const handleSplitClipInHalf = useCallback(
    (clipId: string) => {
      if (!videoMeta) return;
      const idx = clips.findIndex((c) => c.id === clipId);
      if (idx === -1) return;
      const target = clips[idx];
      const mid = Number(((target.start + target.end) / 2).toFixed(2));
      if (target.exported?.url) URL.revokeObjectURL(target.exported.url);

      const first: ClipSegment = {
        ...target,
        end: mid,
        status: 'idle',
        progress: 0,
        exported: undefined,
      };
      const second: ClipSegment = {
        id: makeClipId(),
        index: target.index + 1,
        title: `Part ${target.index + 1}`,
        start: mid,
        end: target.end,
        included: target.included,
        status: 'idle',
        progress: 0,
      };

      const updated = reindexClips([
        ...clips.slice(0, idx),
        first,
        second,
        ...clips.slice(idx + 1),
      ]);
      setClips(updated);
      runThumbnails(videoMeta.url, [first, second]);
      showToast('Clip split into two parts');
    },
    [clips, runThumbnails, showToast, videoMeta]
  );

  const handleDeleteClip = useCallback(
    (clipId: string) => {
      setClips((prev) => {
        const target = prev.find((c) => c.id === clipId);
        if (target?.exported?.url) URL.revokeObjectURL(target.exported.url);
        const next = reindexClips(prev.filter((c) => c.id !== clipId));
        if (activeClipId === clipId) {
          setActiveClipId(next[0]?.id ?? null);
        }
        return next;
      });
    },
    [activeClipId]
  );

  const handleToggleInclude = useCallback((clipId: string) => {
    setClips((prev) =>
      prev.map((c) => (c.id === clipId ? { ...c, included: !c.included } : c))
    );
  }, []);

  const handleSelectAllIncluded = useCallback((included: boolean) => {
    setClips((prev) => prev.map((c) => ({ ...c, included })));
  }, []);

  // Keyboard shortcuts inside studio
  useEffect(() => {
    if (!videoMeta || editingClipId || previewExportClipId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key.toLowerCase() === 'j') {
        jumpRelativeClip(-1);
      } else if (e.key.toLowerCase() === 'l') {
        jumpRelativeClip(1);
      } else if (e.key.toLowerCase() === 's') {
        handleSplitAtPlayhead();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    editingClipId,
    handleSplitAtPlayhead,
    jumpRelativeClip,
    previewExportClipId,
    togglePlay,
    videoMeta,
  ]);

  // Single clip export
  const handleExportSingle = useCallback(
    async (clipId: string) => {
      if (!videoMeta || batchExport.active) return;
      const target = clips.find((c) => c.id === clipId);
      if (!target) return;

      // Pause preview so browser hardware decoder focuses smoothly on export
      videoRef.current?.pause();
      const controller = new AbortController();
      exportAbortRef.current = controller;

      const startedAt = Date.now();
      setBatchExport({
        active: true,
        currentClipId: target.id,
        currentIndex: 1,
        totalCount: 1,
        clipProgress: 0,
        overallProgress: 0,
        startedAt,
        estimatedRemainingSec: Math.round(target.end - target.start),
      });

      setClips((prev) =>
        prev.map((c) =>
          c.id === target.id
            ? { ...c, status: 'exporting', progress: 0, error: undefined }
            : c
        )
      );

      try {
        const exported = await exportClipToVideoBlob({
          videoMeta,
          clip: target,
          totalParts: clips.length,
          settings,
          signal: controller.signal,
          onProgress: (fraction) => {
            setClips((prev) =>
              prev.map((c) =>
                c.id === target.id ? { ...c, progress: fraction } : c
              )
            );
            const remaining = Math.max(0, Math.round((target.end - target.start) * (1 - fraction)));
            setBatchExport((prev) => ({
              ...prev,
              clipProgress: fraction,
              overallProgress: fraction,
              estimatedRemainingSec: remaining,
            }));
          },
        });

        setClips((prev) =>
          prev.map((c) => {
            if (c.id !== target.id) return c;
            if (c.exported?.url) URL.revokeObjectURL(c.exported.url);
            return { ...c, status: 'ready', progress: 1, exported };
          })
        );
        showToast(`${target.title} exported (${formatBytes(exported.size)})`);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setClips((prev) =>
            prev.map((c) =>
              c.id === target.id ? { ...c, status: 'idle', progress: 0 } : c
            )
          );
          showToast('Export cancelled');
        } else {
          const message = err instanceof Error ? err.message : 'Export failed';
          setClips((prev) =>
            prev.map((c) =>
              c.id === target.id
                ? { ...c, status: 'error', progress: 0, error: message }
                : c
            )
          );
          showToast(message);
        }
      } finally {
        exportAbortRef.current = null;
        setBatchExport({
          active: false,
          currentClipId: null,
          currentIndex: 0,
          totalCount: 0,
          clipProgress: 0,
          overallProgress: 0,
          startedAt: null,
          estimatedRemainingSec: null,
        });
      }
    },
    [batchExport.active, clips, settings, showToast, videoMeta]
  );

  // Batch export all included clips sequentially
  const handleExportAll = useCallback(async () => {
    if (!videoMeta || batchExport.active) return;
    const targets = clips.filter((c) => c.included);
    if (!targets.length) {
      showToast('Select at least one clip to export.');
      return;
    }

    const totalSec = targets.reduce((sum, c) => sum + Math.max(0, c.end - c.start), 0);
    let completedSec = 0;

    videoRef.current?.pause();
    const controller = new AbortController();
    exportAbortRef.current = controller;

    const targetIds = new Set(targets.map((t) => t.id));
    setClips((prev) =>
      prev.map((c) => (targetIds.has(c.id) ? { ...c, status: 'queued', progress: 0, error: undefined } : c))
    );

    const startedAt = Date.now();
    setBatchExport({
      active: true,
      currentClipId: targets[0].id,
      currentIndex: 1,
      totalCount: targets.length,
      clipProgress: 0,
      overallProgress: 0,
      startedAt,
      estimatedRemainingSec: Math.round(totalSec),
    });

    let succeeded = 0;
    try {
      for (let i = 0; i < targets.length; i += 1) {
        if (controller.signal.aborted) break;
        const clip = targets[i];
        const clipDur = Math.max(0, clip.end - clip.start);

        setClips((prev) =>
          prev.map((c) => (c.id === clip.id ? { ...c, status: 'exporting', progress: 0 } : c))
        );

        try {
          const exported = await exportClipToVideoBlob({
            videoMeta,
            clip,
            totalParts: clips.length,
            settings,
            signal: controller.signal,
            onProgress: (fraction) => {
              const overall = totalSec > 0 ? (completedSec + clipDur * fraction) / totalSec : 0;
              const remaining = Math.max(0, Math.round(totalSec - (completedSec + clipDur * fraction)));
              setClips((prev) =>
                prev.map((c) => (c.id === clip.id ? { ...c, progress: fraction } : c))
              );
              setBatchExport({
                active: true,
                currentClipId: clip.id,
                currentIndex: i + 1,
                totalCount: targets.length,
                clipProgress: fraction,
                overallProgress: overall,
                startedAt,
                estimatedRemainingSec: remaining,
              });
            },
          });

          completedSec += clipDur;
          succeeded += 1;
          setClips((prev) =>
            prev.map((c) => {
              if (c.id !== clip.id) return c;
              if (c.exported?.url) URL.revokeObjectURL(c.exported.url);
              return { ...c, status: 'ready', progress: 1, exported };
            })
          );
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            throw err;
          }
          const message = err instanceof Error ? err.message : 'Export failed';
          completedSec += clipDur;
          setClips((prev) =>
            prev.map((c) =>
              c.id === clip.id ? { ...c, status: 'error', progress: 0, error: message } : c
            )
          );
        }
      }
      showToast(`Exported ${succeeded} of ${targets.length} clips`);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setClips((prev) =>
          prev.map((c) =>
            c.status === 'queued' || c.status === 'exporting'
              ? { ...c, status: 'idle', progress: 0 }
              : c
          )
        );
        showToast('Batch export cancelled');
      }
    } finally {
      exportAbortRef.current = null;
      setBatchExport({
        active: false,
        currentClipId: null,
        currentIndex: 0,
        totalCount: 0,
        clipProgress: 0,
        overallProgress: 0,
        startedAt: null,
        estimatedRemainingSec: null,
      });
    }
  }, [batchExport.active, clips, settings, showToast, videoMeta]);

  const handleDownloadZip = useCallback(async () => {
    if (!videoMeta || readyCount === 0 || zipBusy) return;
    setZipBusy(true);
    setZipProgress(0);
    try {
      await downloadClipsAsZip(clips, videoMeta.baseName, (pct) => {
        setZipProgress(Math.round(pct));
      });
      showToast('ZIP archive downloaded');
    } catch {
      showToast('Failed to build ZIP archive.');
    } finally {
      setZipBusy(false);
    }
  }, [clips, readyCount, showToast, videoMeta, zipBusy]);

  const handleHeaderPrimary = useCallback(() => {
    if (!videoMeta) {
      const uploadSection = document.getElementById('upload');
      uploadSection?.scrollIntoView({ behavior: 'smooth' });
      const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]');
      fileInput?.click();
      return;
    }
    if (readyIncludedCount === includedCount && includedCount > 0) {
      handleDownloadZip();
    } else {
      handleExportAll();
    }
  }, [handleDownloadZip, handleExportAll, includedCount, readyIncludedCount, videoMeta]);

  const handleNavigate = useCallback((sectionId: string) => {
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const handleResetProject = useCallback(() => {
    if (batchExport.active) {
      exportAbortRef.current?.abort();
    }
    thumbAbortRef.current?.abort();
    setClips((prev) => {
      revokeClipExports(prev);
      return [];
    });
    setVideoMeta((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
    setActiveClipId(null);
    setCurrentTime(0);
    setIsPlaying(false);
  }, [batchExport.active, revokeClipExports]);

  const editingClip = useMemo(
    () => clips.find((c) => c.id === editingClipId) ?? null,
    [clips, editingClipId]
  );

  const previewExportClip = useMemo(
    () => clips.find((c) => c.id === previewExportClipId) ?? null,
    [clips, previewExportClipId]
  );

  // Compute CSS preview framing class to mirror exported aspect ratio live
  const previewFrameStyle = useMemo(() => {
    if (settings.aspectRatio === '9:16') return { aspectRatio: '9 / 16', maxHeight: '420px' };
    if (settings.aspectRatio === '1:1') return { aspectRatio: '1 / 1', maxHeight: '420px' };
    if (settings.aspectRatio === '16:9') return { aspectRatio: '16 / 9', maxHeight: '420px' };
    return { aspectRatio: videoMeta ? `${videoMeta.width} / ${videoMeta.height}` : '16 / 9', maxHeight: '420px' };
  }, [settings.aspectRatio, videoMeta]);

  const showReframeBackdrop =
    videoMeta &&
    settings.aspectRatio !== 'original' &&
    settings.backdropMode !== 'crop';

  return (
    <div className="min-h-screen bg-[#0C0E12] text-[#F3F5F8]">
      <Header
        hasVideo={Boolean(videoMeta)}
        isExporting={batchExport.active}
        readyCount={readyIncludedCount}
        includedCount={includedCount}
        onBrandClick={handleResetProject}
        onUploadClick={handleHeaderPrimary}
        onExportAllClick={handleHeaderPrimary}
        onNavigate={handleNavigate}
      />

      {!videoMeta ? (
        <LandingUpload onFileSelected={handleLoadFile} errorMessage={uploadError} />
      ) : (
        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
          {/* Active File Summary Bar */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
            <div className="min-w-0">
              <h1 className="truncate font-display text-xl font-semibold tracking-tight text-[#F3F5F8]">
                {videoMeta.name}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs tabular-nums text-[#8B94A3]">
                <span>{formatTime(videoMeta.duration)}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {videoMeta.width}×{videoMeta.height}
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatBytes(videoMeta.size)}</span>
                <span aria-hidden="true">·</span>
                <span>Output: {recorderFormat.label}</span>
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                ref={replaceInputRef}
                type="file"
                accept="video/*,.mp4,.mov,.webm,.m4v,.mkv,.ogv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleLoadFile(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={batchExport.active}
                onClick={() => replaceInputRef.current?.click()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#14171D] px-3.5 py-2 text-xs font-medium text-[#D1D5DB] transition-colors hover:border-white/25 hover:text-[#F3F5F8] disabled:opacity-40 whitespace-nowrap cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Replace video</span>
              </button>
            </div>
          </div>

          {/* Studio Stage: Preview + Settings Panel */}
          <section id="studio" className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            {/* Left: Video Player & Transport */}
            <div className="lg:col-span-8 space-y-4">
              <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#08090C]">
                <div className="flex min-h-[300px] sm:min-h-[420px] items-center justify-center p-4">
                  <div
                    className="relative w-full overflow-hidden rounded-lg bg-black flex items-center justify-center mx-auto"
                    style={previewFrameStyle}
                  >
                    {/* Live blurred backdrop preview when reframing */}
                    {showReframeBackdrop && settings.backdropMode === 'blur' && (
                      <div
                        className="pointer-events-none absolute inset-0 scale-125 bg-center bg-cover opacity-40 blur-2xl"
                        style={
                          activeClip?.thumbnail
                            ? { backgroundImage: `url(${activeClip.thumbnail})` }
                            : undefined
                        }
                      />
                    )}

                    <video
                      ref={videoRef}
                      src={videoMeta.url}
                      playsInline
                      muted={previewMuted}
                      onPlay={() => setIsPlaying(true)}
                      onPause={() => setIsPlaying(false)}
                      onTimeUpdate={() => {
                        const v = videoRef.current;
                        if (!v) return;
                        setCurrentTime(v.currentTime);
                        if (activeClip && loopActiveClip && !v.paused && v.currentTime >= activeClip.end) {
                          v.currentTime = activeClip.start;
                        }
                      }}
                      onClick={togglePlay}
                      className={`relative z-10 h-full w-full cursor-pointer ${
                        settings.aspectRatio !== 'original' && settings.backdropMode === 'crop'
                          ? 'object-cover'
                          : 'object-contain'
                      }`}
                    />

                    {/* Live Part Label Overlay Preview */}
                    {settings.showPartOverlay && activeClip && (
                      <div className="pointer-events-none absolute left-3 top-3 z-20 rounded-md bg-[#0C0E12]/75 px-2.5 py-1 text-xs font-semibold text-[#F3F5F8] backdrop-blur-sm">
                        Part {activeClip.index} / {clips.length}
                      </div>
                    )}
                  </div>
                </div>

                {/* Transport Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] bg-[#14171D] px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => jumpRelativeClip(-1)}
                      title="Previous clip (J)"
                      aria-label="Previous clip"
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-[#9AA3B2] hover:bg-white/[0.08] hover:text-[#F3F5F8] cursor-pointer"
                    >
                      <SkipBack className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={togglePlay}
                      aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
                      className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F59E0B] text-[#0C0E12] hover:bg-[#FBBF24] cursor-pointer"
                    >
                      {isPlaying ? (
                        <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                      ) : (
                        <Play className="h-4 w-4 fill-current ml-0.5" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpRelativeClip(1)}
                      title="Next clip (L)"
                      aria-label="Next clip"
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-[#9AA3B2] hover:bg-white/[0.08] hover:text-[#F3F5F8] cursor-pointer"
                    >
                      <SkipForward className="h-4 w-4" aria-hidden="true" />
                    </button>

                    <div className="ml-2 font-mono text-xs tabular-nums text-[#F3F5F8]">
                      {formatTime(currentTime)}
                      {activeClip && (
                        <span className="ml-2 text-[#8B94A3]">
                          · {activeClip.title} ({formatTime(activeClip.start)}–{formatTime(activeClip.end)})
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setLoopActiveClip((prev) => !prev)}
                      title="Loop selected clip"
                      className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                        loopActiveClip
                          ? 'bg-[#F59E0B]/15 text-[#F59E0B]'
                          : 'text-[#8B94A3] hover:bg-white/[0.06] hover:text-[#F3F5F8]'
                      }`}
                    >
                      <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Loop clip</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMuted((prev) => !prev)}
                      aria-label={previewMuted ? 'Unmute preview' : 'Mute preview'}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#8B94A3] hover:bg-white/[0.06] hover:text-[#F3F5F8] cursor-pointer"
                    >
                      {previewMuted ? (
                        <VolumeX className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleSplitAtPlayhead}
                      title="Split clip at current playhead (S)"
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[0.12] px-2.5 text-xs font-medium text-[#D1D5DB] hover:border-[#F59E0B]/60 hover:text-[#F3F5F8] whitespace-nowrap cursor-pointer"
                    >
                      <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Split here</span>
                    </button>
                  </div>
                </div>
              </div>

              <TimelineBar
                duration={videoMeta.duration}
                currentTime={currentTime}
                clips={clips}
                activeClipId={activeClipId}
                onSeek={seekTo}
                onSelectClip={handleSelectClip}
              />
            </div>

            {/* Right: Slicing & Export Settings Panel */}
            <aside
              id="settings"
              className="lg:col-span-4 rounded-2xl border border-white/[0.08] bg-[#14171D] p-5 space-y-5"
            >
              <div>
                <h2 className="font-display text-base font-semibold text-[#F3F5F8]">
                  Split settings
                </h2>
                <p className="mt-0.5 text-xs text-[#8B94A3]">
                  Auto-slice your full video or customize overlap and framing.
                </p>
              </div>

              {/* Clip Duration */}
              <div>
                <label className="block text-xs font-medium text-[#9AA3B2]">
                  Clip length (seconds)
                </label>
                <div className="mt-2 grid grid-cols-5 gap-1.5">
                  {DURATION_PRESETS.map((sec) => {
                    const active = settings.clipDuration === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        disabled={batchExport.active}
                        onClick={() => {
                          setCustomSecondsInput(String(sec));
                          resliceClips({ clipDuration: sec });
                        }}
                        className={`min-h-[36px] rounded-md font-mono text-xs font-medium tabular-nums transition-colors cursor-pointer disabled:opacity-40 ${
                          active
                            ? 'bg-[#F59E0B] text-[#0C0E12]'
                            : 'border border-white/[0.1] bg-[#0C0E12] text-[#9AA3B2] hover:border-white/25 hover:text-[#F3F5F8]'
                        }`}
                      >
                        {sec}s
                      </button>
                    );
                  })}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const parsed = Number(customSecondsInput);
                    if (!Number.isFinite(parsed) || parsed < 5 || parsed > 300) {
                      showToast('Enter a duration between 5 and 300 seconds.');
                      return;
                    }
                    resliceClips({ clipDuration: Math.round(parsed) });
                  }}
                  className="mt-2 flex items-center gap-2"
                >
                  <input
                    type="number"
                    min={5}
                    max={300}
                    value={customSecondsInput}
                    onChange={(e) => setCustomSecondsInput(e.target.value)}
                    aria-label="Custom clip length in seconds"
                    className="w-full rounded-md border border-white/[0.1] bg-[#0C0E12] px-3 py-1.5 font-mono text-xs tabular-nums text-[#F3F5F8] focus:border-[#F59E0B] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={batchExport.active}
                    className="min-h-[32px] rounded-md border border-white/[0.14] px-3 text-xs font-medium text-[#D1D5DB] hover:border-white/30 hover:text-[#F3F5F8] whitespace-nowrap cursor-pointer disabled:opacity-40"
                  >
                    Apply
                  </button>
                </form>
              </div>

              {/* Overlap */}
              <div>
                <label className="block text-xs font-medium text-[#9AA3B2]">
                  Overlap between clips
                </label>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {OVERLAP_PRESETS.map((ov) => (
                    <button
                      key={ov}
                      type="button"
                      disabled={batchExport.active}
                      onClick={() => resliceClips({ overlap: ov })}
                      className={`min-h-[34px] rounded-md font-mono text-xs tabular-nums transition-colors cursor-pointer disabled:opacity-40 ${
                        settings.overlap === ov
                          ? 'bg-white text-[#0C0E12] font-semibold'
                          : 'border border-white/[0.1] bg-[#0C0E12] text-[#9AA3B2] hover:border-white/25 hover:text-[#F3F5F8]'
                      }`}
                    >
                      {ov === 0 ? 'None' : `${ov}s`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tail Handling */}
              <div>
                <label htmlFor="tail-mode-select" className="block text-xs font-medium text-[#9AA3B2]">
                  Final short clip
                </label>
                <select
                  id="tail-mode-select"
                  disabled={batchExport.active}
                  value={settings.tailMode}
                  onChange={(e) => resliceClips({ tailMode: e.target.value as TailMode })}
                  className="mt-1.5 w-full rounded-md border border-white/[0.1] bg-[#0C0E12] px-3 py-2 text-xs text-[#F3F5F8] focus:border-[#F59E0B] focus:outline-none disabled:opacity-40"
                >
                  {TAIL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="border-t border-white/[0.08] pt-4 space-y-4">
                {/* Aspect Ratio */}
                <div>
                  <label className="block text-xs font-medium text-[#9AA3B2]">
                    Aspect ratio
                  </label>
                  <div className="mt-2 grid grid-cols-4 gap-1.5">
                    {ASPECT_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setSettings((s) => ({ ...s, aspectRatio: opt.value }))}
                        className={`min-h-[34px] rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          settings.aspectRatio === opt.value
                            ? 'bg-[#F59E0B] text-[#0C0E12] font-semibold'
                            : 'border border-white/[0.1] bg-[#0C0E12] text-[#9AA3B2] hover:border-white/25 hover:text-[#F3F5F8]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Reframe Fill */}
                {settings.aspectRatio !== 'original' && (
                  <div>
                    <label className="block text-xs font-medium text-[#9AA3B2]">
                      Frame fill
                    </label>
                    <div className="mt-2 grid grid-cols-3 gap-1.5">
                      {BACKDROP_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setSettings((s) => ({ ...s, backdropMode: opt.value }))}
                          className={`min-h-[34px] rounded-md text-xs font-medium transition-colors cursor-pointer ${
                            settings.backdropMode === opt.value
                              ? 'bg-white text-[#0C0E12] font-semibold'
                              : 'border border-white/[0.1] bg-[#0C0E12] text-[#9AA3B2] hover:border-white/25 hover:text-[#F3F5F8]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Quality */}
                <div>
                  <label className="block text-xs font-medium text-[#9AA3B2]">
                    Export quality
                  </label>
                  <div className="mt-2 grid grid-cols-3 gap-1.5">
                    {QUALITY_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setSettings((s) => ({ ...s, quality: opt.value }))}
                        className={`flex min-h-[42px] flex-col items-center justify-center rounded-md text-xs transition-colors cursor-pointer ${
                          settings.quality === opt.value
                            ? 'bg-white text-[#0C0E12] font-semibold'
                            : 'border border-white/[0.1] bg-[#0C0E12] text-[#9AA3B2] hover:border-white/25 hover:text-[#F3F5F8]'
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span className={`font-mono text-[10px] ${settings.quality === opt.value ? 'text-[#0C0E12]/70' : 'text-[#6B7280]'}`}>
                          {opt.hint}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Part overlay toggle */}
                <div className="flex items-center justify-between pt-1">
                  <div>
                    <p className="text-xs font-medium text-[#D1D5DB]">Stamp part label</p>
                    <p className="text-[11px] text-[#6B7280]">Burns &ldquo;Part 1 / N&rdquo; in top corner</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.showPartOverlay}
                    onClick={() => setSettings((s) => ({ ...s, showPartOverlay: !s.showPartOverlay }))}
                    className={`relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
                      settings.showPartOverlay ? 'bg-[#F59E0B]' : 'bg-white/15'
                    }`}
                  >
                    <span
                      className={`block h-4 w-4 rounded-full bg-white transition-transform ${
                        settings.showPartOverlay ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* Audio toggle */}
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-[#D1D5DB]">Include original audio</p>
                    <p className="text-[11px] text-[#6B7280]">Captured silently during export</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={!settings.muted}
                    onClick={() => setSettings((s) => ({ ...s, muted: !s.muted }))}
                    className={`relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
                      !settings.muted ? 'bg-[#F59E0B]' : 'bg-white/15'
                    }`}
                  >
                    <span
                      className={`block h-4 w-4 rounded-full bg-white transition-transform ${
                        !settings.muted ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {hasStaleExports && (
                <p className="text-xs text-[#FCD34D]">
                  Ratio or quality changed. Re-export clips to apply the new framing.
                </p>
              )}

              {/* Primary Batch Export CTA */}
              <div className="border-t border-white/[0.08] pt-4 space-y-2.5">
                {batchExport.active ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#F59E0B]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        Clip {batchExport.currentIndex} of {batchExport.totalCount}
                      </span>
                      <span className="font-mono tabular-nums text-[#D1D5DB]">
                        {Math.round(batchExport.overallProgress * 100)}%
                        {batchExport.estimatedRemainingSec !== null &&
                          ` · ~${formatTime(batchExport.estimatedRemainingSec)} left`}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full bg-[#F59E0B] transition-all duration-150"
                        style={{ width: `${Math.round(batchExport.overallProgress * 100)}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => exportAbortRef.current?.abort()}
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-white/[0.16] px-4 py-2 text-sm font-medium text-[#F3F5F8] hover:bg-white/[0.06] cursor-pointer"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                      <span>Cancel export</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={includedCount === 0}
                      onClick={handleExportAll}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#F59E0B] px-4 py-2.5 text-sm font-semibold text-[#0C0E12] transition-colors hover:bg-[#FBBF24] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>Export {includedCount} selected clips</span>
                    </button>

                    {readyCount > 0 && (
                      <button
                        type="button"
                        disabled={zipBusy}
                        onClick={handleDownloadZip}
                        className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-white/[0.16] bg-white/[0.04] px-4 py-2 text-sm font-medium text-[#F3F5F8] transition-colors hover:border-[#F59E0B]/60 hover:bg-white/[0.08] disabled:opacity-50 cursor-pointer"
                      >
                        <FolderArchive className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
                        <span>
                          {zipBusy
                            ? `Packing ZIP (${zipProgress}%)`
                            : `Download ${readyCount} ready as ZIP`}
                        </span>
                      </button>
                    )}
                    <p className="text-center text-[11px] text-[#6B7280]">
                      Exports run in real time locally · Zero uploads · Free forever
                    </p>
                  </>
                )}
              </div>
            </aside>
          </section>

          {/* Generated Clips Grid */}
          <section id="clips" className="mt-10 border-t border-white/[0.08] pt-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-2xl font-semibold tracking-tight text-[#F3F5F8]">
                  Clips
                </h2>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs tabular-nums text-[#8B94A3]">
                  <span>{clips.length} total</span>
                  <span aria-hidden="true">·</span>
                  <span>{includedCount} selected</span>
                  <span aria-hidden="true">·</span>
                  <span>{readyCount} ready to download</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Search */}
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Find clip or time..."
                    aria-label="Filter clips"
                    className="h-9 w-44 rounded-lg border border-white/[0.1] bg-[#14171D] pl-8 pr-3 text-xs text-[#F3F5F8] placeholder-[#6B7280] focus:border-[#F59E0B] focus:outline-none"
                  />
                </div>

                {/* Filter Segmented Tabs */}
                <div className="flex items-center gap-1 rounded-lg bg-[#14171D] p-1 border border-white/[0.08]">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'included', label: 'Selected' },
                      { id: 'ready', label: 'Ready' },
                    ] as Array<{ id: ClipFilter; label: string }>
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilter(tab.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        filter === tab.id
                          ? 'bg-white text-[#0C0E12]'
                          : 'text-[#8B94A3] hover:text-[#F3F5F8]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={batchExport.active}
                  onClick={handleAddCustomClip}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#14171D] px-3 text-xs font-medium text-[#D1D5DB] hover:border-white/25 hover:text-[#F3F5F8] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add clip</span>
                </button>
              </div>
            </div>

            {/* Bulk selection utility row */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#8B94A3]">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => handleSelectAllIncluded(true)}
                  className="hover:text-[#F3F5F8] transition-colors cursor-pointer"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectAllIncluded(false)}
                  className="hover:text-[#F3F5F8] transition-colors cursor-pointer"
                >
                  Clear selection
                </button>
                <button
                  type="button"
                  disabled={batchExport.active}
                  onClick={() => resliceClips({ clipDuration: settings.clipDuration })}
                  className="inline-flex items-center gap-1 hover:text-[#F3F5F8] transition-colors disabled:opacity-40 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Reset auto-split</span>
                </button>
              </div>
              <p className="hidden sm:block text-[#6B7280]">
                Shortcuts: Space play · J/L prev/next · S split at playhead
              </p>
            </div>

            {/* Clip Cards Grid */}
            {filteredClips.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-white/[0.12] bg-[#14171D]/50 px-6 py-12 text-center">
                <p className="text-sm font-medium text-[#D1D5DB]">No clips match this filter</p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Adjust your filter or re-split the video to generate segments.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setFilter('all');
                    setSearchQuery('');
                  }}
                  className="mt-4 inline-flex min-h-[36px] items-center rounded-lg border border-white/[0.14] px-4 text-xs font-medium text-[#F3F5F8] hover:border-white/30 cursor-pointer"
                >
                  Show all clips
                </button>
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredClips.map((clip) => (
                  <ClipCard
                    key={clip.id}
                    clip={clip}
                    isActive={clip.id === activeClipId}
                    isExportBusy={batchExport.active}
                    onSelect={() => handleSelectClip(clip.id)}
                    onToggleInclude={() => handleToggleInclude(clip.id)}
                    onEdit={() => setEditingClipId(clip.id)}
                    onExportSingle={() => handleExportSingle(clip.id)}
                    onDownload={() => {
                      if (clip.exported) {
                        triggerDownload(clip.exported.url, clip.exported.fileName);
                      }
                    }}
                    onPreviewExport={() => setPreviewExportClipId(clip.id)}
                    onDelete={() => handleDeleteClip(clip.id)}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Privacy Footer */}
          <footer id="privacy" className="mt-14 border-t border-white/[0.08] py-8">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-[#6B7280]">
              <p>All video splitting and rendering happens locally in your browser. Zero uploads.</p>
              <p className="whitespace-nowrap">SliceFrame · Free & unlimited</p>
            </div>
          </footer>
        </main>
      )}

      {/* Modals */}
      {editingClip && videoMeta && (
        <ClipEditorModal
          clip={editingClip}
          videoDuration={videoMeta.duration}
          currentPlayhead={currentTime}
          onClose={() => setEditingClipId(null)}
          onSave={handleSaveClipEdit}
          onSplitInHalf={handleSplitClipInHalf}
        />
      )}

      {previewExportClip && (
        <ExportPreviewModal
          clip={previewExportClip}
          onClose={() => setPreviewExportClipId(null)}
          onDownload={() => {
            if (previewExportClip.exported) {
              triggerDownload(
                previewExportClip.exported.url,
                previewExportClip.exported.fileName
              );
            }
          }}
        />
      )}

      {/* Subtle feedback toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-lg border border-white/[0.14] bg-[#1A1E26] px-4 py-2.5 text-xs font-medium text-[#F3F5F8] shadow-xl"
        >
          <Check className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
