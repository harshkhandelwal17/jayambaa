/**
 * Recursively strips MongoDB operator keys ($-prefixed or dotted) from plain objects
 * to protect against NoSQL injection while preserving normal payloads.
 */
export function sanitizeObject<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeObject(item)) as unknown as T;
  }
  if (input && typeof input === 'object' && !(input instanceof Date)) {
    const clean: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
      if (key.startsWith('$') || key.includes('.')) {
        continue;
      }
      clean[key] = sanitizeObject(value);
    }
    return clean as T;
  }
  return input;
}

export function normalizeIndianState(state?: string | null): string {
  if (!state) return '';
  return state.trim().toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ');
}

export function isMadhyaPradeshState(state?: string | null): boolean {
  const norm = normalizeIndianState(state);
  return norm === 'madhya pradesh' || norm === 'mp' || norm === 'm p';
}

export function formatPaiseToINR(paise: number): string {
  return `₹${(paise / 100).toFixed(2)}`;
}
