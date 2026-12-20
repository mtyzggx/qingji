/**
 * Collision-resistant unique ID generator safe across Safari / offline PWA / tests.
 */
export function createId(prefix: string = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  const timePart = Date.now().toString(36);
  const randPart = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${timePart}_${randPart}`;
}
