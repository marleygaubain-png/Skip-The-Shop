import { useCallback, useEffect, useRef, useState } from 'react';
import { FastForward, Volume2, VolumeX } from 'lucide-react';
import { INTRO_VIDEO_URL } from '../utils/constants';
import {
  getBrowserNavigationType,
  markIntroVideoPlayed,
  shouldPlayIntroVideo,
} from '../utils/introVideoLogic';

const FADE_DURATION_MS = 500;
const SAFETY_TIMEOUT_MS = 14000;

interface IntroVideoOverlayProps {
  isOwnerRoute?: boolean;
}

export function IntroVideoOverlay({ isOwnerRoute = false }: IntroVideoOverlayProps) {
  const [active, setActive] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return shouldPlayIntroVideo({
      isOwnerRoute,
      search: window.location.search,
      navigationType: getBrowserNavigationType(),
      getSessionItem: (key) => window.sessionStorage.getItem(key),
    });
  });

  const [fadingOut, setFadingOut] = useState(false);
  const [isMuted, setIsMuted] = useState(true);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const dismissTimerRef = useRef<number | null>(null);
  const hasBegunDismissRef = useRef(false);

  const dismissIntro = useCallback(() => {
    if (hasBegunDismissRef.current) return;
    hasBegunDismissRef.current = true;
    setFadingOut(true);

    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
    }
    dismissTimerRef.current = window.setTimeout(() => {
      setActive(false);
    }, FADE_DURATION_MS);
  }, []);

  // Mark intro as played immediately for this browser tab so refreshing the same tab
  // (even mid-video) will not replay it, while opening a brand-new tab will.
  useEffect(() => {
    if (!active) return;

    markIntroVideoPlayed((key, value) => window.sessionStorage.setItem(key, value));

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const videoEl = videoRef.current;
    if (videoEl) {
      videoEl.muted = true;
      const playPromise = videoEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // If autoplay is blocked by an unusual browser policy, reveal the site cleanly.
          dismissIntro();
        });
      }
    }

    const safetyTimeout = window.setTimeout(() => {
      dismissIntro();
    }, SAFETY_TIMEOUT_MS);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        dismissIntro();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(safetyTimeout);
      window.removeEventListener('keydown', handleKeyDown);
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
    };
  }, [active, dismissIntro]);

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.muted = nextMuted;
      if (!nextMuted && videoRef.current.paused) {
        videoRef.current.play().catch(() => {});
      }
    }
  };

  const handleTimeUpdate = () => {
    const el = videoRef.current;
    const bar = progressBarRef.current;
    if (!el || !bar || !el.duration || Number.isNaN(el.duration)) return;
    const ratio = Math.min(1, Math.max(0, el.currentTime / el.duration));
    bar.style.transform = `scaleX(${ratio})`;
  };

  if (!active) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Skip The Shop L.L.C. Welcome Intro"
      data-testid="intro-video-overlay"
      className={`fixed inset-0 z-[100] bg-[#070a0f] flex items-center justify-center overflow-hidden transition-opacity duration-500 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle Candy-Apple Red clearcoat top accent stripe */}
      <div className="enamel-red-stripe fixed top-0 inset-x-0 z-20" />

      {/* Centered Full-Frame Brand Intro Video */}
      <video
        ref={videoRef}
        src={INTRO_VIDEO_URL}
        autoPlay
        muted={isMuted}
        playsInline
        preload="auto"
        onTimeUpdate={handleTimeUpdate}
        onEnded={dismissIntro}
        onError={dismissIntro}
        className="w-full h-full object-contain select-none"
      />

      {/* Corner Chrome & Enamel Controls (Audio Toggle + Skip Intro) */}
      <div className="fixed bottom-6 right-4 sm:bottom-8 sm:right-8 z-20 flex items-center gap-2.5">
        <button
          type="button"
          onClick={handleToggleMute}
          aria-label={isMuted ? 'Unmute intro video' : 'Mute intro video'}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-navy/80 hover:bg-navy border border-chrome/45 text-white text-xs font-bold tracking-wide backdrop-blur-md shadow-lg transition-all cursor-pointer"
        >
          {isMuted ? (
            <>
              <VolumeX className="w-4 h-4 text-chrome-light" aria-hidden="true" />
              <span className="font-condensed uppercase tracking-[0.14em]">Sound Off</span>
            </>
          ) : (
            <>
              <Volume2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              <span className="font-condensed uppercase tracking-[0.14em]">Sound On</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={dismissIntro}
          data-testid="skip-intro-btn"
          className="btn-enamel-red inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold tracking-wide cursor-pointer"
        >
          <span className="font-condensed uppercase tracking-[0.16em]">Skip Intro</span>
          <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Subtle Automotive Red & Chrome Playback Progress Bar */}
      <div
        aria-hidden="true"
        className="fixed bottom-0 inset-x-0 h-[3px] bg-white/10 z-20 overflow-hidden"
      >
        <div
          ref={progressBarRef}
          className="h-full w-full origin-left scale-x-0 bg-gradient-to-r from-crimson via-crimson-light to-chrome-light transition-transform duration-150 ease-linear"
        />
      </div>
    </div>
  );
}
