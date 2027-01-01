export type ShareResult = 'shared' | 'cancelled' | 'unavailable';

interface Sharer {
  canShare?: (data: { files: File[] }) => boolean;
  share?: (data: { files: File[]; title: string }) => Promise<void>;
}

/** Chrome shares only certain file types, and .json is not always one of them. The same text as .txt is. */
export const shareCandidates = (text: string, name: string) => [
  new File([text], name, { type: 'application/json' }),
  new File([text], name.replace(/\.json$/, '.txt'), { type: 'text/plain' }),
];

/** Opens the phone's share sheet with the backup as a file. Says so when that is not possible, so the caller can download instead. */
export async function shareBackup(text: string, name: string, nav: Sharer): Promise<ShareResult> {
  if (!nav.share || !nav.canShare) return 'unavailable';
  const file = shareCandidates(text, name).find((f) => nav.canShare!({ files: [f] }));
  if (!file) return 'unavailable';
  try {
    await nav.share({ files: [file], title: 'KINETIX backup' });
    return 'shared';
  } catch (e) {
    return e instanceof DOMException && e.name === 'AbortError' ? 'cancelled' : 'unavailable';
  }
}
