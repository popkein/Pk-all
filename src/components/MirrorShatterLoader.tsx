import { useEffect, useRef, useState } from 'react';
import { PkBrandLogo } from './PkAiLogo.tsx';

export type MirrorLoaderPhase = 'loading' | 'crack' | 'shatter';

interface MirrorShatterLoaderProps {
  active: boolean;
  label: string;
  onSwitchContent: () => void;
  onComplete: () => void;
}

interface ShardDef {
  points: string;
  dx: number;
  dy: number;
  rot: number;
  scale: number;
  gradient: string;
  delay: number;
}

// 12 jagged glass shards forming a circular mirror (viewBox 0 0 220 220, center 110,110)
const MIRROR_SHARDS: ShardDef[] = [
  {
    points: '110,110 110,6 154,16 130,68',
    dx: 28,
    dy: -165,
    rot: 32,
    scale: 0.48,
    gradient: 'url(#pkMirrorGradA)',
    delay: 0,
  },
  {
    points: '110,110 130,68 154,16 190,46 156,82',
    dx: 120,
    dy: -135,
    rot: 48,
    scale: 0.42,
    gradient: 'url(#pkMirrorGradB)',
    delay: 15,
  },
  {
    points: '110,110 156,82 190,46 212,92 162,108',
    dx: 172,
    dy: -48,
    rot: 38,
    scale: 0.5,
    gradient: 'url(#pkMirrorGradC)',
    delay: 10,
  },
  {
    points: '110,110 162,108 212,92 208,144 152,130',
    dx: 178,
    dy: 44,
    rot: 52,
    scale: 0.44,
    gradient: 'url(#pkMirrorGradA)',
    delay: 20,
  },
  {
    points: '110,110 152,130 208,144 176,188 134,154',
    dx: 125,
    dy: 132,
    rot: 60,
    scale: 0.4,
    gradient: 'url(#pkMirrorGradB)',
    delay: 8,
  },
  {
    points: '110,110 134,154 176,188 128,212 114,164',
    dx: 36,
    dy: 168,
    rot: -44,
    scale: 0.48,
    gradient: 'url(#pkMirrorGradC)',
    delay: 14,
  },
  {
    points: '110,110 114,164 128,212 78,208 92,158',
    dx: -38,
    dy: 166,
    rot: -54,
    scale: 0.46,
    gradient: 'url(#pkMirrorGradA)',
    delay: 18,
  },
  {
    points: '110,110 92,158 78,208 32,178 68,142',
    dx: -128,
    dy: 128,
    rot: -48,
    scale: 0.44,
    gradient: 'url(#pkMirrorGradB)',
    delay: 6,
  },
  {
    points: '110,110 68,142 32,178 10,130 58,122',
    dx: -175,
    dy: 48,
    rot: -62,
    scale: 0.42,
    gradient: 'url(#pkMirrorGradC)',
    delay: 12,
  },
  {
    points: '110,110 58,122 10,130 14,76 62,92',
    dx: -172,
    dy: -46,
    rot: -36,
    scale: 0.5,
    gradient: 'url(#pkMirrorGradA)',
    delay: 22,
  },
  {
    points: '110,110 62,92 14,76 48,32 82,70',
    dx: -122,
    dy: -132,
    rot: -50,
    scale: 0.45,
    gradient: 'url(#pkMirrorGradB)',
    delay: 4,
  },
  {
    points: '110,110 82,70 48,32 110,6',
    dx: -32,
    dy: -162,
    rot: -28,
    scale: 0.48,
    gradient: 'url(#pkMirrorGradC)',
    delay: 16,
  },
];

// Fracture web lines radiating from impact center (110,110)
const CRACK_LINES = [
  'M110 110 L130 68 L154 16',
  'M110 110 L156 82 L190 46',
  'M110 110 L162 108 L212 92',
  'M110 110 L152 130 L208 144',
  'M110 110 L134 154 L176 188',
  'M110 110 L114 164 L128 212',
  'M110 110 L92 158 L78 208',
  'M110 110 L68 142 L32 178',
  'M110 110 L58 122 L10 130',
  'M110 110 L62 92 L14 76',
  'M110 110 L82 70 L48 32',
  'M110 110 L110 6',
  // Secondary cross-fractures
  'M130 68 L156 82 L162 108',
  'M152 130 L134 154 L114 164',
  'M92 158 L68 142 L58 122',
  'M62 92 L82 70 L130 68',
];

export function MirrorShatterLoader({
  active,
  label,
  onSwitchContent,
  onComplete,
}: MirrorShatterLoaderProps) {
  const [phase, setPhase] = useState<MirrorLoaderPhase>('loading');
  const [progress, setProgress] = useState(0);
  const shardRefs = useRef<Array<SVGPolygonElement | null>>([]);
  const onSwitchRef = useRef(onSwitchContent);
  const onCompleteRef = useRef(onComplete);

  onSwitchRef.current = onSwitchContent;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!active) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      onSwitchRef.current();
      const quickTimer = window.setTimeout(() => {
        onCompleteRef.current();
      }, 120);
      return () => window.clearTimeout(quickTimer);
    }

    setPhase('loading');
    setProgress(8);

    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const pct = Math.min(100, Math.round((elapsed / 600) * 100));
      setProgress(pct);
      if (elapsed < 600) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);

    const crackTimer = window.setTimeout(() => {
      setPhase('crack');
    }, 410);

    const shatterTimer = window.setTimeout(() => {
      setProgress(100);
      setPhase('shatter');
      onSwitchRef.current();
    }, 610);

    const doneTimer = window.setTimeout(() => {
      onCompleteRef.current();
    }, 1150);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(crackTimer);
      window.clearTimeout(shatterTimer);
      window.clearTimeout(doneTimer);
    };
  }, [active]);

  // GPU Web Animations API burst for each individual glass shard on shatter
  useEffect(() => {
    if (!active || phase !== 'shatter') return;

    const animations: Animation[] = [];
    shardRefs.current.forEach((el, idx) => {
      if (!el) return;
      const shard = MIRROR_SHARDS[idx];
      if (!shard || typeof el.animate !== 'function') return;
      el.style.transformOrigin = '110px 110px';
      const anim = el.animate(
        [
          {
            transform: 'translate3d(0px, 0px, 0px) rotate(0deg) scale(1)',
            opacity: 1,
            filter: 'brightness(1.35)',
          },
          {
            transform: `translate3d(${shard.dx * 0.25}px, ${shard.dy * 0.25}px, 0px) rotate(${shard.rot * 0.25}deg) scale(1.02)`,
            opacity: 1,
            filter: 'brightness(1.75)',
            offset: 0.22,
          },
          {
            transform: `translate3d(${shard.dx}px, ${shard.dy}px, 0px) rotate(${shard.rot}deg) scale(${shard.scale})`,
            opacity: 0,
            filter: 'brightness(0.85)',
          },
        ],
        {
          duration: 510,
          delay: shard.delay,
          easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
          fill: 'forwards',
        }
      );
      animations.push(anim);
    });

    return () => {
      animations.forEach((a) => a.cancel());
    };
  }, [active, phase]);

  if (!active) return null;

  const isShattering = phase === 'shatter';
  const isCracking = phase === 'crack';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Loading ${label}`}
      className={`fixed inset-0 z-[100] flex items-center justify-center transition-opacity duration-500 ${
        isShattering
          ? 'pointer-events-none bg-[#050806]/0 opacity-100'
          : 'bg-[#050806]/88 backdrop-blur-xl'
      }`}
    >
      {/* Subtle radial glow behind the mirror disc */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(255,122,0,0.24)_0%,rgba(0,255,102,0.12)_42%,transparent_72%)] transition-all duration-500 ${
          isShattering ? 'scale-150 opacity-0' : 'scale-100 opacity-100'
        }`}
      />

      <div className="relative flex flex-col items-center gap-5 px-6 text-center">
        {/* Main Mirror + PK Logo + Orange Orbit Ring Assembly */}
        <div
          className={`relative flex h-56 w-56 items-center justify-center ${
            isCracking ? 'animate-mirror-shake' : ''
          }`}
        >
          {/* Shockwave Ring at Shatter Moment */}
          {isShattering ? (
            <div
              aria-hidden="true"
              className="animate-shockwave-burst pointer-events-none absolute h-36 w-36 rounded-full border-[#FF7A00] shadow-[0_0_40px_rgba(255,122,0,0.8)]"
            />
          ) : null}

          {/* Outer Bright Orange Circling Loader */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-1 rounded-full border-[4px] border-[#FF7A00]/18 border-t-[#FF7A00] border-r-[#FF9E3D] shadow-[0_0_24px_rgba(255,122,0,0.55)] transition-all duration-400 ${
              isShattering ? 'scale-150 opacity-0' : 'animate-orange-orbit'
            }`}
          />

          {/* Secondary Counter-Rotating Fine Orange Orbit Arc */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-4 rounded-full border-2 border-dashed border-[#FF7A00]/45 border-b-[#FFB347] transition-all duration-400 ${
              isShattering ? 'scale-125 opacity-0' : 'animate-orange-orbit-reverse'
            }`}
          />

          {/* Center PK Brand Logo Underneath the Mirror */}
          <div
            className={`relative z-10 flex items-center justify-center ${
              isShattering ? 'animate-logo-shatter-exit' : ''
            }`}
          >
            <PkBrandLogo
              className="animate-ring-beat h-20 w-20 rounded-2xl border-2 border-[#00FF66] shadow-[0_0_32px_rgba(0,255,102,0.5)]"
              svgClassName="h-16 w-16"
            />
          </div>

          {/* Intact Glossy Mirror Cover (visible during loading & cracking) */}
          {!isShattering ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute z-20 h-36 w-36 overflow-hidden rounded-full border border-white/55 bg-gradient-to-br from-white/30 via-slate-100/10 to-[#00FF66]/14 shadow-[inset_0_0_24px_rgba(255,255,255,0.45),0_0_18px_rgba(255,255,255,0.18)] backdrop-blur-[1.5px]"
            >
              {/* Static diagonal glass highlight */}
              <div className="absolute -inset-6 bg-[linear-gradient(125deg,transparent_25%,rgba(255,255,255,0.45)_42%,rgba(255,255,255,0.08)_52%,transparent_68%)]" />
              {/* Moving mirror sheen sweep */}
              <div className="animate-mirror-sheen absolute inset-y-0 w-16 bg-gradient-to-r from-transparent via-white/75 to-transparent" />
              {/* Subtle top-left curved reflection glint */}
              <div className="absolute left-3 top-3 h-10 w-10 rounded-full bg-white/25 blur-md" />
            </div>
          ) : null}

          {/* Mirror Fracture Lines + Shattering Polygonal Shards SVG */}
          <svg
            viewBox="0 0 220 220"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-30 h-full w-full overflow-visible"
          >
            <defs>
              <linearGradient id="pkMirrorGradA" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
                <stop offset="45%" stopColor="#D6E6DF" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#00FF66" stopOpacity="0.28" />
              </linearGradient>
              <linearGradient id="pkMirrorGradB" x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#FFF7ED" stopOpacity="0.85" />
                <stop offset="50%" stopColor="#CBD5E1" stopOpacity="0.42" />
                <stop offset="100%" stopColor="#FF7A00" stopOpacity="0.32" />
              </linearGradient>
              <linearGradient id="pkMirrorGradC" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#E2E8F0" stopOpacity="0.72" />
                <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.52" />
                <stop offset="100%" stopColor="#00E676" stopOpacity="0.24" />
              </linearGradient>
            </defs>

            {/* Cracking lines flash right before the shatter */}
            {isCracking ? (
              <g className="opacity-100">
                {CRACK_LINES.map((d, i) => (
                  <path
                    key={i}
                    d={d}
                    fill="none"
                    stroke={i % 3 === 0 ? '#FF9E3D' : '#FFFFFF'}
                    strokeWidth={i < 12 ? 2.1 : 1.3}
                    strokeLinecap="round"
                    className="animate-mirror-crack drop-shadow-[0_0_6px_rgba(255,255,255,0.95)]"
                  />
                ))}
                {/* Central impact starburst */}
                <circle
                  cx="110"
                  cy="110"
                  r="14"
                  fill="rgba(255,255,255,0.9)"
                  className="animate-crack-flash"
                />
              </g>
            ) : null}

            {/* 12 Glass Shards exploding outward during shatter phase */}
            {isShattering ? (
              <g>
                {MIRROR_SHARDS.map((shard, idx) => (
                  <polygon
                    key={idx}
                    ref={(el) => {
                      shardRefs.current[idx] = el;
                    }}
                    points={shard.points}
                    fill={shard.gradient}
                    stroke="#FFFFFF"
                    strokeWidth="1.2"
                    strokeOpacity="0.92"
                    className="drop-shadow-[0_0_8px_rgba(255,255,255,0.65)]"
                  />
                ))}
              </g>
            ) : null}
          </svg>
        </div>

        {/* Status Text & Orange Progress Readout */}
        <div
          className={`space-y-1.5 transition-all duration-300 ${
            isShattering ? 'translate-y-4 opacity-0' : 'opacity-100'
          }`}
        >
          <p className="font-display text-sm font-extrabold tracking-wide text-white sm:text-base">
            {label}
          </p>
          <div className="flex items-center justify-center gap-2">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#FF7A00]" />
            <span className="font-mono-tabular text-xs font-bold text-[#FF7A00]">
              {String(progress).padStart(2, '0')}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Matching boot/session loader using the mirror-framed PK logo + orange orbiting ring
 */
export function MirrorBootLoader() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-[#050806] text-[#F2F7F4]">
      <div className="relative flex h-36 w-36 items-center justify-center">
        <div className="animate-orange-orbit absolute inset-0 rounded-full border-[4px] border-[#FF7A00]/20 border-t-[#FF7A00] border-r-[#FF9E3D] shadow-[0_0_24px_rgba(255,122,0,0.45)]" />
        <div className="animate-orange-orbit-reverse absolute inset-3 rounded-full border-2 border-dashed border-[#FF7A00]/40 border-b-[#FFB347]" />
        <PkBrandLogo
          className="animate-ring-beat h-16 w-16 rounded-2xl border-2 border-[#00FF66] shadow-[0_0_24px_rgba(0,255,102,0.4)]"
          svgClassName="h-12 w-12"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute h-24 w-24 overflow-hidden rounded-full border border-white/40 bg-gradient-to-br from-white/25 via-transparent to-[#00FF66]/10"
        >
          <div className="animate-mirror-sheen absolute inset-y-0 w-10 bg-gradient-to-r from-transparent via-white/65 to-transparent" />
        </div>
      </div>
      <div className="space-y-1 text-center">
        <p className="font-display text-sm font-bold text-white">Opening PK All...</p>
        <p className="font-mono-tabular text-[11px] font-semibold text-[#FF7A00]">
          Securing your session
        </p>
      </div>
    </div>
  );
}
