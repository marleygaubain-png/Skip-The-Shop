export const INTRO_VIDEO_SESSION_KEY = 'sts_intro_video_played_v1';

export interface IntroPlaybackCheckOptions {
  /** Whether the current route is the Owner Portal (/owner). */
  isOwnerRoute: boolean;
  /** URL search string (e.g., window.location.search). */
  search?: string;
  /** Navigation Timing type (e.g., 'navigate' | 'reload' | 'back_forward'). */
  navigationType?: string | null;
  /** Reader for tab-scoped sessionStorage. */
  getSessionItem: (key: string) => string | null;
}

/**
 * Determines whether the fullscreen brand intro video should play.
 *
 * Rules:
 * - Plays automatically whenever the website is opened in a NEW browser tab
 *   (fresh sessionStorage).
 * - Does NOT replay when the user refreshes the SAME tab (sessionStorage
 *   persists across reloads in the same tab, plus navigationType === 'reload'
 *   guard as a backup).
 * - Never blocks the /owner portal route or ?autostart=1 / ?skipIntro=1 links.
 */
export function shouldPlayIntroVideo(options: IntroPlaybackCheckOptions): boolean {
  if (options.isOwnerRoute) {
    return false;
  }

  const search = options.search ?? '';
  if (search) {
    const params = new URLSearchParams(search);
    if (params.get('autostart') === '1' || params.get('skipIntro') === '1') {
      return false;
    }
  }

  if (options.navigationType === 'reload') {
    return false;
  }

  try {
    if (options.getSessionItem(INTRO_VIDEO_SESSION_KEY) === '1') {
      return false;
    }
  } catch {
    // If sessionStorage is blocked by strict browser privacy settings,
    // fall through (reload check above still prevents refresh replays).
  }

  return true;
}

export function markIntroVideoPlayed(setSessionItem: (key: string, value: string) => void): void {
  try {
    setSessionItem(INTRO_VIDEO_SESSION_KEY, '1');
  } catch {
    // Ignore storage restriction errors
  }
}

export function getBrowserNavigationType(): string | null {
  if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') {
    return null;
  }
  try {
    const entries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    return entries[0]?.type ?? null;
  } catch {
    return null;
  }
}
