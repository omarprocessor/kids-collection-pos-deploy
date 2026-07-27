import { api } from '../api';

let sessionLoad = null;

/** Load current session once; shared across Strict Mode remounts and concurrent callers. */
export function loadSession() {
  if (!sessionLoad) {
    sessionLoad = api.me().catch(() => ({ staff: null }));
  }
  return sessionLoad;
}

export function clearSessionCache() {
  sessionLoad = null;
}
