/** Genera un identificador único para cada jugada (idempotencia en el servidor). */
export function newClientMoveId(prefix = 'm'): string {
  try {
    const uuid = crypto.randomUUID().replace(/-/g, '');
    return `${prefix}_${uuid}`;
  } catch {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${prefix}_${hex}`;
  }
}
