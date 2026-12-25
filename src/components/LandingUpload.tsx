import { useRef, useState } from 'react';
import { Upload, Scissors, Film, ShieldCheck, Layers, Download, Clapperboard } from 'lucide-react';

interface LandingUploadProps {
  onFileSelected: (file: File) => void;
  errorMessage: string | null;
}

const HERO_IMAGE = '/src/assets/images/studio_filmstrip_hero_1798185959548.jpg';

export function LandingUpload({ onFileSelected, errorMessage }: LandingUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || !files.length) return;
    onFileSelected(files[0]);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <main className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
      {/* Split Hero + Upload Canvas */}
      <section
        id="upload"
        className="grid grid-cols-1 items-stretch gap-8 py-10 lg:grid-cols-12 lg:gap-12 lg:py-16"
      >
        <div className="flex flex-col justify-center lg:col-span-6">
          <p className="text-xs font-medium tracking-wide text-[#F59E0B]">
            Free unlimited video splitter
          </p>
          <h1
            className="mt-3 font-display text-[clamp(2.25rem,4vw,3.5rem)] font-semibold leading-[1.08] tracking-tight text-[#F3F5F8]"
            style={{ textWrap: 'balance' }}
          >
            Cut any long video into 30-second clips
          </h1>
          <p className="mt-4 max-w-[54ch] text-[15px] leading-relaxed text-[#9AA3B2]">
            Drop a podcast, stream, vlog, or lecture and split it into clean 30-second parts ready for Reels, Shorts, and TikTok. Everything runs inside your browser with no file limits, no watermarks, and no uploads.
          </p>

          {/* Drop Zone */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Upload a video file to split into 30-second clips"
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`mt-8 flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-10 text-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
              isDragging
                ? 'border-[#F59E0B] bg-[#F59E0B]/10'
                : 'border-white/20 bg-[#14171D] hover:border-[#F59E0B]/60 hover:bg-[#181C24]'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept="video/*,.mp4,.mov,.webm,.m4v,.mkv,.ogv"
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#F59E0B]/15 text-[#F59E0B]">
              <Upload className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="mt-4 text-base font-medium text-[#F3F5F8]">
              {isDragging ? 'Release to open your video' : 'Drop your video here, or browse'}
            </p>
            <p className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-[#8B94A3]">
              <span>MP4, MOV, WebM, M4V</span>
              <span aria-hidden="true">·</span>
              <span>No size limit</span>
              <span aria-hidden="true">·</span>
              <span>Zero watermarks</span>
            </p>
            <span className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F59E0B] px-5 py-2.5 text-sm font-semibold text-[#0C0E12] transition-colors hover:bg-[#FBBF24]">
              Choose video file
            </span>
          </div>

          {errorMessage && (
            <p
              role="alert"
              className="mt-3 text-sm text-[#FCA5A5]"
            >
              {errorMessage}
            </p>
          )}
        </div>

        {/* Visual Editorial Anchor */}
        <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#14171D] lg:col-span-6 min-h-[300px] lg:min-h-[480px]">
          {!imgFailed ? (
            <img
              src={HERO_IMAGE}
              alt="Matte cinema film reels and aluminum editing dial illuminated by warm amber light"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#1A1E26] via-[#12151B] to-[#0C0E12]">
              <Clapperboard className="h-16 w-16 text-[#F59E0B]/60" aria-hidden="true" />
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0C0E12]/90 via-[#0C0E12]/20 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
            <div className="flex items-center gap-2 text-xs text-[#D1D5DB]">
              <span>Frame-accurate splitting</span>
              <span aria-hidden="true">·</span>
              <span>9:16 vertical export</span>
              <span aria-hidden="true">·</span>
              <span>One-click ZIP</span>
            </div>
            <p className="mt-2 font-display text-xl font-medium text-[#F3F5F8]">
              Turn a 60-minute recording into 120 ready-to-post parts in seconds.
            </p>
          </div>
        </div>
      </section>

      {/* Full-width Studio Specs Row */}
      <section className="grid grid-cols-2 gap-6 border-y border-white/[0.08] py-8 lg:grid-cols-4">
        <div>
          <p className="font-mono text-2xl font-semibold tabular-nums text-[#F3F5F8]">30 sec</p>
          <p className="mt-1 text-sm text-[#8B94A3]">Default clip length (custom 5s–120s)</p>
        </div>
        <div>
          <p className="font-mono text-2xl font-semibold tabular-nums text-[#F3F5F8]">Unlimited</p>
          <p className="mt-1 text-sm text-[#8B94A3]">No daily caps, credits, or sign-ups</p>
        </div>
        <div>
          <p className="font-mono text-2xl font-semibold tabular-nums text-[#F3F5F8]">0 MB sent</p>
          <p className="mt-1 text-sm text-[#8B94A3]">Files never leave your device</p>
        </div>
        <div>
          <p className="font-mono text-2xl font-semibold tabular-nums text-[#F3F5F8]">4 ratios</p>
          <p className="mt-1 text-sm text-[#8B94A3]">Original, 9:16, 1:1, and 16:9 export</p>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="py-16 lg:py-20">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-[#F3F5F8] sm:text-3xl">
          How it works
        </h2>
        <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-3">
          <div className="border-t border-white/[0.12] pt-5">
            <p className="font-mono text-xs text-[#F59E0B]">01</p>
            <h3 className="mt-2 font-display text-lg font-medium text-[#F3F5F8]">
              Select any long video
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#8B94A3]">
              Open an MP4, MOV, or WebM straight from your phone or computer. Your video loads instantaneously with zero upload wait.
            </p>
          </div>
          <div className="border-t border-white/[0.12] pt-5">
            <p className="font-mono text-xs text-[#F59E0B]">02</p>
            <h3 className="mt-2 font-display text-lg font-medium text-[#F3F5F8]">
              Fine-tune clips and framing
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#8B94A3]">
              Every 30-second segment appears on the timeline with live previews. Trim edges, add overlap, split at the playhead, or switch to 9:16 vertical.
            </p>
          </div>
          <div className="border-t border-white/[0.12] pt-5">
            <p className="font-mono text-xs text-[#F59E0B]">03</p>
            <h3 className="mt-2 font-display text-lg font-medium text-[#F3F5F8]">
              Export individually or as ZIP
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#8B94A3]">
              Render clean clips with original stereo audio and optional part labels. Save individual clips or bundle everything into a single ZIP file.
            </p>
          </div>
        </div>
      </section>

      {/* Capabilities */}
      <section id="features" className="border-t border-white/[0.08] py-16 lg:py-20">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[#F3F5F8] sm:text-3xl">
              Built for creators who post in parts
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#8B94A3]">
              Everything you need to slice long recordings into clean, consistent social clips without paying for cloud render credits.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:col-span-8">
            <div className="flex gap-4">
              <Scissors className="mt-0.5 h-5 w-5 shrink-0 text-[#F59E0B]" aria-hidden="true" />
              <div>
                <h3 className="text-base font-medium text-[#F3F5F8]">Smart length and overlap</h3>
                <p className="mt-1 text-sm leading-relaxed text-[#8B94A3]">
                  Pick 15s, 30s, 45s, 60s, or any custom duration. Add 2–5 seconds of overlap so sentences never feel cut short between parts.
                </p>
              </div>
            </div>
            <div className="flex gap-4">
              <Film className="mt-0.5 h-5 w-5 shrink-0 text-[#F59E0B]" aria-hidden="true" />
              <div>
                <h3 className="text-base font-medium text-[#F3F5F8]">Reels and Shorts reframing</h3>
                <p className="mt-1 text-sm leading-relaxed text-[#8B94A3]">
                  Convert horizontal videos into 9:16 vertical or 1:1 square with blurred backdrop, center crop, or clean black letterboxing.
                </p>
              </div>
            </div>
            <div className="flex gap-4">
              <Layers className="mt-0.5 h-5 w-5 shrink-0 text-[#F59E0B]" aria-hidden="true" />
              <div>
                <h3 className="text-base font-medium text-[#F3F5F8]">Part number overlay</h3>
                <p className="mt-1 text-sm leading-relaxed text-[#8B94A3]">
                  Optionally stamp crisp corner labels like Part 1 / 8 directly onto exported clips so viewers follow the series effortlessly.
                </p>
              </div>
            </div>
            <div className="flex gap-4">
              <Download className="mt-0.5 h-5 w-5 shrink-0 text-[#F59E0B]" aria-hidden="true" />
              <div>
                <h3 className="text-base font-medium text-[#F3F5F8]">Browser-native MP4 / WebM</h3>
                <p className="mt-1 text-sm leading-relaxed text-[#8B94A3]">
                  Exports directly to MP4 when supported by your browser (or crisp VP9 WebM) with full stereo audio intact.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Privacy & Footer */}
      <section
        id="privacy"
        className="border-t border-white/[0.08] py-12"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#F59E0B]" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-medium text-[#F3F5F8]">Private by architecture</h3>
              <p className="mt-0.5 text-sm text-[#8B94A3]">
                SliceFrame processes video entirely in your browser using HTML5 Canvas, Web Audio, and MediaRecorder. Nothing is uploaded or stored on any server.
              </p>
            </div>
          </div>
          <p className="text-xs text-[#6B7280] whitespace-nowrap shrink-0">
            SliceFrame · Free & unlimited
          </p>
        </div>
      </section>
    </main>
  );
}
