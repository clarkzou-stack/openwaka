/**
 * Remember the intent to join after signing in on an invitation or join page. External providers navigate away and
 * back, so the page needs to recognize a sign-in it initiated.
 * Users who open the link already signed in still click Join. Store the intent only in this tab's sessionStorage
 * and consume it once, so shared links cannot carry it.
 */
const KEY = "waka_auto_join";

export function rememberAutoJoin(path: string): void {
  try {
    window.sessionStorage.setItem(KEY, path);
  } catch {
    // If storage is unavailable in private mode, the user can click Join on return.
  }
}

/** Read and clear the saved intent. Return true if it matches this page. */
export function takeAutoJoin(path: string): boolean {
  try {
    const value = window.sessionStorage.getItem(KEY);
    if (value !== null) window.sessionStorage.removeItem(KEY);
    return value === path;
  } catch {
    return false;
  }
}
