/**
 * Disposable cache in Local Storage (news, weather). Unlike user data it is never trusted: every read
 * goes through a validator, and every failure (blocked storage, quota, bad JSON) just means "no cache".
 */
export function readCache<T>(key: string, validate: (raw: unknown) => T | null): T | null {
  try {
    const text = window.localStorage.getItem(key);
    return text === null ? null : validate(JSON.parse(text));
  } catch {
    return null;
  }
}

export function writeCache(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* a full or blocked store only costs us offline reading */
  }
}
