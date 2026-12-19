import { useEffect, useRef, useState } from 'react';
import {
  CornersIn,
  CornersOut,
  DownloadSimple,
  FastForward,
  LinkSimple,
  ListPlus,
  Pause,
  Play,
  Rewind,
  ShareNetwork,
  SpeakerHigh,
  SpeakerSlash,
  X,
} from '@phosphor-icons/react';
import { PK_TRANSPARENT_WATERMARK_SVG, PkBrandLogo } from './PkAiLogo.tsx';
import { downloadWatermarkedMedia } from '../utils/watermark.ts';

const STREAM_STORAGE_KEY = 'pkall-movie-streams-v1';

function validateHttpsStreamUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    if (!/\.(mp4|webm|ogg)(\?.*)?$/i.test(parsed.pathname + parsed.search)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function readStoredStreams(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STREAM_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

const PLAYER_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

interface WatermarkPlayerProps {
  mediaId?: string;
  title: string;
  subtitle?: string;
  thumbnailUrl: string;
  mediaUrl?: string;
  qualityBadge?: string;
  durationSec?: number;
  isPremium: boolean;
  alwaysWatermark?: boolean;
  autoPlay?: boolean;
  compact?: boolean;
  seekRequest?: { timeSec: number; id: number } | null;
  onTimeSync?: (elapsedSec: number, totalSec: number, playing: boolean) => void;
  onRequestPremium: () => void;
  onShare?: () => void;
  onSaveToPlaylist?: () => void;
  onPlayTracked?: () => void;
  onDownloadTracked?: () => void;
}

export function WatermarkPlayer({
  mediaId,
  title,
  subtitle,
  thumbnailUrl,
  mediaUrl,
  qualityBadge = '1080P',
  durationSec = 120,
  isPremium,
  alwaysWatermark = false,
  autoPlay = false,
  compact = false,
  seekRequest,
  onTimeSync,
  onRequestPremium,
  onShare,
  onSaveToPlaylist,
  onPlayTracked,
  onDownloadTracked,
}: WatermarkPlayerProps) {
  const mustWatermark = !isPremium || alwaysWatermark;
  const streamKey = mediaId || title;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(autoPlay);
  const [muted, setMuted] = useState(true);
  const [minimized, setMinimized] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [progress, setProgress] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [videoDurationSec, setVideoDurationSec] = useState(durationSec);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [videoFailed, setVideoFailed] = useState(false);
  const [downloadFeedback, setDownloadFeedback] = useState('');
  const [streamEditorOpen, setStreamEditorOpen] = useState(false);
  const [customStreamUrl, setCustomStreamUrl] = useState<string>(() => {
    const stored = readStoredStreams();
    return stored[streamKey] || '';
  });
  const [streamInput, setStreamInput] = useState('');
  const [streamError, setStreamError] = useState('');

  const effectiveMediaUrl = customStreamUrl || mediaUrl;
  const hasDirectVideo = Boolean(effectiveMediaUrl && !videoFailed);
  const effectiveDuration = hasDirectVideo && videoDurationSec > 0 ? videoDurationSec : Math.max(30, durationSec);

  // Sync playback rate onto real <video> element
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, hasDirectVideo, streamKey]);

  // Sync simulated timeline when playing without an external stream URL (respects playback speed)
  useEffect(() => {
    if (!playing || hasDirectVideo) return;
    const total = Math.max(30, durationSec);
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => {
        const next = (prev + 0.25 * playbackSpeed) % total;
        setProgress((next / total) * 100);
        return next;
      });
    }, 250);
    return () => window.clearInterval(timer);
  }, [playing, hasDirectVideo, durationSec, playbackSpeed]);

  // Notify parent listeners (e.g., synced lyrics viewer) of playback progress
  useEffect(() => {
    onTimeSync?.(elapsedSec, effectiveDuration, playing);
  }, [elapsedSec, effectiveDuration, playing, onTimeSync]);

  // External seek request (e.g., clicking a synced lyric line)
  useEffect(() => {
    if (!seekRequest) return;
    const target = Math.max(0, Math.min(effectiveDuration, seekRequest.timeSec));
    if (hasDirectVideo && videoRef.current) {
      videoRef.current.currentTime = target;
    }
    setElapsedSec(target);
    setProgress((target / Math.max(1, effectiveDuration)) * 100);
  }, [seekRequest, effectiveDuration, hasDirectVideo]);

  useEffect(() => {
    const stored = readStoredStreams();
    const nextOverride = stored[streamKey] || '';
    setCustomStreamUrl(nextOverride);
    setStreamInput(nextOverride);
    setStreamError('');
    setStreamEditorOpen(false);
    setPlaying(autoPlay);
    setElapsedSec(0);
    setProgress(0);
    setVideoDurationSec(durationSec);
    setVideoFailed(false);
  }, [streamKey, autoPlay, durationSec]);

  const cyclePlaybackSpeed = () => {
    setPlaybackSpeed((prev) => {
      const idx = PLAYER_SPEEDS.indexOf(prev as (typeof PLAYER_SPEEDS)[number]);
      return PLAYER_SPEEDS[(idx + 1) % PLAYER_SPEEDS.length];
    });
  };

  const handleSaveStream = (e: React.FormEvent) => {
    e.preventDefault();
    const valid = validateHttpsStreamUrl(streamInput);
    if (!valid) {
      setStreamError('Enter a valid HTTPS link ending in .mp4, .webm, or .ogg');
      return;
    }
    const stored = readStoredStreams();
    stored[streamKey] = valid;
    try {
      localStorage.setItem(STREAM_STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // Ignore storage quota errors
    }
    setCustomStreamUrl(valid);
    setVideoFailed(false);
    setStreamError('');
    setStreamEditorOpen(false);
    setPlaying(true);
  };

  const handleClearStream = () => {
    const stored = readStoredStreams();
    delete stored[streamKey];
    try {
      localStorage.setItem(STREAM_STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // Ignore storage errors
    }
    setCustomStreamUrl('');
    setStreamInput('');
    setVideoFailed(false);
    setStreamError('');
    setStreamEditorOpen(false);
  };

  const togglePlay = () => {
    if (hasDirectVideo && videoRef.current) {
      if (videoRef.current.paused) {
        void videoRef.current.play();
        setPlaying(true);
        onPlayTracked?.();
      } else {
        videoRef.current.pause();
        setPlaying(false);
      }
    } else {
      setPlaying((prev) => {
        const next = !prev;
        if (next) onPlayTracked?.();
        return next;
      });
    }
  };

  const seekBy = (deltaSec: number) => {
    if (hasDirectVideo && videoRef.current) {
      videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime + deltaSec);
    } else {
      setElapsedSec((prev) => {
        const next = Math.max(0, Math.min(119, prev + deltaSec));
        setProgress((next / 120) * 100);
        return next;
      });
    }
  };

  const handleDownload = async () => {
    setDownloadFeedback(
      mustWatermark ? 'Embedding PK watermark...' : 'Preparing download...'
    );
    onDownloadTracked?.();
    try {
      const mode = await downloadWatermarkedMedia({
        title,
        subtitle,
        thumbnailUrl,
        mediaUrl: effectiveMediaUrl,
        mustWatermark,
      });
      setDownloadFeedback(
        mode === 'clean' ? 'Downloaded clean' : 'Downloaded with PK watermark'
      );
    } catch {
      setDownloadFeedback('Download failed — try again');
    }
    window.setTimeout(() => setDownloadFeedback(''), 2500);
  };

  const formatClock = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const containerClasses = maximized
    ? 'fixed inset-4 z-50 flex flex-col rounded-2xl border border-[#00FF66]/40 bg-[#050806] p-4 shadow-2xl'
    : minimized
      ? 'fixed bottom-20 right-4 z-40 w-72 rounded-2xl border border-[#00FF66]/40 bg-[#0B110D] p-2.5 shadow-2xl'
      : 'relative w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0B110D]';

  return (
    <div className={containerClasses}>
      {/* Song / Video Title Above Video */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#0B110D] px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="truncate font-display text-sm font-semibold text-white">{title}</p>
          {subtitle && !minimized ? (
            <p className="truncate text-xs text-neutral-400">{subtitle}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {!minimized && !alwaysWatermark ? (
            <button
              type="button"
              onClick={() => {
                setStreamEditorOpen((prev) => !prev);
                setStreamError('');
              }}
              title="Attach HTTPS .mp4 / .webm / .ogg stream URL"
              className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors ${
                customStreamUrl
                  ? 'border-[#00FF66]/50 bg-[#00FF66]/15 text-[#00FF66]'
                  : 'border-white/15 bg-[#050806] text-neutral-300 hover:border-[#00FF66]/45 hover:text-white'
              }`}
            >
              <LinkSimple size={12} weight="bold" />
              <span className="hidden sm:inline">
                {customStreamUrl ? 'Stream Set' : 'Attach Stream'}
              </span>
            </button>
          ) : null}
          <span className="font-mono-tabular rounded bg-red-600/90 px-1.5 py-0.5 text-[10px] font-bold text-white">
            {qualityBadge}
          </span>
          <button
            type="button"
            onClick={() => {
              setMinimized((prev) => !prev);
              setMaximized(false);
            }}
            aria-label={minimized ? 'Restore player' : 'Minimize player'}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-300 hover:bg-white/10 hover:text-white"
          >
            <CornersIn size={16} weight="bold" />
          </button>
          <button
            type="button"
            onClick={() => {
              setMaximized((prev) => !prev);
              setMinimized(false);
            }}
            aria-label={maximized ? 'Exit fullscreen' : 'Maximize player'}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-300 hover:bg-white/10 hover:text-white"
          >
            <CornersOut size={16} weight="bold" />
          </button>
        </div>
      </div>

      {streamEditorOpen && !minimized ? (
        <form
          onSubmit={handleSaveStream}
          className="space-y-2 border-b border-white/10 bg-[#050806] px-3.5 py-2.5"
        >
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="url"
              value={streamInput}
              onChange={(e) => setStreamInput(e.target.value)}
              placeholder="https://example.com/video.mp4 (.mp4, .webm, .ogg)"
              className="min-w-[180px] flex-1 rounded-lg border border-white/15 bg-[#0B110D] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#00FF66]"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#00FF66] px-3 py-1.5 text-xs font-bold text-[#050806] hover:bg-[#00E676]"
            >
              Play Link
            </button>
            {customStreamUrl ? (
              <button
                type="button"
                onClick={handleClearStream}
                className="rounded-lg border border-red-500/35 px-2.5 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/10"
              >
                Clear
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setStreamEditorOpen(false)}
              aria-label="Close stream attachment bar"
              className="rounded-lg p-1 text-neutral-400 hover:text-white"
            >
              <X size={14} weight="bold" />
            </button>
          </div>
          {streamError ? <p className="text-[11px] text-red-400">{streamError}</p> : null}
        </form>
      ) : null}

      {/* Video Stage */}
      <div
        onContextMenu={(e) => {
          if (alwaysWatermark) e.preventDefault();
        }}
        className={`relative w-full select-none overflow-hidden bg-black ${
          maximized ? 'flex-1' : compact ? 'aspect-video' : 'aspect-video'
        }`}
      >
        {hasDirectVideo ? (
          <video
            ref={videoRef}
            src={effectiveMediaUrl}
            poster={thumbnailUrl}
            autoPlay={autoPlay}
            muted={muted}
            playsInline
            controlsList="nodownload noplaybackrate"
            disablePictureInPicture
            disableRemotePlayback
            draggable={false}
            onContextMenu={(e) => e.preventDefault()}
            onError={() => setVideoFailed(true)}
            onLoadedMetadata={() => {
              if (!videoRef.current) return;
              if (Number.isFinite(videoRef.current.duration) && videoRef.current.duration > 0) {
                setVideoDurationSec(videoRef.current.duration);
              }
              videoRef.current.playbackRate = playbackSpeed;
            }}
            onTimeUpdate={() => {
              if (!videoRef.current) return;
              const d = videoRef.current.duration || effectiveDuration || 1;
              setElapsedSec(videoRef.current.currentTime);
              setProgress((videoRef.current.currentTime / d) * 100);
            }}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="relative h-full w-full overflow-hidden">
            <img
              src={thumbnailUrl}
              alt={title}
              referrerPolicy="no-referrer"
              draggable={false}
              onContextMenu={(e) => e.preventDefault()}
              className={`h-full w-full object-cover transition-all duration-1000 ${
                playing ? 'scale-105 brightness-95' : 'scale-100 brightness-75'
              }`}
              style={
                playing
                  ? {
                      transform: `scale(${1.04 + ((elapsedSec % 8) * 0.008)}) translateX(${((elapsedSec % 6) - 3) * 1.5}px)`,
                    }
                  : undefined
              }
            />
            {playing ? (
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#00FF66]/10 via-transparent to-black/35" />
            ) : null}
          </div>
        )}

        {/* Top-Right Transparent PK All Watermark Logo (always visible on uploaded media) */}
        {mustWatermark ? (
          alwaysWatermark ? (
            <div
              title="PK All Official Watermark"
              className="pointer-events-none absolute right-3 top-3 z-20 flex items-center gap-1 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
            >
              <img
                src={PK_TRANSPARENT_WATERMARK_SVG}
                alt="PK All Watermark"
                referrerPolicy="no-referrer"
                className="h-7 w-7 object-contain"
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={onRequestPremium}
              title="PK All Watermark — Tap to remove with Premium"
              className="group absolute right-3 top-3 z-20 flex items-center gap-1 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] transition-transform hover:scale-105"
            >
              <img
                src={PK_TRANSPARENT_WATERMARK_SVG}
                alt="PK All Watermark"
                referrerPolicy="no-referrer"
                className="h-7 w-7 object-contain"
              />
            </button>
          )
        ) : null}

        {/* Centered PK Logo + Play/Pause Icon when Paused */}
        {!playing ? (
          <button
            type="button"
            onClick={togglePlay}
            aria-label="Play video"
            className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/45 transition-opacity hover:bg-black/35"
          >
            <div className="flex items-center gap-3 rounded-2xl border border-[#00FF66]/45 bg-[#050806]/85 px-4 py-2.5 shadow-xl backdrop-blur-md">
              <PkBrandLogo
                className="h-8 w-8 rounded-lg border border-[#00FF66]"
                svgClassName="h-6 w-6"
              />
              <Play size={22} weight="fill" className="text-[#00FF66]" />
            </div>
          </button>
        ) : null}
      </div>

      {/* Transport Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0B110D] px-3.5 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? 'Pause' : 'Play'}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#00FF66] text-[#050806] hover:bg-[#00E676]"
          >
            {playing ? <Pause size={15} weight="fill" /> : <Play size={15} weight="fill" />}
          </button>
          <button
            type="button"
            onClick={() => seekBy(-10)}
            aria-label="Rewind 10 seconds"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 text-neutral-300 hover:bg-white/10 hover:text-white"
          >
            <Rewind size={15} weight="duotone" />
          </button>
          <button
            type="button"
            onClick={() => seekBy(10)}
            aria-label="Forward 10 seconds"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 text-neutral-300 hover:bg-white/10 hover:text-white"
          >
            <FastForward size={15} weight="duotone" />
          </button>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute' : 'Mute'}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 text-neutral-300 hover:bg-white/10 hover:text-white"
          >
            {muted ? <SpeakerSlash size={15} weight="duotone" /> : <SpeakerHigh size={15} weight="duotone" />}
          </button>
          <button
            type="button"
            onClick={cyclePlaybackSpeed}
            aria-label={`Playback speed ${playbackSpeed}x`}
            title="Change playback speed"
            className="font-mono-tabular flex h-8 items-center justify-center rounded-xl border border-white/10 px-2 text-[11px] font-bold text-[#00FF66] hover:border-[#00FF66]/45 hover:bg-[#00FF66]/10"
          >
            {playbackSpeed}x
          </button>
          <span className="font-mono-tabular ml-1 text-[11px] text-neutral-400">
            {formatClock(elapsedSec)} / {formatClock(effectiveDuration)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {downloadFeedback ? (
            <span className="text-[11px] font-medium text-[#00FF66]">{downloadFeedback}</span>
          ) : null}
          {onSaveToPlaylist ? (
            <button
              type="button"
              onClick={onSaveToPlaylist}
              aria-label={`Save ${title} to playlist`}
              title="Save to playlist"
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#050806] px-2.5 py-1.5 text-xs font-semibold text-neutral-200 hover:border-[#00FF66]/45 hover:text-[#00FF66]"
            >
              <ListPlus size={14} weight="duotone" />
              <span className="hidden sm:inline">Playlist</span>
            </button>
          ) : null}
          {onShare ? (
            <button
              type="button"
              onClick={onShare}
              aria-label={`Share ${title}`}
              title={`Share ${title}`}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#050806] px-2.5 py-1.5 text-xs font-semibold text-neutral-200 hover:border-[#00FF66]/45 hover:text-[#00FF66]"
            >
              <ShareNetwork size={14} weight="bold" />
              <span className="hidden sm:inline">Share</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={handleDownload}
            title={
              mustWatermark
                ? 'Download with official PK All watermark'
                : 'Download clean media'
            }
            className="flex items-center gap-1.5 rounded-xl border border-[#00FF66]/35 bg-[#00FF66]/10 px-3 py-1.5 text-xs font-semibold text-[#00FF66] hover:bg-[#00FF66]/20"
          >
            <DownloadSimple size={14} weight="bold" />
            <span>{mustWatermark ? 'Download (PK)' : 'Download'}</span>
          </button>
        </div>
      </div>

      {/* Interactive Progress Track */}
      <div
        role="slider"
        aria-label="Playback progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress)}
        tabIndex={0}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          if (hasDirectVideo && videoRef.current && videoRef.current.duration) {
            videoRef.current.currentTime = ratio * videoRef.current.duration;
          } else {
            const nextSec = Math.round(ratio * effectiveDuration);
            setElapsedSec(nextSec);
            setProgress(ratio * 100);
          }
        }}
        className="h-1.5 w-full cursor-pointer bg-white/10"
      >
        <div
          className="h-full bg-[#00FF66] transition-all duration-300"
          style={{ width: `${Math.min(100, progress)}%` }}
        />
      </div>
    </div>
  );
}
