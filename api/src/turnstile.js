/** Cloudflare Turnstile server-side verification. */
const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export function createTurnstileVerifier({ secret, fetchImpl = fetch }) {
  return async function verifyTurnstile(token, ip) {
    const body = new URLSearchParams({ secret, response: token })
    if (ip && ip !== 'unknown') body.set('remoteip', ip)
    const res = await fetchImpl(VERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) throw new Error(`turnstile http ${res.status}`)
    const data = await res.json()
    return data.success === true
  }
}
