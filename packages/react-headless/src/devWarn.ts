declare const process: { env?: Record<string, string | undefined> } | undefined;
declare const __DEV__: boolean | undefined;

/** React Native sets __DEV__; web bundlers replace process.env.NODE_ENV. Quiet when neither says. */
function inDevelopment(): boolean {
  if (typeof __DEV__ !== 'undefined') return !!__DEV__;
  try {
    // Written out in full so bundlers can replace it.
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    return process!.env!.NODE_ENV !== 'production';
  } catch {
    return false;
  }
}

const said = new Set<string>();

/** Tell the developer something once (per key), in development only. */
export function devWarn(key: string, message: string): void {
  if (said.has(key) || !inDevelopment()) return;
  said.add(key);
  console.warn(`[SageGames] ${message}`);
}
