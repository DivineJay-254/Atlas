import { isRetryableStatus, retryDelayMs } from '../services/conversation';

export interface SafeJsonResult<T = any> {
  ok: boolean;
  status: number;
  data: T | null;
  isNonJson?: boolean;
  error?: string;
  attempts?: number;
  recovered?: boolean;
}

export interface SafeFetchOptions {
  timeoutMs?: number;
  retries?: number;
  onRetry?: (attempt: number, status: number) => void;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Fetch JSON with a timeout and small retry for transient failures.
 * Retries only network errors and retryable HTTP statuses. Approval
 * gates and validation errors are never retried, so Atlas cannot
 * repeat an action that needs a person.
 */
export async function safeFetchJson<T = any>(
  input: RequestInfo | URL,
  init?: RequestInit,
  options: SafeFetchOptions = {},
): Promise<SafeJsonResult<T>> {
  const retries = Math.max(0, Math.min(3, options.retries ?? 0));
  let last: SafeJsonResult<T> | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = options.timeoutMs
      ? setTimeout(() => controller.abort(), options.timeoutMs)
      : null;
    try {
      const response = await fetch(input, { ...init, signal: init?.signal || controller.signal });
      const contentType = response.headers.get('content-type')?.toLowerCase() || '';
      const isJson = contentType.includes('application/json') || contentType.includes('+json');
      if (!isJson) {
        await response.text().catch(() => '');
        last = {
          ok: false, status: response.status, data: null, isNonJson: true,
          error: `Atlas could not read that response (HTTP ${response.status}).`,
          attempts: attempt + 1, recovered: attempt > 0,
        };
      } else {
        const parsed = (await response.json()) as T;
        last = response.ok
          ? { ok: true, status: response.status, data: parsed, attempts: attempt + 1, recovered: attempt > 0 }
          : {
              ok: false, status: response.status, data: parsed,
              error: (parsed as any)?.error || (parsed as any)?.message || `Request failed with status ${response.status}`,
              attempts: attempt + 1, recovered: attempt > 0,
            };
      }
    } catch (err: any) {
      last = {
        ok: false, status: 0, data: null,
        error: err?.name === 'AbortError'
          ? 'That took too long, so Atlas stopped waiting and can try again.'
          : err?.message || 'Atlas is offline or unreachable.',
        attempts: attempt + 1, recovered: attempt > 0,
      };
    } finally {
      if (timer) clearTimeout(timer);
    }

    if (last.ok || attempt >= retries || !isRetryableStatus(last.status)) return last;
    options.onRetry?.(attempt + 1, last.status);
    await sleep(retryDelayMs(attempt));
  }
  return last as SafeJsonResult<T>;
}
