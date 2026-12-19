import { useEffect, useState } from 'react';
import {
  ArrowSquareOut,
  BookmarkSimple,
  ChatCircleDots,
  Heart,
  Lock,
  MusicNotes,
  PaperPlaneTilt,
  Plus,
  Repeat,
  ShareNetwork,
  UserCheck,
  UserPlus,
} from '@phosphor-icons/react';
import { Check } from '@phosphor-icons/react';
import { I18N } from '../data/i18n.ts';
import type { LanguageCode, MediaItem, PageId, UserProfile } from '../types/pkall.ts';
import { apiFetch } from '../lib/api.ts';
import { WatermarkPlayer } from '../components/WatermarkPlayer.tsx';
import { PK_TRANSPARENT_WATERMARK_SVG, PkBrandLogo } from '../components/PkAiLogo.tsx';
import { getReelFilterCss } from '../utils/reelEditor.ts';
import { canWatchAgasobanuye } from '../utils/region.ts';
import { isUploadedMedia, recordWatchSignal } from '../utils/watchBot.ts';

interface VideoPageProps {
  user: UserProfile;
  media: MediaItem[];
  lang: LanguageCode;
  initialCategory?: 'All' | 'Reels';
  onMediaUpdated: (item: MediaItem) => void;
  onToggleWatchlist: (mediaId: string) => void;
  onSendToChat: (item: MediaItem) => void;
  onOpenUpload: () => void;
  onOpenPremium: () => void;
  onShareItem: (item: MediaItem) => void;
  onNavigate: (page: PageId) => void;
}

const VIDEO_CATEGORIES = [
  'All',
  'Movie Trailers',
  'Agasobanuyekeinnow',
  'Reels',
  'Comedy',
  'Cartoon',
  'Drama',
] as const;

export function VideoPage({
  user,
  media,
  lang,
  initialCategory = 'All',
  onMediaUpdated,
  onToggleWatchlist,
  onSendToChat,
  onOpenUpload,
  onOpenPremium,
  onShareItem,
  onNavigate,
}: VideoPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<(typeof VIDEO_CATEGORIES)[number]>(initialCategory);
  const [selectedVideo, setSelectedVideo] = useState<MediaItem | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  useEffect(() => {
    setSelectedCategory(initialCategory);
  }, [initialCategory]);

  const dict = I18N[lang];
  const isPremium = Boolean(user.premiumExpiresAt && user.premiumExpiresAt > Date.now());
  const watchlistSet = new Set(user.watchlist || []);

  const videoFeed = media.filter((item) => {
    if (selectedCategory === 'All') {
      return (
        item.kind === 'trailer' ||
        item.kind === 'reel' ||
        item.kind === 'gaming' ||
        item.kind === 'agasobanuye'
      );
    }
    if (selectedCategory === 'Movie Trailers') return item.kind === 'trailer' || item.kind === 'gaming';
    if (selectedCategory === 'Agasobanuyekeinnow') return item.kind === 'agasobanuye';
    if (selectedCategory === 'Reels') return item.kind === 'reel';
    return item.category.toLowerCase().includes(selectedCategory.toLowerCase());
  });

  const activeWatch =
    selectedVideo && videoFeed.some((v) => v.id === selectedVideo.id)
      ? selectedVideo
      : videoFeed[0] || null;

  const handleInteract = async (
    itemId: string,
    action: 'like' | 'repost' | 'save' | 'follow'
  ) => {
    const targetItem = media.find((m) => m.id === itemId);
    if (targetItem && (action === 'like' || action === 'save')) {
      recordWatchSignal(user.id, targetItem, action === 'like' ? 'like' : 'watchlist');
    }
    try {
      const res = await apiFetch<{ item: MediaItem }>(`/api/media/${itemId}/interact`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      onMediaUpdated(res.item);
      if (selectedVideo?.id === itemId) setSelectedVideo(res.item);
    } catch {
      // Ignore transient errors
    }
  };

  const handlePostComment = async (e: React.FormEvent, itemId: string) => {
    e.preventDefault();
    if (!commentDraft.trim()) return;
    setPostingComment(true);
    try {
      const res = await apiFetch<{ item: MediaItem }>(`/api/media/${itemId}/interact`, {
        method: 'POST',
        body: JSON.stringify({ action: 'comment', commentText: commentDraft }),
      });
      onMediaUpdated(res.item);
      setSelectedVideo(res.item);
      setCommentDraft('');
    } finally {
      setPostingComment(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050806] pb-24">
      {/* Header + Category Filter + [+] Upload Icon */}
      <header className="sticky top-0 z-30 border-b border-[#00FF66]/20 bg-[#050806]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <PkBrandLogo
              className="animate-ring-beat h-9 w-9 rounded-xl border-2 border-[#00FF66] shadow-lg shadow-[#00FF66]/20"
              svgClassName="h-7 w-7"
            />
            <div className="min-w-0">
              <h1 className="font-display truncate text-base font-bold text-white sm:text-lg">
                <span className="text-[#00FF66]">P</span>K Al<span className="text-[#00FF66]">l</span> · Videos &amp; Reels
              </h1>
              <p className="truncate text-[11px] text-neutral-400">
                Trailers, Reels, Comedy, Cartoon, Drama &amp; Agasobanuyekeinnow
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('agasobanuye')}
              className="hidden items-center gap-1.5 rounded-xl border border-[#00FF66]/35 bg-[#00FF66]/10 px-3 py-1.5 text-xs font-semibold text-[#00FF66] hover:bg-[#00FF66]/20 sm:inline-flex"
            >
              Agasobanuyekeinnow
              <ArrowSquareOut size={14} weight="bold" />
            </button>
            <button
              type="button"
              onClick={onOpenUpload}
              aria-label="Upload Reel (+)"
              className="flex h-9 items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-[#050806] shadow-[2px_0_0_#00FF66,-2px_0_0_#FF7A00] hover:bg-neutral-100"
            >
              <Plus size={15} weight="bold" />
              <span>Upload Reel</span>
            </button>
          </div>
        </div>

        <div className="no-scrollbar mx-auto flex max-w-6xl items-center gap-1.5 overflow-x-auto px-4 pb-2.5 sm:px-6">
          {VIDEO_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setSelectedCategory(cat);
                setSelectedVideo(null);
              }}
              className={`whitespace-nowrap shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                selectedCategory === cat
                  ? 'bg-[#00FF66] text-[#050806]'
                  : 'border border-white/10 bg-[#0B110D] text-neutral-300 hover:border-[#00FF66]/40 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-5 sm:px-6">
        {/* Geo-restriction guard when user outside Rwanda & Burundi selects Agasobanuyekeinnow */}
        {selectedCategory === 'Agasobanuyekeinnow' && !canWatchAgasobanuye(user) ? (
          <div className="relative overflow-hidden rounded-2xl border border-amber-400/35 bg-[#0B110D] p-7 text-center">
            <div className="pointer-events-none absolute inset-0 blur-xl opacity-35">
              <div className="h-full w-full bg-gradient-to-br from-[#00FF66]/20 to-black" />
            </div>
            <div className="relative z-10 mx-auto max-w-md space-y-3">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
                <Lock size={22} weight="duotone" />
              </div>
              <h2 className="font-display text-base font-bold text-white">
                Agasobanuyekeinnow Blurred Outside Rwanda &amp; Burundi
              </h2>
              <p className="text-xs leading-relaxed text-neutral-300">
                Your profile is currently set to {user.flag} {user.countryName} ({user.dialCode}). Agasobanuyekeinnow is unlocked for Rwanda (+250) and Burundi (+257) users.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('chat')}
                className="rounded-xl bg-[#00FF66] px-4 py-2 text-xs font-bold text-[#050806]"
              >
                Update Country in Kein Lite Settings
              </button>
            </div>
          </div>
        ) : selectedCategory === 'Reels' ? (
          /* Vertical TikTok-style Reels Infinite Scroll View */
          <div className="mx-auto max-w-md space-y-5 pb-6">
            <div className="flex items-center justify-between text-xs text-neutral-400">
              <span>Scroll down for {videoFeed.length} vertical Reels</span>
              <span className="text-[#00FF66]">Swipe / Scroll</span>
            </div>
            <div className="snap-y snap-mandatory space-y-6">
              {videoFeed.map((reel) => {
                const isLiked = reel.likedBy.includes(user.id);
                const isFollowed = reel.followers.includes(user.id);
                const edits = reel.reelEdits;
                const visualStyle = edits
                  ? {
                      filter: getReelFilterCss(edits.filter),
                      transform: `scaleX(${edits.mirrored ? -1 : 1}) rotate(${edits.rotationDeg}deg)`,
                    }
                  : undefined;
                return (
                  <article
                    key={reel.id}
                    className="relative mx-auto w-full max-w-[380px] snap-start overflow-hidden rounded-3xl border border-[#00FF66]/25 bg-[#0B110D]"
                  >
                    <div className="relative h-[calc(100vh-240px)] min-h-[430px] max-h-[600px] w-full overflow-hidden bg-black">
                      <div className="h-full w-full" style={visualStyle}>
                        {reel.mediaUrl ? (
                          <video
                            src={reel.mediaUrl}
                            poster={reel.thumbnailUrl}
                            controls
                            controlsList="nodownload noplaybackrate"
                            disablePictureInPicture
                            disableRemotePlayback
                            draggable={false}
                            onContextMenu={(e) => e.preventDefault()}
                            playsInline
                            muted={Boolean(edits?.originalAudioMuted)}
                            onLoadedMetadata={(e) => {
                              if (edits) {
                                e.currentTarget.playbackRate = edits.speed || 1;
                              }
                            }}
                            onTimeUpdate={(e) => {
                              if (!edits) return;
                              const vid = e.currentTarget;
                              if (vid.currentTime < edits.trimStart || vid.currentTime >= edits.trimEnd) {
                                vid.currentTime = edits.trimStart;
                              }
                            }}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <img
                            src={reel.thumbnailUrl}
                            alt={reel.title}
                            referrerPolicy="no-referrer"
                            draggable={false}
                            onContextMenu={(e) => e.preventDefault()}
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-black/30" />

                      {/* TikTok Text Overlay Sticker */}
                      {edits?.overlayText ? (
                        <div
                          className={`pointer-events-none absolute left-4 right-16 z-10 text-center ${
                            edits.overlayPosition === 'top'
                              ? 'top-12'
                              : edits.overlayPosition === 'bottom'
                                ? 'bottom-28'
                                : 'top-1/2 -translate-y-1/2'
                          }`}
                        >
                          <span
                            className="inline-block rounded-xl bg-black/65 px-3 py-1.5 font-display text-sm font-extrabold shadow-lg backdrop-blur-sm"
                            style={{ color: edits.overlayColor }}
                          >
                            {edits.overlayText}
                          </span>
                        </div>
                      ) : null}

                      {/* Top-Right Transparent PK All Watermark (always visible on uploaded Reels) */}
                      {!isPremium || isUploadedMedia(reel) ? (
                        isUploadedMedia(reel) ? (
                          <div
                            title="PK All Official Watermark"
                            className="pointer-events-none absolute right-3 top-3 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
                          >
                            <img
                              src={PK_TRANSPARENT_WATERMARK_SVG}
                              alt="PK All Watermark"
                              className="h-6 w-6 object-contain"
                            />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={onOpenPremium}
                            title="PK All Watermark — Tap to remove with Premium"
                            className="absolute right-3 top-3 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
                          >
                            <img
                              src={PK_TRANSPARENT_WATERMARK_SVG}
                              alt="PK All Watermark"
                              className="h-6 w-6 object-contain"
                            />
                          </button>
                        )
                      ) : null}

                      {/* Right Action Rail (Follow, Like, Comment, Repost, Save, Share) */}
                      <div className="absolute bottom-20 right-3 flex flex-col items-center gap-3">
                        <button
                          type="button"
                          onClick={() => handleInteract(reel.id, 'follow')}
                          className="flex flex-col items-center gap-0.5 text-white"
                        >
                          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/65 border border-white/20">
                            {isFollowed ? (
                              <UserCheck size={20} weight="fill" className="text-[#00FF66]" />
                            ) : (
                              <UserPlus size={20} weight="duotone" />
                            )}
                          </span>
                          <span className="text-[10px] font-medium">
                            {isFollowed ? 'Following' : 'Follow'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleInteract(reel.id, 'like')}
                          className="flex flex-col items-center gap-0.5 text-white"
                        >
                          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/65 border border-white/20">
                            <Heart
                              size={20}
                              weight={isLiked ? 'fill' : 'duotone'}
                              className={isLiked ? 'text-[#00FF66]' : ''}
                            />
                          </span>
                          <span className="font-mono-tabular text-[10px]">{reel.likes}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleInteract(reel.id, 'repost')}
                          className="flex flex-col items-center gap-0.5 text-white"
                        >
                          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/65 border border-white/20">
                            <Repeat size={20} weight="duotone" />
                          </span>
                          <span className="font-mono-tabular text-[10px]">{reel.reposts}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleInteract(reel.id, 'save')}
                          className="flex flex-col items-center gap-0.5 text-white"
                        >
                          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/65 border border-white/20">
                            <BookmarkSimple size={20} weight="duotone" />
                          </span>
                          <span className="font-mono-tabular text-[10px]">{reel.saves}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onShareItem(reel)}
                          className="flex flex-col items-center gap-0.5 text-white"
                        >
                          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/65 border border-white/20">
                            <ShareNetwork size={20} weight="duotone" className="text-[#00FF66]" />
                          </span>
                          <span className="text-[10px] font-medium">Share</span>
                        </button>
                      </div>

                      {/* Bottom Creator + Caption + Sound Track */}
                      <div className="absolute bottom-4 left-4 right-16 space-y-1.5">
                        <div className="flex items-center gap-2">
                          <img
                            src={reel.creatorAvatar}
                            alt={reel.creatorName}
                            referrerPolicy="no-referrer"
                            className="h-8 w-8 rounded-full border border-[#00FF66]/50 object-cover"
                          />
                          <span className="text-sm font-bold text-white">{reel.creatorName}</span>
                          <span className="text-xs text-[#00FF66]">· {reel.category}</span>
                          {edits && edits.speed !== 1 ? (
                            <span className="font-mono-tabular text-[11px] text-amber-300">
                              · {edits.speed}x
                            </span>
                          ) : null}
                        </div>
                        <p className="text-sm font-semibold text-white">{reel.title}</p>
                        <p className="line-clamp-2 text-xs text-neutral-300">{reel.description}</p>
                        {edits?.soundTitle ? (
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#00FF66]">
                            <MusicNotes size={13} weight="fill" />
                            <span className="truncate">{edits.soundTitle}</span>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ) : (
          /* Standard Mixed / Trailers / Agasobanuyekeinnow Watch + Comment Workspace */
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-8">
              {activeWatch ? (
                <>
                  {activeWatch.kind === 'agasobanuye' && !canWatchAgasobanuye(user) ? (
                    <div className="rounded-2xl border border-amber-400/35 bg-[#0B110D] p-8 text-center">
                      <Lock size={28} weight="duotone" className="mx-auto text-amber-300" />
                      <p className="mt-2 font-display text-sm font-bold text-white">
                        Rwanda (+250) or Burundi (+257) Required for Agasobanuyekeinnow
                      </p>
                    </div>
                  ) : (
                    <WatermarkPlayer
                      mediaId={activeWatch.id}
                      title={activeWatch.title}
                      subtitle={activeWatch.subtitle}
                      thumbnailUrl={activeWatch.thumbnailUrl}
                      mediaUrl={activeWatch.mediaUrl}
                      qualityBadge={activeWatch.qualityBadge || 'HD'}
                      isPremium={isPremium}
                      alwaysWatermark={isUploadedMedia(activeWatch)}
                      onRequestPremium={onOpenPremium}
                      onShare={() => onShareItem(activeWatch)}
                      onPlayTracked={() => recordWatchSignal(user.id, activeWatch, 'view')}
                      onDownloadTracked={() => recordWatchSignal(user.id, activeWatch, 'download')}
                    />
                  )}

                  {/* Engagement Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0B110D] p-4">
                    <div className="flex items-center gap-3">
                      <img
                        src={activeWatch.creatorAvatar}
                        alt={activeWatch.creatorName}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 rounded-full border border-[#00FF66]/40 object-cover"
                      />
                      <div>
                        <p className="text-sm font-bold text-white">{activeWatch.creatorName}</p>
                        <p className="text-xs text-neutral-400">
                          {activeWatch.category} · {activeWatch.year}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleInteract(activeWatch.id, 'like')}
                        className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#050806] px-3 py-2 text-xs font-medium text-white hover:border-[#00FF66]/40"
                      >
                        <Heart
                          size={16}
                          weight={activeWatch.likedBy.includes(user.id) ? 'fill' : 'duotone'}
                          className={
                            activeWatch.likedBy.includes(user.id)
                              ? 'text-[#00FF66]'
                              : ''
                          }
                        />
                        <span className="font-mono-tabular">{activeWatch.likes}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleInteract(activeWatch.id, 'repost')}
                        className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#050806] px-3 py-2 text-xs font-medium text-white hover:border-[#00FF66]/40"
                      >
                        <Repeat size={16} weight="duotone" />
                        <span className="font-mono-tabular">{activeWatch.reposts}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleWatchlist(activeWatch.id)}
                        className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium ${
                          watchlistSet.has(activeWatch.id)
                            ? 'border-[#00FF66] bg-[#00FF66]/15 text-[#00FF66]'
                            : 'border-white/10 bg-[#050806] text-white hover:border-[#00FF66]/40'
                        }`}
                      >
                        {watchlistSet.has(activeWatch.id) ? (
                          <Check size={16} weight="bold" />
                        ) : (
                          <BookmarkSimple size={16} weight="duotone" />
                        )}
                        <span>
                          {watchlistSet.has(activeWatch.id)
                            ? dict.btn_saved
                            : dict.btn_watch_later}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSendToChat(activeWatch)}
                        className="flex items-center gap-1.5 rounded-xl border border-[#00FF66]/35 bg-[#00FF66]/10 px-3 py-2 text-xs font-semibold text-[#00FF66] hover:bg-[#00FF66]/20"
                      >
                        <PaperPlaneTilt size={15} weight="duotone" />
                        <span>{dict.btn_send_chat}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onShareItem(activeWatch)}
                        className="flex items-center gap-1.5 rounded-xl bg-[#00FF66] px-3.5 py-2 text-xs font-bold text-[#050806]"
                      >
                        <ShareNetwork size={16} weight="bold" />
                        Share
                      </button>
                    </div>
                  </div>

                  {/* Comments Section: [profile pic] [username] / [Write your thoughts... | Post] */}
                  <div className="rounded-2xl border border-white/10 bg-[#0B110D] p-4 space-y-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-white">
                      <ChatCircleDots size={16} weight="duotone" className="text-[#00FF66]" />
                      <span>Comments ({activeWatch.comments.length})</span>
                    </div>

                    <form
                      onSubmit={(e) => handlePostComment(e, activeWatch.id)}
                      className="space-y-2.5 rounded-xl border border-white/10 bg-[#050806] p-3"
                    >
                      <div className="flex items-center gap-2.5">
                        <img
                          src={user.avatarUrl}
                          alt={user.username}
                          referrerPolicy="no-referrer"
                          className="h-7 w-7 rounded-full border border-[#00FF66]/40 object-cover"
                        />
                        <span className="text-xs font-semibold text-white">{user.username}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={commentDraft}
                          onChange={(e) => setCommentDraft(e.target.value)}
                          placeholder="Write your thoughts..."
                          className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0B110D] px-3 py-2 text-xs text-white placeholder:text-neutral-500 outline-none focus:border-[#00FF66]"
                        />
                        <button
                          type="submit"
                          disabled={postingComment || !commentDraft.trim()}
                          className="flex items-center gap-1 rounded-xl bg-[#00FF66] px-3.5 py-2 text-xs font-bold text-[#050806] disabled:opacity-50"
                        >
                          <PaperPlaneTilt size={14} weight="fill" />
                          Post
                        </button>
                      </div>
                    </form>

                    <div className="space-y-3">
                      {activeWatch.comments.map((cmt) => (
                        <div
                          key={cmt.id}
                          className="flex items-start gap-3 border-b border-white/5 pb-3 last:border-b-0 last:pb-0"
                        >
                          <img
                            src={cmt.avatarUrl}
                            alt={cmt.username}
                            referrerPolicy="no-referrer"
                            className="h-8 w-8 rounded-full object-cover"
                          />
                          <div>
                            <p className="text-xs font-semibold text-[#00FF66]">{cmt.username}</p>
                            <p className="mt-0.5 text-xs text-neutral-200">{cmt.text}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : null}
            </div>

            {/* Right Queue Column */}
            <aside className="space-y-3 lg:col-span-4">
              <h2 className="font-display text-sm font-bold uppercase tracking-wider text-neutral-400">
                Up Next ({videoFeed.length})
              </h2>
              <div className="space-y-2.5 max-h-[75vh] overflow-y-auto pr-1">
                {videoFeed.map((item) => {
                  const locked = item.kind === 'agasobanuye' && !canWatchAgasobanuye(user);
                  const showWm = !isPremium || isUploadedMedia(item);
                  return (
                    <div
                      key={item.id}
                      className={`flex w-full items-center gap-2 rounded-xl border p-2 transition-colors ${
                        activeWatch?.id === item.id
                          ? 'border-[#00FF66]/50 bg-[#00FF66]/10'
                          : 'border-white/10 bg-[#0B110D] hover:border-white/25'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedVideo(item);
                          recordWatchSignal(user.id, item, 'view');
                        }}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-lg">
                          <img
                            src={item.thumbnailUrl}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className={`h-full w-full object-cover ${locked ? 'blur-md' : ''}`}
                          />
                          {showWm ? (
                            <img
                              src={PK_TRANSPARENT_WATERMARK_SVG}
                              alt=""
                              className="pointer-events-none absolute right-1 top-1 h-4 w-4 object-contain drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]"
                            />
                          ) : null}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-white">{item.title}</p>
                          <p className="mt-0.5 text-[11px] text-neutral-400">
                            {item.category} · {item.duration}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onShareItem(item)}
                        aria-label={`Share ${item.title}`}
                        title={`Share ${item.title}`}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#050806] text-neutral-300 hover:border-[#00FF66]/45 hover:text-[#00FF66]"
                      >
                        <ShareNetwork size={14} weight="duotone" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
