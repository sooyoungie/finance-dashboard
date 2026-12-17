/**
 * Turns an HttpErrorResponse into a sentence a person can read.
 *
 * When the server answers, `error.message` is already written for humans.
 * When the network is the problem the browser supplies its own text ("Failed
 * to fetch", "Http failure response for ..."), which tells the user nothing
 * they can act on. Those cases get the fallback the caller wrote for them.
 */
export function friendlyError(err: unknown, fallback: string): string {
  const body = (err as { error?: { message?: unknown } } | null)?.error;
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  // A dead connection rejects before any server answer exists, and the
  // browser's own wording lands both on the body and on the error. Neither
  // is a sentence a person can act on, so both give way to the fallback.
  if (message && !isNetworkNoise(message)) {
    return message;
  }
  // status 0 is a dead connection, not a rejection from the server.
  if ((err as { status?: number } | null)?.status === 0) {
    return fallback;
  }
  const raw = (err as { message?: unknown } | null)?.message;
  return typeof raw === 'string' && raw.trim() && !isNetworkNoise(raw) ? raw : fallback;
}

/** Browser and transport text that describes the wire, not the problem. */
function isNetworkNoise(text: string): boolean {
  return /^Http failure\b/i.test(text) ||
    text === 'Failed to fetch' ||
    text === 'Load failed' ||
    text === 'NetworkError when attempting to fetch resource.' ||
    /^TypeError: (Failed to fetch|Load failed|NetworkError)/.test(text);
}
