export interface SafeJsonResult<T = any> {
  ok: boolean;
  status: number;
  data: T | null;
  isNonJson?: boolean;
  error?: string;
}

/**
 * Safely fetches a JSON endpoint, verifying `content-type` includes `application/json`
 * (or `+json`) before calling `response.json()` so HTML fallback/error pages or offline
 * states never throw `Unexpected token '<'` SyntaxErrors or spam logs.
 */
export async function safeFetchJson<T = any>(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<SafeJsonResult<T>> {
  try {
    const response = await fetch(input, init);
    const contentType = response.headers.get('content-type')?.toLowerCase() || '';
    const isJson = contentType.includes('application/json') || contentType.includes('+json');

    if (!isJson) {
      await response.text().catch(() => '');
      return {
        ok: false,
        status: response.status,
        data: null,
        isNonJson: true,
        error: `Endpoint unavailable or returned non-JSON response (HTTP ${response.status})`,
      };
    }

    const parsed = (await response.json()) as T;
    if (!response.ok) {
      const errMsg =
        (parsed as any)?.error ||
        (parsed as any)?.message ||
        `Request failed with status ${response.status}`;
      return {
        ok: false,
        status: response.status,
        data: parsed,
        error: errMsg,
      };
    }

    return {
      ok: true,
      status: response.status,
      data: parsed,
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err?.message || 'Service offline or unreachable',
    };
  }
}
