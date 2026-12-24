// Also works on a non-secure LAN preview where randomUUID is unavailable.
export function eventId() {
  return crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
}
