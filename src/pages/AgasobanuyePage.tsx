import { useEffect, useRef, useState } from 'react';
import {
  BookmarkSimple,
  ChatCircleDots,
  Check,
  FilmStrip,
  Fire,
  House,
  Lock,
  MagnifyingGlass,
  PaperPlaneTilt,
  Play,
  Plus,
  ShareNetwork,
  Sparkle,
} from '@phosphor-icons/react';
import { I18N } from '../data/i18n.ts';
import { FAVICON_EMBLEM_URL, TRANSLATORS } from '../data/seedData.ts';
import type {
  LanguageCode,
  MediaItem,
  PageId,
  PublicRuntimeConfig,
  UserProfile,
} from '../types/pkall.ts';
import { apiFetch } from '../lib/api.ts';
import { addEpisodeToFirestore, isFirebaseSignedIn } from '../lib/firestoreUploads.ts';
import { WatermarkPlayer } from '../components/WatermarkPlayer.tsx';
import { SocialConnectBar } from '../components/SocialConnectBar.tsx';
import { PK_TRANSPARENT_WATERMARK_SVG, PkBrandLogo } from '../components/PkAiLogo.tsx';
import { canWatchAgasobanuye } from '../utils/region.ts';
import { isUploadedMedia, recordWatchSignal } from '../utils/watchBot.ts';

interface AgasobanuyePageProps {
  user: UserProfile;
  media: MediaItem[];
  lang: LanguageCode;
  runtimeConfig: PublicRuntimeConfig | null;
  onMediaUpdated: (item: MediaItem) => void;
  onToggleWatchlist: (mediaId: string) => void;
  onSendToChat: (item: MediaItem) => void;
  onShareItem: (item: MediaItem) => void;
  onNavigate: (page: PageId) => void;
  onOpenPremium: () => void;
}

const AGA_CATEGORIES = [
  'All',
  'Trending Movies',
  'New Movies',
  'Comedy',
  'Cartoon',
  'Horror Movies',
  'Romance Movies',
  'Series',
  'Drama',
] as const;

const ALL_NARRATORS = ['Bose', ...TRANSLATORS.map((t) => t.name)];

export function AgasobanuyePage({
  user,
  media,
  lang,
  runtimeConfig,
  onMediaUpdated,
  onToggleWatchlist,
  onSendToChat,
  onShareItem,
  onNavigate,
  onOpenPremium,
}: AgasobanuyePageProps) {
  const [category, setCategory] = useState<(typeof AGA_CATEGORIES)[number]>('All');
  const [videoTypeFilter, setVideoTypeFilter] = useState<'all' | 'Filme gusa' | 'Serie gusa'>('all');
  const [narrator, setNarrator] = useState<string>('Bose');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMovie, setActiveMovie] = useState<MediaItem | null>(null);
  const [selectedEpisodeId, setSelectedEpisodeId] = useState<string | null>(null);
  const [addEpisodeOpen, setAddEpisodeOpen] = useState(false);
  const [epLabelInput, setEpLabelInput] = useState('');
  const [epTitleInput, setEpTitleInput] = useState('');
  const [epQualityInput, setEpQualityInput] = useState('4K');
  const [epUrlInput, setEpUrlInput] = useState('');
  const [epSaving, setEpSaving] = useState(false);
  const [epError, setEpError] = useState('');
  const [heroIdx, setHeroIdx] = useState(0);
  const [commentText, setCommentText] = useState('');
  const playerSectionRef = useRef<HTMLElement | null>(null);

  const dict = I18N[lang];
  const isPremium = Boolean(user.premiumExpiresAt && user.premiumExpiresAt > Date.now());
  const movies = media.filter((m) => m.kind === 'agasobanuye');
  const featuredMovies = movies.filter((m) => m.featured);
  const heroPool = featuredMovies.length > 0 ? featuredMovies : movies.slice(0, 5);
  const newReleasesMovies = movies
    .filter((m) => m.featured || m.category === 'New Movies' || Number(m.year) >= 2026)
    .slice(0, 10);
  const trendingMovies = movies.filter((m) => m.trending);
  const popularMovies = movies.filter((m) => m.popular);
  const watchlistSet = new Set(user.watchlist || []);

  useEffect(() => {
    if (heroPool.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroIdx((prev) => (prev + 1) % heroPool.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [heroPool.length]);

  const activeHero = heroPool[heroIdx % Math.max(1, heroPool.length)] || null;

  const filteredMovies = movies.filter((m) => {
    const matchesCategory = category === 'All' || m.category === category;
    const matchesType =
      videoTypeFilter === 'all' || (m.videoType || 'Filme gusa') === videoTypeFilter;
    const matchesNarrator =
      narrator === 'Bose' ||
      (m.translatorName || '').toLowerCase() === narrator.toLowerCase();
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      m.title.toLowerCase().includes(q) ||
      (m.translatorName || '').toLowerCase().includes(q) ||
      m.description.toLowerCase().includes(q);
    return matchesCategory && matchesType && matchesNarrator && matchesSearch;
  });

  const currentMovie = activeMovie || filteredMovies[0] || null;
  const movieEpisodes = currentMovie?.episodes || [];
  const activeEpisode =
    movieEpisodes.find((ep) => ep.id === selectedEpisodeId) ||
    (movieEpisodes.length > 0 ? movieEpisodes[movieEpisodes.length - 1] : null);
  const inWatchlist = currentMovie ? watchlistSet.has(currentMovie.id) : false;

  const suggestNextEpisodeLabel = (badge?: string, count?: number): string => {
    const match = (badge || '').match(/S(\d+)\s*EP(\d+)/i);
    if (match) {
      return `S${match[1]} EP${Number(match[2]) + 1}`;
    }
    return `S1 EP${(count || 0) + 1}`;
  };

  const selectAndScrollToMovie = (m: MediaItem) => {
    recordWatchSignal(user.id, m, 'view');
    setActiveMovie(m);
    const eps = m.episodes || [];
    setSelectedEpisodeId(eps.length > 0 ? eps[eps.length - 1].id : null);
    setAddEpisodeOpen(false);
    setEpError('');
    playerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleOpenAddEpisode = () => {
    if (!currentMovie) return;
    setEpLabelInput(suggestNextEpisodeLabel(currentMovie.qualityBadge, movieEpisodes.length));
    setEpTitleInput('');
    setEpQualityInput(
      currentMovie.qualityBadge?.includes('·')
        ? currentMovie.qualityBadge.split('·')[1].trim()
        : '4K'
    );
    setEpUrlInput('');
    setEpError('');
    setAddEpisodeOpen((prev) => !prev);
  };

  const handleAddEpisodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentMovie) return;
    setEpError('');
    setEpSaving(true);
    try {
      const res = await apiFetch<{
        item: MediaItem;
        episode: {
          id: string;
          label: string;
          title?: string;
          quality?: string;
          mediaUrl?: string;
          createdAt: number;
        };
      }>(
        `/api/media/${currentMovie.id}/episodes`,
        {
          method: 'POST',
          body: JSON.stringify({
            label: epLabelInput,
            title: epTitleInput,
            quality: epQualityInput,
            mediaUrl: epUrlInput,
          }),
        }
      );
      if (isFirebaseSignedIn()) {
        try {
          await addEpisodeToFirestore(currentMovie.id, {
            id: res.episode.id,
            label: res.episode.label || epLabelInput,
            title: res.episode.title || epTitleInput,
            quality: res.episode.quality || epQualityInput,
            mediaUrl: res.episode.mediaUrl || epUrlInput,
            createdAt: res.episode.createdAt || Date.now(),
          });
        } catch {
          // Non-blocking when series is a local seed item rather than a user-owned Firestore doc
        }
      }
      onMediaUpdated(res.item);
      setActiveMovie(res.item);
      setSelectedEpisodeId(res.episode.id);
      setAddEpisodeOpen(false);
      setEpUrlInput('');
    } catch (err) {
      setEpError(err instanceof Error ? err.message : 'Failed to add episode.');
    } finally {
      setEpSaving(false);
    }
  };

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentMovie || !commentText.trim()) return;
    try {
      const res = await apiFetch<{ item: MediaItem }>(`/api/media/${currentMovie.id}/interact`, {
        method: 'POST',
        body: JSON.stringify({ action: 'comment', commentText }),
      });
      onMediaUpdated(res.item);
      setActiveMovie(res.item);
      setCommentText('');
    } catch {
      // Ignore
    }
  };

  return (
    <div className="min-h-screen bg-[#050806] pb-24">
      <header className="sticky top-0 z-30 border-b border-[#00FF66]/25 bg-[#050806]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <PkBrandLogo
              className="animate-ring-beat h-9 w-9 rounded-xl border-2 border-[#00FF66] shadow-lg shadow-[#00FF66]/20"
              svgClassName="h-7 w-7"
            />
            <div>
              <h1 className="font-display text-base font-extrabold tracking-tight text-white sm:text-lg">
                <span className="text-[#00FF66]">P</span>K Al<span className="text-[#00FF66]">l</span> · Agasobanuyekeinnow
              </h1>
              <p className="text-[11px] text-neutral-400">
                {user.flag}{' '}
                {canWatchAgasobanuye(user)
                  ? `${user.countryName} (${user.dialCode}) Unlocked`
                  : 'Outside Rwanda & Burundi — Restricted'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-1.5 rounded-xl border border-[#00FF66]/35 bg-[#00FF66]/10 px-3 py-1.5 text-xs font-bold text-[#00FF66] hover:bg-[#00FF66]/20"
          >
            <House size={15} weight="duotone" />
            <span>{dict.nav_home}</span>
          </button>
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl space-y-8 px-4 pt-5 sm:px-6">
        {!canWatchAgasobanuye(user) ? (
          <div className="relative overflow-hidden rounded-3xl border border-amber-400/35 bg-[#0B110D] p-8 text-center">
            <div className="pointer-events-none grid grid-cols-3 gap-4 opacity-30 blur-xl">
              {movies.slice(0, 3).map((m) => (
                <img
                  key={m.id}
                  src={m.thumbnailUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="aspect-[3/4] w-full rounded-xl object-cover"
                />
              ))}
            </div>
            <div className="relative z-10 mx-auto -mt-48 max-w-md rounded-2xl border border-white/15 bg-[#050806]/90 p-5 backdrop-blur-xl">
              <Lock size={30} weight="duotone" className="mx-auto text-amber-300" />
              <h2 className="mt-2 font-display text-base font-bold text-white">
                Agasobanuyekeinnow Locked
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-neutral-300">
                Your country ({user.flag} {user.countryName} {user.dialCode}) sees Agasobanuyekeinnow blurred. Select Rwanda (+250) or Burundi (+257) to stream Agasobanuyekeinnow movies.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('chat')}
                className="mt-3.5 rounded-xl bg-[#00FF66] px-4 py-2 text-xs font-bold text-[#050806]"
              >
                Switch Country in Settings
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Featured Agasobanuyekeinnow Hero Banner */}
            {activeHero ? (
              <section className="relative overflow-hidden rounded-3xl border border-[#00FF66]/30 bg-[#0B110D]">
                <img
                  src={activeHero.thumbnailUrl}
                  alt={activeHero.title}
                  referrerPolicy="no-referrer"
                  className="h-64 w-full object-cover opacity-55 sm:h-80"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#050806] via-[#050806]/60 to-transparent" />
                <div className="absolute inset-0 flex flex-col justify-end p-5 sm:p-8">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span
                      className={`rounded px-2 py-0.5 ${
                        /^S\d+\s*EP/i.test(activeHero.qualityBadge || '')
                          ? 'bg-[#00FF66] text-[#050806]'
                          : 'bg-red-600 text-white'
                      }`}
                    >
                      {activeHero.qualityBadge || 'HD'}
                    </span>
                    <span className="text-[#00FF66]">
                      {activeHero.translatorName} · {activeHero.videoType || 'Filme gusa'} · {activeHero.year}
                    </span>
                  </div>
                  <h2 className="font-display mt-1.5 text-lg font-extrabold text-white sm:text-2xl">
                    {activeHero.title}
                  </h2>
                  <p className="mt-1 max-w-2xl line-clamp-2 text-xs text-neutral-300">
                    {activeHero.description}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => selectAndScrollToMovie(activeHero)}
                      className="flex items-center gap-1.5 rounded-xl bg-[#00FF66] px-4 py-2 text-xs font-bold text-[#050806] hover:bg-[#00E676]"
                    >
                      <Play size={14} weight="fill" />
                      {dict.btn_watch}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleWatchlist(activeHero.id)}
                      className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-black/50 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-sm hover:border-[#00FF66]"
                    >
                      <BookmarkSimple size={14} weight="duotone" className="text-[#00FF66]" />
                      {watchlistSet.has(activeHero.id) ? dict.btn_saved : dict.btn_watch_later}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSendToChat(activeHero)}
                      className="flex items-center gap-1.5 rounded-xl border border-[#00FF66]/35 bg-[#00FF66]/10 px-3.5 py-2 text-xs font-semibold text-[#00FF66]"
                    >
                      <PaperPlaneTilt size={14} weight="fill" />
                      {dict.btn_send_chat}
                    </button>
                    <button
                      type="button"
                      onClick={() => onShareItem(activeHero)}
                      aria-label={`Share ${activeHero.title}`}
                      className="flex items-center gap-1.5 rounded-xl border border-white/25 bg-black/60 px-3 py-2 text-xs font-semibold text-white backdrop-blur-sm hover:border-[#00FF66] hover:text-[#00FF66]"
                    >
                      <ShareNetwork size={14} weight="bold" />
                      <span>Share</span>
                    </button>
                  </div>
                  <div className="mt-4 flex items-center gap-1.5">
                    {heroPool.map((item, idx) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setHeroIdx(idx)}
                        aria-label={`Featured movie ${idx + 1}`}
                        className={`h-1.5 rounded-full transition-all ${
                          idx === heroIdx % heroPool.length
                            ? 'w-6 bg-[#00FF66]'
                            : 'w-1.5 bg-white/40'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </section>
            ) : null}

            {/* Search, Type Filters (Zose / Filme gusa / Serie gusa), Genres & Narrator Filter Pills */}
            <div className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <MagnifyingGlass
                    size={16}
                    weight="duotone"
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#00FF66]"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search Agasobanuyekeinnow movies, translators, or genres..."
                    className="w-full rounded-xl border border-[#00FF66]/25 bg-[#0B110D] py-2 pl-10 pr-4 text-xs text-white placeholder:text-neutral-500 outline-none focus:border-[#00FF66]"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: dict.filter_all },
                      { id: 'Filme gusa', label: dict.filter_movies },
                      { id: 'Serie gusa', label: dict.filter_series },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setVideoTypeFilter(t.id)}
                      className={`whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold ${
                        videoTypeFilter === t.id
                          ? 'bg-[#00FF66] text-[#050806]'
                          : 'border border-white/10 bg-[#0B110D] text-neutral-300 hover:border-[#00FF66]/40'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
                {AGA_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`whitespace-nowrap shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      category === cat
                        ? 'bg-[#00FF66] text-[#050806]'
                        : 'border border-white/10 bg-[#0B110D] text-neutral-300 hover:border-[#00FF66]/40'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
                <span className="shrink-0 pr-1 text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                  {dict.sec_narrators}:
                </span>
                {ALL_NARRATORS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setNarrator(n)}
                    className={`whitespace-nowrap shrink-0 rounded-xl px-3 py-1 text-xs font-semibold transition-colors ${
                      narrator === n
                        ? 'border border-[#00FF66] bg-[#00FF66]/20 text-[#00FF66]'
                        : 'border border-white/10 bg-[#0B110D] text-neutral-300 hover:text-white'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            {/* Expert Cinema Player & Translator Card */}
            {currentMovie ? (
              <section ref={playerSectionRef} className="grid gap-6 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-8">
                  <WatermarkPlayer
                    mediaId={activeEpisode ? `${currentMovie.id}-${activeEpisode.id}` : currentMovie.id}
                    title={
                      activeEpisode
                        ? `${currentMovie.title} — ${activeEpisode.label}`
                        : currentMovie.title
                    }
                    subtitle={`Translated by ${currentMovie.translatorName || 'Kein_now'} · ${currentMovie.year}${activeEpisode?.title ? ` · ${activeEpisode.title}` : ''}`}
                    thumbnailUrl={currentMovie.thumbnailUrl}
                    mediaUrl={activeEpisode?.mediaUrl || currentMovie.mediaUrl}
                    qualityBadge={
                      activeEpisode
                        ? `${activeEpisode.label}${activeEpisode.quality ? ` · ${activeEpisode.quality}` : ''}`
                        : currentMovie.qualityBadge || '4K'
                    }
                    isPremium={isPremium}
                    alwaysWatermark={isUploadedMedia(currentMovie)}
                    onRequestPremium={onOpenPremium}
                    onShare={() => onShareItem(currentMovie)}
                    onPlayTracked={() => recordWatchSignal(user.id, currentMovie, 'view')}
                    onDownloadTracked={() => recordWatchSignal(user.id, currentMovie, 'download')}
                  />

                  {/* Episodes Selector & + Add Episode Display */}
                  <div className="rounded-2xl border border-[#00FF66]/25 bg-[#0B110D] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-[#00FF66] px-2 py-0.5 font-mono-tabular text-[11px] font-extrabold text-[#050806]">
                          {activeEpisode ? activeEpisode.label : currentMovie.qualityBadge || 'HD'}
                        </span>
                        <h3 className="font-display text-sm font-bold text-white">
                          {movieEpisodes.length > 0
                            ? `Episodes (${movieEpisodes.length})`
                            : 'Episode Display & Add'}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={handleOpenAddEpisode}
                        className="flex items-center gap-1 rounded-xl border border-[#00FF66]/45 bg-[#00FF66]/15 px-3 py-1.5 text-xs font-bold text-[#00FF66] hover:bg-[#00FF66]/25 whitespace-nowrap shrink-0"
                      >
                        <Plus size={14} weight="bold" />
                        <span>Add Episode</span>
                      </button>
                    </div>

                    {movieEpisodes.length > 0 ? (
                      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
                        {movieEpisodes.map((ep) => {
                          const isSelected = activeEpisode?.id === ep.id;
                          return (
                            <button
                              key={ep.id}
                              type="button"
                              onClick={() => setSelectedEpisodeId(ep.id)}
                              className={`whitespace-nowrap shrink-0 rounded-xl px-3 py-1.5 font-mono-tabular text-xs font-bold transition-colors ${
                                isSelected
                                  ? 'bg-[#00FF66] text-[#050806]'
                                  : 'border border-white/15 bg-[#050806] text-neutral-200 hover:border-[#00FF66]/50'
                              }`}
                            >
                              {ep.label}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-neutral-400">
                        Single feature display ({currentMovie.qualityBadge || 'HD'}). Click &ldquo;Add Episode&rdquo; to add S1 EP1, S1 EP33, or new parts.
                      </p>
                    )}

                    {addEpisodeOpen ? (
                      <form
                        onSubmit={handleAddEpisodeSubmit}
                        className="space-y-2.5 border-t border-white/10 pt-3"
                      >
                        <div className="grid gap-2 sm:grid-cols-3">
                          <input
                            type="text"
                            required
                            value={epLabelInput}
                            onChange={(e) => setEpLabelInput(e.target.value)}
                            placeholder="e.g. S1 EP34"
                            className="rounded-xl border border-white/15 bg-[#050806] px-3 py-2 font-mono-tabular text-xs font-bold text-white outline-none focus:border-[#00FF66]"
                          />
                          <input
                            type="text"
                            value={epTitleInput}
                            onChange={(e) => setEpTitleInput(e.target.value)}
                            placeholder="Episode title (optional)"
                            className="rounded-xl border border-white/15 bg-[#050806] px-3 py-2 text-xs text-white outline-none focus:border-[#00FF66]"
                          />
                          <select
                            value={epQualityInput}
                            onChange={(e) => setEpQualityInput(e.target.value)}
                            className="rounded-xl border border-white/15 bg-[#050806] px-3 py-2 text-xs font-semibold text-white outline-none focus:border-[#00FF66]"
                          >
                            <option value="4K">4K</option>
                            <option value="HD">HD</option>
                            <option value="1080P">1080P</option>
                            <option value="Dual Audio">Dual Audio</option>
                          </select>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="url"
                            value={epUrlInput}
                            onChange={(e) => setEpUrlInput(e.target.value)}
                            placeholder="Optional HTTPS .mp4 / .webm stream URL"
                            className="min-w-[200px] flex-1 rounded-xl border border-white/15 bg-[#050806] px-3 py-2 text-xs text-white outline-none focus:border-[#00FF66]"
                          />
                          <button
                            type="submit"
                            disabled={epSaving}
                            className="rounded-xl bg-[#00FF66] px-4 py-2 text-xs font-extrabold text-[#050806] hover:bg-[#00E676] disabled:opacity-50"
                          >
                            {epSaving ? 'Saving...' : 'Save Episode'}
                          </button>
                        </div>
                        {epError ? <p className="text-[11px] text-red-400">{epError}</p> : null}
                      </form>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#0B110D] p-4">
                    <div className="flex items-center gap-3">
                      <img
                        src={currentMovie.translatorAvatar || FAVICON_EMBLEM_URL}
                        alt={currentMovie.translatorName || 'Translator'}
                        referrerPolicy="no-referrer"
                        className="h-11 w-11 rounded-full border border-[#00FF66]/50 object-cover"
                      />
                      <div>
                        <p className="text-sm font-bold text-white">
                          {currentMovie.translatorName || 'Kein_now'}
                        </p>
                        <p className="text-xs text-[#00FF66]">
                          Year: {currentMovie.year} ·{' '}
                          {activeEpisode
                            ? `${activeEpisode.label} · ${activeEpisode.quality || '4K'}`
                            : currentMovie.qualityBadge}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleWatchlist(currentMovie.id)}
                        className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                          inWatchlist
                            ? 'border-[#00FF66] bg-[#00FF66]/15 text-[#00FF66]'
                            : 'border-white/15 bg-[#050806] text-white hover:border-[#00FF66]/45'
                        }`}
                      >
                        {inWatchlist ? (
                          <Check size={14} weight="bold" />
                        ) : (
                          <BookmarkSimple size={14} weight="duotone" />
                        )}
                        <span>{inWatchlist ? dict.btn_saved : dict.btn_watch_later}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSendToChat(currentMovie)}
                        className="flex items-center gap-1.5 rounded-xl bg-[#00FF66] px-3 py-2 text-xs font-bold text-[#050806] hover:bg-[#00E676]"
                      >
                        <PaperPlaneTilt size={14} weight="fill" />
                        <span>{dict.btn_send_chat}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onShareItem(currentMovie)}
                        aria-label={`Share ${currentMovie.title}`}
                        className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#050806] px-3 py-2 text-xs font-semibold text-white hover:border-[#00FF66]/45 hover:text-[#00FF66]"
                      >
                        <ShareNetwork size={14} weight="bold" />
                        <span>Share</span>
                      </button>
                    </div>

                    <p className="w-full text-xs text-neutral-300">
                      {currentMovie.description}
                    </p>
                  </div>

                  {/* Comments */}
                  <div className="rounded-2xl border border-white/10 bg-[#0B110D] p-4 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-white">
                      <ChatCircleDots size={16} weight="duotone" className="text-[#00FF66]" />
                      <span>Viewer Thoughts ({currentMovie.comments.length})</span>
                    </div>
                    <form onSubmit={handleComment} className="space-y-2">
                      <div className="flex items-center gap-2">
                        <img
                          src={user.avatarUrl}
                          alt={user.username}
                          referrerPolicy="no-referrer"
                          className="h-7 w-7 rounded-full object-cover"
                        />
                        <span className="text-xs font-semibold text-white">{user.username}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          placeholder="Write your thoughts..."
                          className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#050806] px-3 py-2 text-xs text-white outline-none focus:border-[#00FF66]"
                        />
                        <button
                          type="submit"
                          className="flex items-center gap-1 rounded-xl bg-[#00FF66] px-3.5 py-2 text-xs font-bold text-[#050806]"
                        >
                          <PaperPlaneTilt size={14} weight="fill" />
                          Post
                        </button>
                      </div>
                    </form>
                    <div className="space-y-2">
                      {currentMovie.comments.map((c) => (
                        <div key={c.id} className="flex items-start gap-2.5 text-xs">
                          <img
                            src={c.avatarUrl}
                            alt={c.username}
                            referrerPolicy="no-referrer"
                            className="h-7 w-7 rounded-full object-cover"
                          />
                          <div>
                            <span className="font-semibold text-[#00FF66]">{c.username}: </span>
                            <span className="text-neutral-200">{c.text}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Quick Selection Grid */}
                <div className="grid grid-cols-2 gap-3 content-start lg:col-span-4">
                  {filteredMovies.slice(0, 6).map((m) => {
                    const saved = watchlistSet.has(m.id);
                    return (
                      <div
                        key={m.id}
                        className={`group relative overflow-hidden rounded-2xl border text-left transition-colors ${
                          currentMovie.id === m.id
                            ? 'border-[#00FF66] bg-[#00FF66]/10'
                            : 'border-white/10 bg-[#0B110D] hover:border-[#00FF66]/45'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => selectAndScrollToMovie(m)}
                          className="relative aspect-[3/4] w-full overflow-hidden block text-left"
                        >
                          <img
                            src={m.thumbnailUrl}
                            alt={m.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                          <span
                            className={`absolute left-2 top-2 rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-extrabold shadow ${
                              /^S\d+\s*EP/i.test(m.qualityBadge || '')
                                ? 'bg-[#00FF66] text-[#050806]'
                                : 'bg-red-600 text-white'
                            }`}
                          >
                            {m.qualityBadge || 'HD'}
                          </span>
                          <div className="absolute bottom-2 left-2 right-2">
                            <p className="truncate text-xs font-bold text-white">{m.title}</p>
                            <p className="truncate text-[10px] text-[#00FF66]">
                              {m.translatorName} · {m.year}
                            </p>
                          </div>
                        </button>
                        <div className="absolute right-2 top-2 flex flex-col gap-1.5">
                          <button
                            type="button"
                            onClick={() => onToggleWatchlist(m.id)}
                            aria-label={saved ? 'Remove from watchlist' : 'Add to watchlist'}
                            className={`flex h-7 w-7 items-center justify-center rounded-lg border backdrop-blur-sm ${
                              saved
                                ? 'border-[#00FF66] bg-[#00FF66] text-[#050806]'
                                : 'border-white/25 bg-black/70 text-white hover:border-[#00FF66]'
                            }`}
                          >
                            {saved ? <Check size={13} weight="bold" /> : <Plus size={13} weight="bold" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => onShareItem(m)}
                            aria-label={`Share ${m.title}`}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/25 bg-black/70 text-white backdrop-blur-sm hover:border-[#00FF66] hover:text-[#00FF66]"
                          >
                            <ShareNetwork size={13} weight="duotone" />
                          </button>
                        </div>
                        {!isPremium || isUploadedMedia(m) ? (
                          <img
                            src={PK_TRANSPARENT_WATERMARK_SVG}
                            alt=""
                            className="pointer-events-none absolute bottom-12 right-2 h-4 w-4 object-contain drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]"
                          />
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </section>
            ) : (
              <div className="rounded-2xl border border-white/10 bg-[#0B110D] p-7 text-center text-xs text-neutral-400">
                No Agasobanuyekeinnow movies match this filter yet. Try choosing &ldquo;Bose&rdquo; or &ldquo;All&rdquo;.
              </div>
            )}

            {/* Agasobanuyekeinnow · New Releases Shelf */}
            {newReleasesMovies.length > 0 ? (
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <Sparkle size={17} weight="duotone" className="text-[#00FF66]" />
                  <h2 className="font-display text-sm font-bold text-white sm:text-base">
                    Agasobanuyekeinnow · New Releases
                  </h2>
                </div>
                <div className="no-scrollbar flex items-stretch gap-3 overflow-x-auto pb-2">
                  {newReleasesMovies.map((m) => (
                    <div
                      key={`new-${m.id}`}
                      className="group relative w-40 shrink-0 overflow-hidden rounded-2xl border border-[#00FF66]/20 bg-[#0B110D] text-left hover:border-[#00FF66]/65"
                    >
                      <button
                        type="button"
                        onClick={() => selectAndScrollToMovie(m)}
                        className="block w-full text-left"
                      >
                        <div className="relative aspect-[3/4] overflow-hidden">
                          <img
                            src={m.thumbnailUrl}
                            alt={m.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                          <span
                            className={`absolute left-2 top-2 rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-extrabold shadow ${
                              /^S\d+\s*EP/i.test(m.qualityBadge || '')
                                ? 'bg-[#00FF66] text-[#050806]'
                                : 'bg-red-600 text-white'
                            }`}
                          >
                            {m.qualityBadge || 'HD'}
                          </span>
                          {!isPremium || isUploadedMedia(m) ? (
                            <img
                              src={PK_TRANSPARENT_WATERMARK_SVG}
                              alt=""
                              className="pointer-events-none absolute bottom-2 right-2 h-4 w-4 object-contain drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]"
                            />
                          ) : null}
                        </div>
                        <div className="p-2.5">
                          <p className="truncate text-xs font-bold text-white">{m.title}</p>
                          <p className="truncate text-[10px] text-[#00FF66]">
                            {m.translatorName} · {m.year}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onShareItem(m)}
                        aria-label={`Share ${m.title}`}
                        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-lg border border-white/25 bg-black/70 text-white hover:border-[#00FF66] hover:text-[#00FF66]"
                      >
                        <ShareNetwork size={13} weight="duotone" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {/* Trending Shelf (Filme zigezweho) */}
            {trendingMovies.length > 0 ? (
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <Fire size={18} weight="duotone" className="text-[#00FF66]" />
                  <h2 className="font-display text-base font-bold text-white">
                    {dict.sec_trending_movies}
                  </h2>
                </div>
                <div className="no-scrollbar flex items-stretch gap-3 overflow-x-auto pb-2">
                  {trendingMovies.map((m) => (
                    <div
                      key={`trend-${m.id}`}
                      className="group relative w-40 shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0B110D] text-left hover:border-[#00FF66]/55"
                    >
                      <button
                        type="button"
                        onClick={() => selectAndScrollToMovie(m)}
                        className="block w-full text-left"
                      >
                        <div className="relative aspect-[3/4] overflow-hidden">
                          <img
                            src={m.thumbnailUrl}
                            alt={m.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                          <span
                            className={`absolute left-2 top-2 rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-extrabold shadow ${
                              /^S\d+\s*EP/i.test(m.qualityBadge || '')
                                ? 'bg-[#00FF66] text-[#050806]'
                                : 'bg-red-600 text-white'
                            }`}
                          >
                            {m.qualityBadge || 'HD'}
                          </span>
                          {!isPremium || isUploadedMedia(m) ? (
                            <img
                              src={PK_TRANSPARENT_WATERMARK_SVG}
                              alt=""
                              className="pointer-events-none absolute bottom-2 right-2 h-4 w-4 object-contain drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]"
                            />
                          ) : null}
                        </div>
                        <div className="p-2.5">
                          <p className="truncate text-xs font-bold text-white">{m.title}</p>
                          <p className="truncate text-[10px] text-[#00FF66]">
                            {m.translatorName} · {m.year}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onShareItem(m)}
                        aria-label={`Share ${m.title}`}
                        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-lg border border-white/25 bg-black/70 text-white hover:border-[#00FF66] hover:text-[#00FF66]"
                      >
                        <ShareNetwork size={13} weight="duotone" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {/* Popular Shelf (Filme zikunzwe) */}
            {popularMovies.length > 0 ? (
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <FilmStrip size={18} weight="duotone" className="text-[#00FF66]" />
                  <h2 className="font-display text-base font-bold text-white">
                    {dict.sec_popular_movies}
                  </h2>
                </div>
                <div className="no-scrollbar flex items-stretch gap-3 overflow-x-auto pb-2">
                  {popularMovies.map((m) => (
                    <div
                      key={`pop-${m.id}`}
                      className="group relative w-40 shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0B110D] text-left hover:border-[#00FF66]/55"
                    >
                      <button
                        type="button"
                        onClick={() => selectAndScrollToMovie(m)}
                        className="block w-full text-left"
                      >
                        <div className="relative aspect-[3/4] overflow-hidden">
                          <img
                            src={m.thumbnailUrl}
                            alt={m.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                          <span
                            className={`absolute left-2 top-2 rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-extrabold shadow ${
                              /^S\d+\s*EP/i.test(m.qualityBadge || '')
                                ? 'bg-[#00FF66] text-[#050806]'
                                : 'bg-red-600 text-white'
                            }`}
                          >
                            {m.qualityBadge || 'HD'}
                          </span>
                          {!isPremium || isUploadedMedia(m) ? (
                            <img
                              src={PK_TRANSPARENT_WATERMARK_SVG}
                              alt=""
                              className="pointer-events-none absolute bottom-2 right-2 h-4 w-4 object-contain drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]"
                            />
                          ) : null}
                        </div>
                        <div className="p-2.5">
                          <p className="truncate text-xs font-bold text-white">{m.title}</p>
                          <p className="truncate text-[10px] text-[#00FF66]">
                            {m.translatorName} · {m.year}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onShareItem(m)}
                        aria-label={`Share ${m.title}`}
                        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-lg border border-white/25 bg-black/70 text-white hover:border-[#00FF66] hover:text-[#00FF66]"
                      >
                        <ShareNetwork size={13} weight="duotone" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {/* Full 24-Item Catalog Grid (Filme na serie zose) */}
            {filteredMovies.length > 0 ? (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-white">
                    {dict.sec_all_movies} ({filteredMovies.length})
                  </h2>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                  {filteredMovies.map((m) => {
                    const saved = watchlistSet.has(m.id);
                    return (
                      <div
                        key={`all-${m.id}`}
                        className={`group relative overflow-hidden rounded-2xl border text-left transition-colors ${
                          currentMovie?.id === m.id
                            ? 'border-[#00FF66] bg-[#00FF66]/10'
                            : 'border-white/10 bg-[#0B110D] hover:border-[#00FF66]/45'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => selectAndScrollToMovie(m)}
                          className="relative aspect-[3/4] w-full overflow-hidden block text-left"
                        >
                          <img
                            src={m.thumbnailUrl}
                            alt={m.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                          <span
                            className={`absolute left-2 top-2 rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-extrabold shadow ${
                              /^S\d+\s*EP/i.test(m.qualityBadge || '')
                                ? 'bg-[#00FF66] text-[#050806]'
                                : 'bg-red-600 text-white'
                            }`}
                          >
                            {m.qualityBadge || 'HD'}
                          </span>
                          <div className="absolute bottom-2 left-2 right-2">
                            <p className="truncate text-xs font-bold text-white">{m.title}</p>
                            <p className="truncate text-[10px] text-[#00FF66]">
                              {m.translatorName} · {m.year}
                            </p>
                          </div>
                        </button>
                        <div className="absolute right-2 top-2 flex flex-col gap-1.5">
                          <button
                            type="button"
                            onClick={() => onToggleWatchlist(m.id)}
                            aria-label={saved ? 'Remove from watchlist' : 'Add to watchlist'}
                            className={`flex h-7 w-7 items-center justify-center rounded-lg border backdrop-blur-sm ${
                              saved
                                ? 'border-[#00FF66] bg-[#00FF66] text-[#050806]'
                                : 'border-white/25 bg-black/70 text-white hover:border-[#00FF66]'
                            }`}
                          >
                            {saved ? <Check size={13} weight="bold" /> : <Plus size={13} weight="bold" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => onShareItem(m)}
                            aria-label={`Share ${m.title}`}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/25 bg-black/70 text-white backdrop-blur-sm hover:border-[#00FF66] hover:text-[#00FF66]"
                          >
                            <ShareNetwork size={13} weight="duotone" />
                          </button>
                        </div>
                        {!isPremium || isUploadedMedia(m) ? (
                          <img
                            src={PK_TRANSPARENT_WATERMARK_SVG}
                            alt=""
                            className="pointer-events-none absolute bottom-12 right-2 h-4 w-4 object-contain drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]"
                          />
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </section>
            ) : null}

            {/* Translators Strip (All 14 Narrators) */}
            <section className="space-y-3 border-t border-white/10 pt-6">
              <h2 className="font-display text-base font-bold text-white">
                Featured Translators ({dict.sec_narrators} · {TRANSLATORS.length})
              </h2>
              <div className="no-scrollbar flex items-center gap-3 overflow-x-auto pb-2">
                {TRANSLATORS.map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => setNarrator(tr.name)}
                    className={`flex shrink-0 items-center gap-2.5 rounded-2xl border px-3.5 py-2 transition-colors ${
                      narrator === tr.name
                        ? 'border-[#00FF66] bg-[#00FF66]/15'
                        : 'border-white/10 bg-[#0B110D] hover:border-[#00FF66]/45'
                    }`}
                  >
                    <img
                      src={tr.avatar}
                      alt={tr.name}
                      referrerPolicy="no-referrer"
                      className="h-9 w-9 rounded-full border border-[#00FF66]/40 object-cover"
                    />
                    <div className="text-left">
                      <p className="text-xs font-bold text-white">{tr.name}</p>
                      <p className="text-[10px] text-neutral-400">{tr.specialty}</p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        <SocialConnectBar runtimeConfig={runtimeConfig} />
      </main>
    </div>
  );
}
