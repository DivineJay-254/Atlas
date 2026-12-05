export interface SafeJsonResult<T = any> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
}

/**
 * Safely fetches a JSON endpoint, verifying `res.ok` and `content-type: application/json`
 * before parsing so HTML fallback/error pages never trigger `Unexpected token '<'` SyntaxErrors.
 */
export async function safeFetchJson<T = any>(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<SafeJsonResult<T>> {
  try {
    const res = await fetch(input, init);
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const isJson = contentType.includes('application/json') || contentType.includes('+json');

    if (!isJson) {
      const preview = (await res.text().catch(() => '')).slice(0, 120);
      return {
        ok: false,
        status: res.status,
        data: null,
        error: `Expected JSON response from endpoint (HTTP ${res.status}, content-type: ${contentType || 'unknown'})${
          preview ? `: ${preview.replace(/\s+/g, ' ').trim()}` : ''
        }`,
      };
    }

    const parsed = (await res.json()) as T;
    if (!res.ok) {
      const errMsg =
        (parsed as any)?.error ||
        (parsed as any)?.message ||
        `Request failed with status ${res.status}`;
      return {
        ok: false,
        status: res.status,
        data: parsed,
        error: errMsg,
      };
    }

    return {
      ok: true,
      status: res.status,
      data: parsed,
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err?.message || 'Network request failed',
    };
  }
}
