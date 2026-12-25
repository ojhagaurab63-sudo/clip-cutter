import { Upload, Download } from 'lucide-react';

interface HeaderProps {
  hasVideo: boolean;
  isExporting: boolean;
  readyCount: number;
  includedCount: number;
  onBrandClick: () => void;
  onUploadClick: () => void;
  onExportAllClick: () => void;
  onNavigate: (sectionId: string) => void;
}

export function Header({
  hasVideo,
  isExporting,
  readyCount,
  includedCount,
  onBrandClick,
  onUploadClick,
  onExportAllClick,
  onNavigate,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 h-16 border-b border-white/[0.08] bg-[#0C0E12]/90 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={onBrandClick}
          className="font-display text-lg font-semibold tracking-tight text-[#F3F5F8] transition-colors hover:text-[#F59E0B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] whitespace-nowrap shrink-0 cursor-pointer"
        >
          SliceFrame
        </button>

        {/* Zone 2: Concise single-line nav links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#8B94A3]"
        >
          <button
            type="button"
            onClick={() => onNavigate(hasVideo ? 'studio' : 'upload')}
            className="transition-colors hover:text-[#F3F5F8] focus-visible:outline-none focus-visible:text-[#F3F5F8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {hasVideo ? 'Studio' : 'Clipper'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate(hasVideo ? 'clips' : 'how-it-works')}
            className="transition-colors hover:text-[#F3F5F8] focus-visible:outline-none focus-visible:text-[#F3F5F8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {hasVideo ? 'Clips' : 'How it works'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate(hasVideo ? 'settings' : 'features')}
            className="transition-colors hover:text-[#F3F5F8] focus-visible:outline-none focus-visible:text-[#F3F5F8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {hasVideo ? 'Framing' : 'Features'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('privacy')}
            className="transition-colors hover:text-[#F3F5F8] focus-visible:outline-none focus-visible:text-[#F3F5F8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Privacy
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          {hasVideo ? (
            <button
              type="button"
              disabled={isExporting || includedCount === 0}
              onClick={onExportAllClick}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#F59E0B] px-4 py-2 text-sm font-semibold text-[#0C0E12] transition-colors hover:bg-[#FBBF24] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0C0E12] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>
                {isExporting
                  ? 'Exporting...'
                  : readyCount === includedCount && includedCount > 0
                    ? 'Download ZIP'
                    : `Export ${includedCount} clips`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onUploadClick}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#F59E0B] px-4 py-2 text-sm font-semibold text-[#0C0E12] transition-colors hover:bg-[#FBBF24] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0C0E12] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Upload Video</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
