// Log lines from two sources that overlap: the history call and the live
// stream, which replays recent lines each time it (re)connects. No
// imports: `node --test` loads this file directly.

/** The history call's text as lines, without the empty one after the last. */
export function splitLogs(text: string): string[] {
  if (!text) return [];
  const lines = text.split(/\r?\n/);
  if (lines.at(-1) === "") lines.pop();
  return lines;
}

/**
 * `incoming` after `buffer`, minus the lines both have. Looks in `incoming`
 * for the buffer's last line (and the two before it, where both have them)
 * and keeps what comes after; with no match, all of it. Only for the
 * first batch of a connection and for the history: a later batch is all
 * new, and a repeated line in it is a real one.
 */
export function mergeLogs<T>(
  buffer: readonly T[],
  incoming: readonly T[],
  text: (line: T) => string,
): T[] {
  const n = buffer.length;
  const last = n ? text(buffer[n - 1] as T) : undefined;
  for (let j = incoming.length - 1; j >= 0 && last !== undefined; j--) {
    if (text(incoming[j] as T) !== last) continue;
    let same = true;
    for (let k = 1; k < 3 && j - k >= 0 && n - 1 - k >= 0; k++)
      if (text(incoming[j - k] as T) !== text(buffer[n - 1 - k] as T)) {
        same = false;
        break;
      }
    if (same) return [...buffer, ...incoming.slice(j + 1)];
  }
  return [...buffer, ...incoming];
}

/**
 * A history read and what is on screen, whichever is ahead: the screen when
 * the stream is live, the history when it isn't (Reload with the stream
 * off). The order that finds the overlap wins; with none, history first.
 */
export function mergeHistory<T>(
  history: readonly T[],
  screen: readonly T[],
  text: (line: T) => string,
): T[] {
  const behind = mergeLogs(history, screen, text);
  if (behind.length < history.length + screen.length) return behind;
  const ahead = mergeLogs(screen, history, text);
  return ahead.length < behind.length ? ahead : behind;
}

/** The newest `max` lines. */
export const capLines = <T>(lines: T[], max: number): T[] =>
  lines.length > max ? lines.slice(-max) : lines;

/**
 * The lines in runs whose ids share their high bits, for the console to key
 * each run. Preact looks a keyed row up from the start of its list once two
 * or more rows have left the head, which a log at its cap does on every
 * batch: with 5000 rows, 30 ms each time. In runs of 256 that search stays
 * inside one run. A reloaded history has newer ids before older ones, so a
 * block can come twice: its second run gets a key of its own.
 */
export function lineRuns<T extends { id: string | number }>(
  lines: readonly T[],
): { key: string; lines: T[] }[] {
  const out: { key: string; lines: T[] }[] = [];
  const keys = new Set<string>();
  let block: number | undefined;
  for (const line of lines) {
    const at = typeof line.id === "number" ? line.id >> 8 : 0;
    if (at !== block) {
      block = at;
      let key = String(at);
      while (keys.has(key)) key += "+";
      keys.add(key);
      out.push({ key, lines: [] });
    }
    out.at(-1)?.lines.push(line);
  }
  return out;
}
