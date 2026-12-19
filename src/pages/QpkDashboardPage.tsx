import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowsClockwise,
  Check,
  CloudArrowUp,
  Database,
  Eye,
  EyeSlash,
  FilmReel,
  FilmStrip,
  GameController,
  Image,
  Lock,
  LockOpen,
  MusicNotes,
  Newspaper,
  PencilSimple,
  Plus,
  ShieldWarning,
  Trash,
  Trophy,
  VideoCamera,
} from '@phosphor-icons/react';
import { PkBrandLogo } from '../components/PkAiLogo.tsx';
import { HERO_TRAILER_IMG, TRANSLATORS } from '../data/seedData.ts';
import { signInWithGooglePopup, syncUserAccountRecord } from '../lib/firebase.ts';
import {
  addEpisodeToFirestore,
  deleteUploadFromFirestore,
  isFirebaseSignedIn,
  saveUploadToFirestore,
  updateUploadInFirestore,
} from '../lib/firestoreUploads.ts';
import type { MediaItem, MediaKind, PublicRuntimeConfig } from '../types/pkall.ts';
import { stampWatermarkOnFile } from '../utils/watermark.ts';

interface QpkDashboardPageProps {
  runtimeConfig: PublicRuntimeConfig | null;
  onBack: () => void;
  onMediaChanged: () => void;
}

interface QpkStatus {
  totalMedia: number;
  counts: Record<string, number>;
  connections: {
    firestore: { configured: boolean; projectId: string; databaseId: string };
    cloudinary: { configured: boolean; cloudName: string; uploadPreset: string };
    supabase: { configured: boolean };
  };
}

const QPK_KINDS: Array<{
  kind: MediaKind;
  label: string;
  defaultCategory: string;
  defaultBadge: string;
  Icon: typeof FilmStrip;
}> = [
  { kind: 'trailer', label: 'Movie Trailer', defaultCategory: 'Action', defaultBadge: '4K', Icon: FilmStrip },
  { kind: 'agasobanuye', label: 'Agasobanuyekeinnow', defaultCategory: 'Trending Movies', defaultBadge: 'S1 EP1 · 4K', Icon: VideoCamera },
  { kind: 'reel', label: 'Short Reel', defaultCategory: 'Reels', defaultBadge: 'HD', Icon: FilmReel },
  { kind: 'music_video', label: 'Music Video', defaultCategory: 'Afrobeats', defaultBadge: '1080P', Icon: MusicNotes },
  { kind: 'music_audio', label: 'Music Audio', defaultCategory: 'Afrobeats', defaultBadge: 'HI-RES', Icon: MusicNotes },
  { kind: 'gaming', label: 'Gaming Video', defaultCategory: 'GTA V', defaultBadge: '8K', Icon: GameController },
  { kind: 'sports_player', label: 'Sports Highlight', defaultCategory: 'Football', defaultBadge: 'LIVE HD', Icon: Trophy },
  { kind: 'news', label: 'Entertainment News', defaultCategory: 'Live Entertainment', defaultBadge: 'NEWS', Icon: Newspaper },
];

async function qpkFetch<T>(
  path: string,
  token: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function QpkDashboardPage({
  runtimeConfig,
  onBack,
  onMediaChanged,
}: QpkDashboardPageProps) {
  // Password gate state (dashboard UI is NEVER rendered while qpkToken is null)
  const [qpkToken, setQpkToken] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Dashboard state
  const [activeTab, setActiveTab] = useState<'upload' | 'library' | 'connections'>('upload');
  const [status, setStatus] = useState<QpkStatus | null>(null);
  const [mediaList, setMediaList] = useState<MediaItem[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [firebaseConnected, setFirebaseConnected] = useState(isFirebaseSignedIn());
  const [connectingGoogle, setConnectingGoogle] = useState(false);

  // Upload form state
  const [kind, setKind] = useState<MediaKind>('agasobanuye');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Trending Movies');
  const [year, setYear] = useState('2026');
  const [qualityBadge, setQualityBadge] = useState('S1 EP1 · 4K');
  const [duration, setDuration] = useState('02:30');
  const [description, setDescription] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [downloadUrl, setDownloadUrl] = useState('');
  const [movieAddress, setMovieAddress] = useState('');
  const [videoType, setVideoType] = useState<'Filme gusa' | 'Serie gusa'>('Serie gusa');
  const [translatorName, setTranslatorName] = useState('Kein_now');
  const [artistName, setArtistName] = useState('');
  const [albumName, setAlbumName] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [featured, setFeatured] = useState(false);
  const [trending, setTrending] = useState(false);
  const [popular, setPopular] = useState(false);

  const [uploadingAsset, setUploadingAsset] = useState<'video' | 'image' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadMsg, setUploadMsg] = useState('');
  const [uploadErr, setUploadErr] = useState('');

  // Library management state
  const [libFilter, setLibFilter] = useState<'all' | MediaKind>('all');
  const [libSearch, setLibSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editBadge, setEditBadge] = useState('');
  const [editMediaUrl, setEditMediaUrl] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [epTargetId, setEpTargetId] = useState<string | null>(null);
  const [epLabel, setEpLabel] = useState('');
  const [epTitle, setEpTitle] = useState('');
  const [epQuality, setEpQuality] = useState('4K');
  const [epUrl, setEpUrl] = useState('');
  const [savingEp, setSavingEp] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [libError, setLibError] = useState('');

  const loadDashboardData = async (token: string) => {
    setLoadingData(true);
    try {
      const [statusRes, mediaRes] = await Promise.all([
        qpkFetch<QpkStatus>('/api/qpk/status', token),
        qpkFetch<{ media: MediaItem[] }>('/api/qpk/media', token),
      ]);
      setStatus(statusRes);
      setMediaList(mediaRes.media);
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'Unable to load Qpk data.');
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    if (qpkToken) {
      setFirebaseConnected(isFirebaseSignedIn());
      void loadDashboardData(qpkToken);
    }
  }, [qpkToken]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!password) {
      setAuthError('Enter your Qpk password to continue.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await fetch('/api/qpk/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        error?: string;
      };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Access denied. Incorrect Qpk password.');
        setQpkToken(null);
        return;
      }
      setPassword('');
      setQpkToken(data.token);
    } catch {
      setAuthError('Unable to verify password right now.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLockAndExit = () => {
    setQpkToken(null);
    setPassword('');
    setAuthError('');
    setMediaList([]);
    setStatus(null);
    onMediaChanged();
    onBack();
  };

  const handleConnectGoogleFirestore = async () => {
    setConnectingGoogle(true);
    setUploadErr('');
    try {
      const { user } = await signInWithGooglePopup();
      void syncUserAccountRecord(user, 'RW');
      setFirebaseConnected(true);
      setUploadMsg('Google connected — Qpk uploads will now also save directly to Cloud Firestore.');
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'Could not connect Google for Firestore.');
    } finally {
      setConnectingGoogle(false);
    }
  };

  const uploadToCloudinary = async (
    file: File,
    resourceType: 'video' | 'image'
  ): Promise<string> => {
    const cloudName =
      status?.connections.cloudinary.cloudName || runtimeConfig?.cloudinaryCloudName || 'memtnatf';
    const preset =
      status?.connections.cloudinary.uploadPreset || runtimeConfig?.cloudinaryUploadPreset || 'Popkein';

    const form = new FormData();
    form.append('file', file);
    form.append('upload_preset', preset);
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/upload`,
      { method: 'POST', body: form }
    );
    if (!res.ok) {
      throw new Error('Cloudinary upload failed. Check preset settings or paste an HTTPS URL.');
    }
    const data = (await res.json()) as { secure_url?: string };
    if (!data.secure_url) {
      throw new Error('Cloudinary did not return a secure media URL.');
    }
    return data.secure_url;
  };

  const handleAssetPick = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: 'video' | 'image'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadErr('');
    setUploadMsg('');
    setUploadingAsset(type);
    try {
      if (type === 'video') {
        const url = await uploadToCloudinary(file, type);
        setMediaUrl(url);
        if (!downloadUrl) setDownloadUrl(url);
        if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 60));
        setUploadMsg('Media file uploaded with PK watermark protection.');
      } else {
        const { file: stampedFile } = await stampWatermarkOnFile(file);
        const url = await uploadToCloudinary(stampedFile, type);
        setThumbnailUrl(url);
        setUploadMsg('Cover image watermarked & uploaded to Cloudinary.');
      }
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadingAsset(null);
      e.target.value = '';
    }
  };

  const handleKindSelect = (nextKind: MediaKind) => {
    setKind(nextKind);
    const meta = QPK_KINDS.find((k) => k.kind === nextKind);
    if (meta) {
      setCategory(meta.defaultCategory);
      setQualityBadge(meta.defaultBadge);
    }
    setUploadMsg('');
    setUploadErr('');
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qpkToken) return;
    if (!title.trim()) {
      setUploadErr('Enter a media title before publishing.');
      return;
    }

    setSubmitting(true);
    setUploadErr('');
    setUploadMsg('');
    try {
      const res = await qpkFetch<{ item: MediaItem; supabaseMirrored: boolean }>(
        '/api/qpk/upload',
        qpkToken,
        {
          method: 'POST',
          body: JSON.stringify({
            kind,
            title: title.trim(),
            category: category.trim() || 'Featured',
            year: year.trim() || '2026',
            qualityBadge: qualityBadge.trim() || 'HD',
            duration: duration.trim() || '02:30',
            description: description.trim(),
            thumbnailUrl: thumbnailUrl.trim() || HERO_TRAILER_IMG,
            mediaUrl: mediaUrl.trim(),
            downloadUrl: downloadUrl.trim() || mediaUrl.trim(),
            movieAddress: movieAddress.trim(),
            videoType: kind === 'agasobanuye' ? videoType : undefined,
            translatorName: kind === 'agasobanuye' ? translatorName : undefined,
            artistName:
              kind === 'music_audio' || kind === 'music_video' ? artistName.trim() : undefined,
            albumName:
              kind === 'music_audio' || kind === 'music_video' ? albumName.trim() : undefined,
            sourceName: kind === 'news' ? sourceName.trim() : undefined,
            externalUrl: kind === 'news' ? externalUrl.trim() : undefined,
            featured,
            trending,
            popular,
          }),
        }
      );

      let fsSaved = false;
      if (isFirebaseSignedIn()) {
        try {
          const fsRes = await saveUploadToFirestore(res.item);
          fsSaved = fsRes.saved;
        } catch {
          fsSaved = false;
        }
      }

      setMediaList((prev) => [res.item, ...prev]);
      setStatus((prev) =>
        prev
          ? {
              ...prev,
              totalMedia: prev.totalMedia + 1,
              counts: {
                ...prev.counts,
                [res.item.kind]: (prev.counts[res.item.kind] || 0) + 1,
              },
            }
          : prev
      );
      onMediaChanged();

      const savedTargets = ['App Database'];
      if (fsSaved) savedTargets.push('Firestore');
      if (res.supabaseMirrored) savedTargets.push('Supabase');
      setUploadMsg(`Published "${res.item.title}" to ${savedTargets.join(' + ')}.`);

      setTitle('');
      setDescription('');
      setMediaUrl('');
      setThumbnailUrl('');
      setDownloadUrl('');
      setMovieAddress('');
      setArtistName('');
      setAlbumName('');
      setSourceName('');
      setExternalUrl('');
      setFeatured(false);
      setTrending(false);
      setPopular(false);
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'Unable to publish upload.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (item: MediaItem) => {
    if (!qpkToken || !editTitle.trim()) return;
    setSavingEdit(true);
    setLibError('');
    try {
      const res = await qpkFetch<{ item: MediaItem }>(
        `/api/qpk/media/${encodeURIComponent(item.id)}`,
        qpkToken,
        {
          method: 'PUT',
          body: JSON.stringify({
            title: editTitle.trim(),
            category: editCategory.trim() || item.category,
            qualityBadge: editBadge.trim() || item.qualityBadge,
            mediaUrl: editMediaUrl.trim(),
            description: editDescription.trim(),
          }),
        }
      );
      if (isFirebaseSignedIn()) {
        try {
          await updateUploadInFirestore(item.id, {
            title: editTitle.trim(),
            category: editCategory.trim() || item.category,
            qualityBadge: editBadge.trim() || item.qualityBadge,
            mediaUrl: editMediaUrl.trim(),
            description: editDescription.trim(),
          });
        } catch {
          // Non-blocking when item is not owned in Firestore
        }
      }
      setMediaList((prev) => prev.map((m) => (m.id === item.id ? res.item : m)));
      onMediaChanged();
      setEditingId(null);
    } catch (err) {
      setLibError(err instanceof Error ? err.message : 'Unable to update item.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAddEpisode = async (item: MediaItem) => {
    if (!qpkToken || !epLabel.trim()) return;
    setSavingEp(true);
    setLibError('');
    try {
      const res = await qpkFetch<{
        item: MediaItem;
        episode: {
          id: string;
          label: string;
          title?: string;
          quality?: string;
          mediaUrl?: string;
          createdAt: number;
        };
      }>(`/api/qpk/media/${encodeURIComponent(item.id)}/episodes`, qpkToken, {
        method: 'POST',
        body: JSON.stringify({
          label: epLabel.trim(),
          title: epTitle.trim(),
          quality: epQuality.trim() || '4K',
          mediaUrl: epUrl.trim(),
        }),
      });
      if (isFirebaseSignedIn()) {
        try {
          await addEpisodeToFirestore(item.id, {
            id: res.episode.id,
            label: res.episode.label,
            title: res.episode.title,
            quality: res.episode.quality,
            mediaUrl: res.episode.mediaUrl,
            createdAt: res.episode.createdAt || Date.now(),
          });
        } catch {
          // Non-blocking when item isn't in Firestore
        }
      }
      setMediaList((prev) => prev.map((m) => (m.id === item.id ? res.item : m)));
      onMediaChanged();
      setEpTargetId(null);
      setEpLabel('');
      setEpTitle('');
      setEpUrl('');
    } catch (err) {
      setLibError(err instanceof Error ? err.message : 'Unable to add episode.');
    } finally {
      setSavingEp(false);
    }
  };

  const handleDelete = async (mediaId: string) => {
    if (!qpkToken) return;
    setDeletingId(mediaId);
    setLibError('');
    try {
      await qpkFetch<{ deleted: boolean }>(
        `/api/qpk/media/${encodeURIComponent(mediaId)}`,
        qpkToken,
        { method: 'DELETE' }
      );
      if (isFirebaseSignedIn()) {
        try {
          await deleteUploadFromFirestore(mediaId);
        } catch {
          // Non-blocking when item isn't in Firestore
        }
      }
      setMediaList((prev) => prev.filter((m) => m.id !== mediaId));
      onMediaChanged();
      setConfirmDeleteId(null);
    } catch (err) {
      setLibError(err instanceof Error ? err.message : 'Unable to delete item.');
    } finally {
      setDeletingId(null);
    }
  };

  // --- STRICT PASSWORD GATE: Dashboard is NOT rendered until server verifies password ---
  if (!qpkToken) {
    return (
      <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-[#04140B] p-4">
        <div className="pointer-events-none absolute inset-0">
          <img
            src={HERO_TRAILER_IMG}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="h-full w-full scale-110 object-cover opacity-20 blur-2xl"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-[#00FF66]/15 via-[#04140B]/92 to-[#050806]" />
        </div>

        <div className="relative z-10 w-full max-w-sm rounded-3xl border border-[#00FF66]/35 bg-[#07110B]/92 p-6 shadow-2xl shadow-black/75 backdrop-blur-xl">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-400 hover:text-[#00FF66]"
          >
            <ArrowLeft size={14} weight="bold" />
            Back to Login
          </button>

          <div className="mt-4 flex flex-col items-center text-center">
            <PkBrandLogo
              className="h-16 w-16 rounded-2xl border-2 border-[#00FF66] shadow-lg shadow-[#00FF66]/20"
              svgClassName="h-12 w-12"
            />
            <div className="mt-3 flex items-center gap-1.5">
              <Lock size={16} weight="duotone" className="text-[#00FF66]" />
              <h1 className="font-display text-xl font-extrabold text-white">Qpk Access</h1>
            </div>
            <p className="mt-1 text-xs text-neutral-400">
              Enter your owner password to unlock the Qpk media dashboard.
            </p>
          </div>

          <form onSubmit={handleUnlock} className="mt-5 space-y-3.5">
            <div>
              <label htmlFor="qpk-passcode" className="block text-xs font-medium text-neutral-300">
                Qpk Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="qpk-passcode"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoFocus
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter Qpk password"
                  className="w-full rounded-xl border border-[#00FF66]/30 bg-[#050806] px-3.5 py-2.5 pr-11 text-xs text-white placeholder:text-neutral-500 outline-none focus:border-[#00FF66]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-neutral-400 hover:text-[#00FF66]"
                >
                  {showPassword ? <EyeSlash size={16} weight="duotone" /> : <Eye size={16} weight="duotone" />}
                </button>
              </div>
            </div>

            {authError ? (
              <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-200">
                <ShieldWarning size={15} weight="duotone" className="mt-0.5 shrink-0 text-red-400" />
                <span>{authError}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={authLoading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#00FF66] py-2.5 text-xs font-bold text-[#050806] transition-transform hover:bg-[#00E676] active:scale-[0.99] disabled:opacity-60"
            >
              <LockOpen size={15} weight="bold" />
              {authLoading ? 'Verifying...' : 'Unlock Qpk Dashboard'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const filteredLibrary = mediaList.filter((item) => {
    const matchKind = libFilter === 'all' || item.kind === libFilter;
    const q = libSearch.trim().toLowerCase();
    const matchSearch =
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      (item.translatorName || '').toLowerCase().includes(q) ||
      (item.artistName || '').toLowerCase().includes(q);
    return matchKind && matchSearch;
  });

  // --- UNLOCKED QPK DASHBOARD ---
  return (
    <div className="min-h-screen bg-[#050806] pb-12 text-[#F2F7F4]">
      <header className="sticky top-0 z-30 border-b border-[#00FF66]/25 bg-[#050806]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <PkBrandLogo
              className="h-9 w-9 rounded-xl border border-[#00FF66]/70 shadow-sm shadow-[#00FF66]/20"
              svgClassName="h-7 w-7"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-base font-extrabold text-white sm:text-lg">
                  <span className="text-[#00FF66]">Qpk</span> Media Dashboard
                </h1>
                <span className="rounded-lg border border-[#00FF66]/35 bg-[#00FF66]/10 px-2 py-0.5 text-[10px] font-bold text-[#00FF66]">
                  {mediaList.length} Items
                </span>
              </div>
              <p className="text-[11px] text-neutral-400">
                Upload &amp; manage all media across PK All · Firestore, Cloudinary &amp; Supabase
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!firebaseConnected ? (
              <button
                type="button"
                onClick={() => void handleConnectGoogleFirestore()}
                disabled={connectingGoogle}
                className="rounded-xl border border-[#00FF66]/40 bg-[#00FF66]/10 px-3 py-1.5 text-[11px] font-bold text-[#00FF66] hover:bg-[#00FF66]/20 disabled:opacity-60"
              >
                {connectingGoogle ? 'Connecting...' : 'Connect Google (Firestore)'}
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleLockAndExit}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0B110D] px-3 py-1.5 text-xs font-semibold text-neutral-200 hover:border-red-400/50 hover:text-red-300"
            >
              <Lock size={14} weight="duotone" />
              Lock &amp; Exit
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 pt-5 sm:px-6">
        {/* Connection Summary Chips */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#0B110D] px-4 py-3">
            <div>
              <p className="text-[11px] font-bold text-white">Firebase Firestore</p>
              <p className="text-[10px] text-neutral-400">
                {firebaseConnected
                  ? 'Google Auth active · Cloud sync ON'
                  : status?.connections.firestore.configured
                    ? 'Configured · Connect Google to write'
                    : 'Not configured'}
              </p>
            </div>
            <Database
              size={20}
              weight="duotone"
              className={firebaseConnected ? 'text-[#00FF66]' : 'text-amber-300'}
            />
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#0B110D] px-4 py-3">
            <div>
              <p className="text-[11px] font-bold text-white">Cloudinary CDN</p>
              <p className="text-[10px] text-neutral-400">
                {status?.connections.cloudinary.configured
                  ? `Cloud: ${status.connections.cloudinary.cloudName}`
                  : 'Ready to configure'}
              </p>
            </div>
            <CloudArrowUp
              size={20}
              weight="duotone"
              className={status?.connections.cloudinary.configured ? 'text-[#00FF66]' : 'text-neutral-500'}
            />
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#0B110D] px-4 py-3">
            <div>
              <p className="text-[11px] font-bold text-white">Supabase Mirror</p>
              <p className="text-[10px] text-neutral-400">
                {status?.connections.supabase.configured
                  ? 'Connected · Auto-mirroring uploads'
                  : 'Optional (set env vars to enable)'}
              </p>
            </div>
            <Database
              size={20}
              weight="duotone"
              className={status?.connections.supabase.configured ? 'text-[#00FF66]' : 'text-neutral-500'}
            />
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/10 bg-[#0B110D] p-1">
          {[
            { id: 'upload' as const, label: 'Upload All Media' },
            { id: 'library' as const, label: `Manage Library (${mediaList.length})` },
            { id: 'connections' as const, label: 'Connections & Stats' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-xl py-2.5 text-xs font-bold transition-colors ${
                activeTab === tab.id
                  ? 'bg-[#00FF66] text-[#050806]'
                  : 'text-neutral-300 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* TAB 1: UPLOAD MEDIA */}
        {activeTab === 'upload' ? (
          <form
            onSubmit={handleUploadSubmit}
            className="space-y-5 rounded-3xl border border-[#00FF66]/25 bg-[#0B110D] p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#00FF66]/30 bg-[#00FF66]/10 px-3.5 py-2.5 text-xs text-[#E8FFF0]">
              <span className="font-semibold">
                In-app view only · Export &amp; external download disabled
              </span>
              <span className="text-[11px] text-[#00FF66]">
                PK watermark locked on every upload
              </span>
            </div>

            <div>
              <p className="mb-2 text-xs font-bold text-white">1. Choose PK All Section</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {QPK_KINDS.map((opt) => {
                  const Icon = opt.Icon;
                  const active = kind === opt.kind;
                  return (
                    <button
                      key={opt.kind}
                      type="button"
                      onClick={() => handleKindSelect(opt.kind)}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                        active
                          ? 'border-[#00FF66] bg-[#00FF66]/15 text-[#00FF66]'
                          : 'border-white/10 bg-[#050806] text-neutral-300 hover:border-[#00FF66]/40'
                      }`}
                    >
                      <Icon size={16} weight="duotone" className="shrink-0" />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-neutral-300">Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter exact media title"
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#050806] px-3 py-2 text-xs text-white outline-none focus:border-[#00FF66]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-300">Category</label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Action, Comedy, Afrobeats..."
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#050806] px-3 py-2 text-xs text-white outline-none focus:border-[#00FF66]"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-neutral-300">Year</label>
                  <input
                    type="text"
                    maxLength={4}
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#050806] px-2.5 py-2 text-xs text-white outline-none focus:border-[#00FF66]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-300">Badge</label>
                  <input
                    type="text"
                    value={qualityBadge}
                    onChange={(e) => setQualityBadge(e.target.value)}
                    placeholder="4K / S1 EP1"
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#050806] px-2.5 py-2 text-xs text-white outline-none focus:border-[#00FF66]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-300">Length</label>
                  <input
                    type="text"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    placeholder="02:30"
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#050806] px-2.5 py-2 text-xs text-white outline-none focus:border-[#00FF66]"
                  />
                </div>
              </div>
            </div>

            {kind === 'agasobanuye' ? (
              <div className="grid gap-3.5 rounded-2xl border border-[#00FF66]/20 bg-[#050806] p-3.5 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-300">Type</label>
                  <select
                    value={videoType}
                    onChange={(e) =>
                      setVideoType(e.target.value === 'Serie gusa' ? 'Serie gusa' : 'Filme gusa')
                    }
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#0B110D] px-3 py-2 text-xs text-white outline-none focus:border-[#00FF66]"
                  >
                    <option value="Serie gusa">Serie gusa (Series)</option>
                    <option value="Filme gusa">Filme gusa (Single Movie)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-300">Narrator</label>
                  <select
                    value={translatorName}
                    onChange={(e) => setTranslatorName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#0B110D] px-3 py-2 text-xs text-white outline-none focus:border-[#00FF66]"
                  >
                    {TRANSLATORS.map((t) => (
                      <option key={t.id} value={t.name}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-300">
                    Movie Address / Download Ref
                  </label>
                  <input
                    type="text"
                    value={movieAddress}
                    onChange={(e) => setMovieAddress(e.target.value)}
                    placeholder="https://... or Server Path"
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#0B110D] px-3 py-2 text-xs text-white outline-none focus:border-[#00FF66]"
                  />
                </div>
              </div>
            ) : null}

            {kind === 'music_audio' || kind === 'music_video' ? (
              <div className="grid gap-3.5 rounded-2xl border border-[#00FF66]/20 bg-[#050806] p-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-neutral-300">Artist Name</label>
                  <input
                    type="text"
                    value={artistName}
                    onChange={(e) => setArtistName(e.target.value)}
                    placeholder="Artist name"
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#0B110D] px-3 py-2 text-xs text-white outline-none focus:border-[#00FF66]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-300">Album Name</label>
                  <input
                    type="text"
                    value={albumName}
                    onChange={(e) => setAlbumName(e.target.value)}
                    placeholder="Album or EP"
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#0B110D] px-3 py-2 text-xs text-white outline-none focus:border-[#00FF66]"
                  />
                </div>
              </div>
            ) : null}

            {kind === 'news' ? (
              <div className="grid gap-3.5 rounded-2xl border border-[#00FF66]/20 bg-[#050806] p-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-neutral-300">Source Name</label>
                  <input
                    type="text"
                    value={sourceName}
                    onChange={(e) => setSourceName(e.target.value)}
                    placeholder="e.g. PK All Sports Desk"
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#0B110D] px-3 py-2 text-xs text-white outline-none focus:border-[#00FF66]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-300">External Story URL</label>
                  <input
                    type="url"
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    placeholder="https://..."
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#0B110D] px-3 py-2 text-xs text-white outline-none focus:border-[#00FF66]"
                  />
                </div>
              </div>
            ) : null}

            {/* Cloudinary File Uploaders + URL Inputs */}
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="space-y-2 rounded-2xl border border-white/10 bg-[#050806] p-3.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-white">Video / Audio File or URL</label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#00FF66]/45 bg-[#00FF66]/10 px-2.5 py-1 text-[11px] font-bold text-[#00FF66] hover:bg-[#00FF66]/20">
                    <CloudArrowUp size={13} weight="bold" />
                    {uploadingAsset === 'video' ? 'Uploading...' : 'Upload to Cloudinary'}
                    <input
                      type="file"
                      accept="video/*,audio/*"
                      onChange={(e) => void handleAssetPick(e, 'video')}
                      className="hidden"
                    />
                  </label>
                </div>
                <input
                  type="url"
                  value={mediaUrl}
                  onChange={(e) => setMediaUrl(e.target.value)}
                  placeholder="https://res.cloudinary.com/... or YouTube/MP4 URL"
                  className="w-full rounded-xl border border-white/15 bg-[#0B110D] px-3 py-2 text-xs text-white outline-none focus:border-[#00FF66]"
                />
                <input
                  type="url"
                  value={downloadUrl}
                  onChange={(e) => setDownloadUrl(e.target.value)}
                  placeholder="Optional Download URL"
                  className="w-full rounded-xl border border-white/15 bg-[#0B110D] px-3 py-2 text-xs text-white outline-none focus:border-[#00FF66]"
                />
              </div>

              <div className="space-y-2 rounded-2xl border border-white/10 bg-[#050806] p-3.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-white">Poster / Cover Image</label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#00FF66]/45 bg-[#00FF66]/10 px-2.5 py-1 text-[11px] font-bold text-[#00FF66] hover:bg-[#00FF66]/20">
                    <Image size={13} weight="bold" />
                    {uploadingAsset === 'image' ? 'Uploading...' : 'Upload Cover'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleAssetPick(e, 'image')}
                      className="hidden"
                    />
                  </label>
                </div>
                <input
                  type="url"
                  value={thumbnailUrl}
                  onChange={(e) => setThumbnailUrl(e.target.value)}
                  placeholder="https://res.cloudinary.com/... (auto-filled on upload)"
                  className="w-full rounded-xl border border-white/15 bg-[#0B110D] px-3 py-2 text-xs text-white outline-none focus:border-[#00FF66]"
                />
                {thumbnailUrl ? (
                  <img
                    src={thumbnailUrl}
                    alt="Cover preview"
                    referrerPolicy="no-referrer"
                    className="h-16 w-28 rounded-lg border border-white/15 object-cover"
                  />
                ) : null}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-300">Description</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Write description, storyline, or #hashtags..."
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#050806] px-3 py-2 text-xs text-white outline-none focus:border-[#00FF66]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-200">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                  className="h-4 w-4 accent-[#00FF66]"
                />
                Featured
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={trending}
                  onChange={(e) => setTrending(e.target.checked)}
                  className="h-4 w-4 accent-[#00FF66]"
                />
                Trending
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={popular}
                  onChange={(e) => setPopular(e.target.checked)}
                  className="h-4 w-4 accent-[#00FF66]"
                />
                Popular
              </label>
            </div>

            {uploadMsg ? (
              <div className="rounded-xl border border-[#00FF66]/35 bg-[#00FF66]/10 px-3.5 py-2.5 text-xs font-semibold text-[#00FF66]">
                {uploadMsg}
              </div>
            ) : null}
            {uploadErr ? (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                {uploadErr}
              </div>
            ) : null}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting || uploadingAsset !== null}
                className="inline-flex items-center gap-2 rounded-xl bg-[#00FF66] px-6 py-2.5 text-xs font-bold text-[#050806] hover:bg-[#00E676] disabled:opacity-60"
              >
                <CloudArrowUp size={16} weight="bold" />
                {submitting ? 'Publishing...' : 'Publish to PK All'}
              </button>
            </div>
          </form>
        ) : null}

        {/* TAB 2: MANAGE LIBRARY */}
        {activeTab === 'library' ? (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setLibFilter('all')}
                  className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold ${
                    libFilter === 'all'
                      ? 'bg-[#00FF66] text-[#050806]'
                      : 'border border-white/10 bg-[#0B110D] text-neutral-300'
                  }`}
                >
                  All ({mediaList.length})
                </button>
                {QPK_KINDS.map((opt) => (
                  <button
                    key={opt.kind}
                    type="button"
                    onClick={() => setLibFilter(opt.kind)}
                    className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold ${
                      libFilter === opt.kind
                        ? 'bg-[#00FF66] text-[#050806]'
                        : 'border border-white/10 bg-[#0B110D] text-neutral-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="search"
                  value={libSearch}
                  onChange={(e) => setLibSearch(e.target.value)}
                  placeholder="Search media..."
                  className="rounded-xl border border-white/15 bg-[#0B110D] px-3 py-1.5 text-xs text-white outline-none focus:border-[#00FF66]"
                />
                <button
                  type="button"
                  onClick={() => qpkToken && void loadDashboardData(qpkToken)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-[#0B110D] text-neutral-300 hover:border-[#00FF66]/45 hover:text-[#00FF66]"
                  aria-label="Refresh library"
                >
                  <ArrowsClockwise size={14} weight="bold" className={loadingData ? 'animate-spin' : ''} />
                </button>
              </div>
            </div>

            {libError ? (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs text-red-200">
                {libError}
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredLibrary.map((item) => {
                const isEditing = editingId === item.id;
                const isAddingEp = epTargetId === item.id;
                const isDeleting = confirmDeleteId === item.id;

                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-2.5 rounded-2xl border border-white/10 bg-[#0B110D] p-3"
                  >
                    <div className="flex items-start gap-3">
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="h-16 w-20 shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="rounded bg-[#00FF66]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#00FF66]">
                          {item.kind.replace('_', ' ')}
                        </span>
                        <h3 className="mt-1 truncate text-xs font-bold text-white">{item.title}</h3>
                        <p className="truncate text-[10px] text-neutral-400">
                          {item.category} · {item.qualityBadge || 'HD'} · {item.year}
                        </p>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2 border-t border-white/10 pt-2">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          placeholder="Title"
                          className="w-full rounded-lg border border-white/15 bg-[#050806] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#00FF66]"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value)}
                            placeholder="Category"
                            className="rounded-lg border border-white/15 bg-[#050806] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#00FF66]"
                          />
                          <input
                            type="text"
                            value={editBadge}
                            onChange={(e) => setEditBadge(e.target.value)}
                            placeholder="Badge"
                            className="rounded-lg border border-white/15 bg-[#050806] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#00FF66]"
                          />
                        </div>
                        <input
                          type="url"
                          value={editMediaUrl}
                          onChange={(e) => setEditMediaUrl(e.target.value)}
                          placeholder="Stream URL"
                          className="w-full rounded-lg border border-white/15 bg-[#050806] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#00FF66]"
                        />
                        <textarea
                          rows={2}
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          placeholder="Description"
                          className="w-full rounded-lg border border-white/15 bg-[#050806] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#00FF66]"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-lg border border-white/15 px-2.5 py-1 text-[10px] font-semibold text-neutral-300"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => void handleSaveEdit(item)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#00FF66] px-2.5 py-1 text-[10px] font-bold text-[#050806]"
                          >
                            <Check size={11} weight="bold" />
                            {savingEdit ? 'Saving...' : 'Save'}
                          </button>
                        </div>
                      </div>
                    ) : isAddingEp ? (
                      <div className="space-y-2 border-t border-white/10 pt-2">
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={epLabel}
                            onChange={(e) => setEpLabel(e.target.value)}
                            placeholder="S1 EP34"
                            className="rounded-lg border border-white/15 bg-[#050806] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#00FF66]"
                          />
                          <input
                            type="text"
                            value={epQuality}
                            onChange={(e) => setEpQuality(e.target.value)}
                            placeholder="4K"
                            className="rounded-lg border border-white/15 bg-[#050806] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#00FF66]"
                          />
                        </div>
                        <input
                          type="text"
                          value={epTitle}
                          onChange={(e) => setEpTitle(e.target.value)}
                          placeholder="Episode title (optional)"
                          className="w-full rounded-lg border border-white/15 bg-[#050806] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#00FF66]"
                        />
                        <input
                          type="url"
                          value={epUrl}
                          onChange={(e) => setEpUrl(e.target.value)}
                          placeholder="Episode video URL"
                          className="w-full rounded-lg border border-white/15 bg-[#050806] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#00FF66]"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEpTargetId(null)}
                            className="rounded-lg border border-white/15 px-2.5 py-1 text-[10px] font-semibold text-neutral-300"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={savingEp}
                            onClick={() => void handleAddEpisode(item)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#00FF66] px-2.5 py-1 text-[10px] font-bold text-[#050806]"
                          >
                            <Plus size={11} weight="bold" />
                            {savingEp ? 'Adding...' : 'Add Episode'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-white/10 pt-2">
                        {isDeleting ? (
                          <div className="flex w-full items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-lg border border-white/15 px-2 py-1 text-[10px] font-semibold text-neutral-300"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => void handleDelete(item.id)}
                              className="rounded-lg bg-red-600 px-2 py-1 text-[10px] font-bold text-white"
                            >
                              {deletingId === item.id ? 'Deleting...' : 'Confirm Delete'}
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(item.id);
                                  setEditTitle(item.title);
                                  setEditCategory(item.category);
                                  setEditBadge(item.qualityBadge || 'HD');
                                  setEditMediaUrl(item.mediaUrl || '');
                                  setEditDescription(item.description || '');
                                  setEpTargetId(null);
                                  setConfirmDeleteId(null);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-[10px] font-semibold text-neutral-200 hover:border-[#00FF66]/45 hover:text-[#00FF66]"
                              >
                                <PencilSimple size={11} weight="duotone" />
                                Edit
                              </button>
                              {item.kind === 'agasobanuye' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEpTargetId(item.id);
                                    setEpLabel(`S1 EP${(item.episodes?.length || 0) + 1}`);
                                    setEditingId(null);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#00FF66]/35 bg-[#00FF66]/10 px-2 py-1 text-[10px] font-semibold text-[#00FF66]"
                                >
                                  <Plus size={11} weight="bold" />
                                  Ep
                                </button>
                              ) : null}
                            </div>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2 py-1 text-[10px] font-semibold text-red-300"
                            >
                              <Trash size={11} weight="duotone" />
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}

        {/* TAB 3: CONNECTIONS & STATS */}
        {activeTab === 'connections' ? (
          <section className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-3 rounded-3xl border border-white/10 bg-[#0B110D] p-5">
              <h2 className="font-display text-sm font-bold text-white">Connected Services</h2>
              <div className="space-y-2.5 text-xs">
                <div className="rounded-xl border border-white/10 bg-[#050806] p-3">
                  <p className="font-bold text-[#00FF66]">Firebase Firestore</p>
                  <p className="mt-1 text-[11px] text-neutral-300">
                    Project: {status?.connections.firestore.projectId || 'Not set'}
                  </p>
                  <p className="break-all text-[11px] text-neutral-400">
                    Database: {status?.connections.firestore.databaseId || 'Not set'}
                  </p>
                  {!firebaseConnected ? (
                    <button
                      type="button"
                      onClick={() => void handleConnectGoogleFirestore()}
                      className="mt-2 rounded-lg bg-[#00FF66] px-3 py-1.5 text-[11px] font-bold text-[#050806]"
                    >
                      Connect Google to Sync Firestore
                    </button>
                  ) : null}
                </div>

                <div className="rounded-xl border border-white/10 bg-[#050806] p-3">
                  <p className="font-bold text-[#00FF66]">Cloudinary Media Storage</p>
                  <p className="mt-1 text-[11px] text-neutral-300">
                    Cloud Name: {status?.connections.cloudinary.cloudName || 'memtnatf'}
                  </p>
                  <p className="text-[11px] text-neutral-400">
                    Preset: {status?.connections.cloudinary.uploadPreset || 'Popkein'}
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#050806] p-3">
                  <p className="font-bold text-[#00FF66]">Supabase PostgreSQL Mirror</p>
                  <p className="mt-1 text-[11px] text-neutral-300">
                    Status:{' '}
                    {status?.connections.supabase.configured
                      ? 'Connected & auto-mirroring'
                      : 'Optional — set SUPABASE_URL and SUPABASE_ANON_KEY in environment variables'}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3 rounded-3xl border border-white/10 bg-[#0B110D] p-5">
              <h2 className="font-display text-sm font-bold text-white">Media Count by Section</h2>
              <div className="grid grid-cols-2 gap-2.5">
                {QPK_KINDS.map((opt) => (
                  <div
                    key={opt.kind}
                    className="rounded-xl border border-white/10 bg-[#050806] p-3"
                  >
                    <p className="text-[11px] text-neutral-400">{opt.label}</p>
                    <p className="font-mono-tabular mt-1 text-lg font-extrabold text-[#00FF66]">
                      {status?.counts[opt.kind] || 0}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}
