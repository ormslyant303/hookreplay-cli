import { signatureHeader } from './hmac.ts';
import type { ReplayEvent } from './events.ts';

export interface ReplayOptions {
  secret: string;
  dryRun?: boolean;
  delayMs?: number;
  headerName?: string;
  fetchImpl?: typeof fetch;
}

export interface ReplayResult {
  id: string;
  ok: boolean;
  status: number | null;
  error?: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function replayEvent(event: ReplayEvent, options: ReplayOptions): Promise<ReplayResult> {
  const body = JSON.stringify(event.body);
  const headerName = options.headerName ?? 'x-hook-signature';
  const signature = signatureHeader(options.secret, body);
  if (options.dryRun) {
    return { id: event.id, ok: true, status: null };
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(event.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [headerName]: signature,
        ...event.headers,
      },
      body,
    });
    return { id: event.id, ok: response.ok, status: response.status };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'request failed';
    return { id: event.id, ok: false, status: null, error: message };
  }
}

export async function replayAll(events: ReplayEvent[], options: ReplayOptions): Promise<ReplayResult[]> {
  const results: ReplayResult[] = [];
  const delayMs = options.delayMs ?? 0;
  for (const [index, event] of events.entries()) {
    if (index > 0 && delayMs > 0) {
      await sleep(delayMs);
    }
    results.push(await replayEvent(event, options));
  }
  return results;
}
