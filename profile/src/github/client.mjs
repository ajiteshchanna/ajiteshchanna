// A small GraphQL client with timeouts, bounded retries and no token leakage.

export const ENDPOINT = 'https://api.github.com/graphql';
const MAX_WAIT_SECONDS = 60;

export class FetchError extends Error {
  constructor(kind, message) {
    super(message);
    this.name = 'FetchError';
    this.kind = kind; // auth | rate-limit | network | server | partial | scope | invalid
  }
}

/** Removes the token from any text before it can reach a log or an error. */
export const redact = (text, token) => (token ? String(text).replaceAll(token, '[redacted]') : String(text));

const sleepFor = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createClient({
  token, fetchImpl = fetch, sleep = sleepFor, attempts = 3, timeoutMs = 15_000,
} = {}) {
  if (!token) throw new FetchError('auth', 'No token was provided');

  async function once(query, variables) {
    let response;
    try {
      response = await fetchImpl(ENDPOINT, {
        method: 'POST',
        headers: {
          authorization: `bearer ${token}`,
          'content-type': 'application/json',
          'user-agent': 'profile-cards',
        },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const reason = error.name === 'TimeoutError' ? 'request timed out' : redact(error.message, token);
      return { retry: true, error: new FetchError('network', `Network failure: ${reason}`) };
    }

    const header = (name) => response.headers.get(name);
    const retryAfter = Number(header('retry-after'));

    if (response.status === 401) {
      return { error: new FetchError('auth', 'GitHub rejected the token (401). It may be expired or mistyped.') };
    }
    if (response.status === 403 || response.status === 429) {
      if (retryAfter > 0 && retryAfter <= MAX_WAIT_SECONDS) {
        return { retry: true, wait: retryAfter, error: new FetchError('rate-limit', 'Rate limited by GitHub') };
      }
      if (response.status === 429 || header('x-ratelimit-remaining') === '0' || retryAfter > 0) {
        return { error: new FetchError('rate-limit', 'GitHub rate limit exhausted; try again later') };
      }
      return { error: new FetchError('auth', 'GitHub refused the request (403). Check the token permissions.') };
    }
    if (response.status >= 500) {
      return { retry: true, error: new FetchError('server', `GitHub server error (${response.status})`) };
    }
    if (!response.ok) {
      return { error: new FetchError('server', `Unexpected response (${response.status})`) };
    }

    // A classic token with the repo scope can see private activity, which would be published.
    const scopes = (header('x-oauth-scopes') ?? '').split(',').map((s) => s.trim());
    if (scopes.includes('repo')) {
      return { error: new FetchError('scope', 'This token can read private repositories. Use a public-read-only token.') };
    }

    let body;
    try {
      body = await response.json();
    } catch {
      return { retry: true, error: new FetchError('partial', 'GitHub sent an unreadable response') };
    }
    // Any error means the data may be incomplete, even when some of it is present.
    if (body.errors?.length) {
      const first = body.errors[0];
      if (first.type === 'RATE_LIMITED') {
        return { error: new FetchError('rate-limit', 'GitHub rate limit exhausted; try again later') };
      }
      return { error: new FetchError('partial', `GraphQL error: ${redact(first.message, token)}`) };
    }
    if (!body.data) return { retry: true, error: new FetchError('partial', 'GitHub sent no data') };
    return { data: body.data };
  }

  return async function graphql(query, variables = {}) {
    for (let attempt = 1; ; attempt++) {
      const result = await once(query, variables);
      if (!result.error) return result.data;
      if (!result.retry || attempt >= attempts) throw result.error;
      await sleep((result.wait ?? 2 ** (attempt - 1)) * 1000);
    }
  };
}
