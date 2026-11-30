/**
 * Contact API client.
 *
 * API contract (implemented by the Lambda, served at /api/* through CloudFront
 * on the same domain, so no CORS is needed):
 *
 *   GET /api/contact/status
 *     200 { open: boolean, closedMessage: string, turnstileSiteKey: string | null }
 *
 *   POST /api/contact   Content-Type: application/json
 *     body {
 *       name: string (1-100), email: string (valid, <=254),
 *       subject: string (1-150), message: string (1-5000),
 *       website: string        // honeypot: must be empty, bots fill it
 *       turnstileToken: string // required when turnstileSiteKey is set
 *     }
 *     202 { ok: true }                         saved + email queued
 *     400 { error: string, fields?: string[] } validation failed
 *     403 { error: string, closedMessage? }    form closed or spam check failed
 *     429 { error: string }                    rate limited
 *     5xx                                      server problem
 *
 * Local dev without a backend: set VITE_MOCK_API=true in apps/crafts/.env.local.
 * The fake API is shared with the admin page, so closing the form there is
 * reflected here, and messages sent here show up in the admin Messages list.
 */

const TIMEOUT_MS = 10000

export class ContactError extends Error {
  constructor(message, { status = 0, fields = [], closedMessage = null } = {}) {
    super(message)
    this.status = status
    this.fields = fields
    this.closedMessage = closedMessage
  }
}

const DEFAULT_STATUS = { open: true, closedMessage: '', turnstileSiteKey: null }

// One status request per page load, shared by every ContactSection.
let statusPromise = null

export function getContactStatus() {
  if (!statusPromise) {
    statusPromise = fetchStatus().catch(() => {
      // Fail open: if the status call fails, still show the form.
      // The server enforces open/closed on submit anyway.
      statusPromise = null
      return DEFAULT_STATUS
    })
  }
  return statusPromise
}

async function fetchStatus() {
  if (import.meta.env.DEV && import.meta.env.VITE_MOCK_API === 'true') {
    // The fake can change while the page is open (admin toggles the form), so don't cache it.
    statusPromise = null
    return (await import('../admin/mockApi.js')).mockContactStatus()
  }
  const res = await fetch('/api/contact/status', {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`status ${res.status}`)
  const data = await res.json()
  return {
    open: data.open !== false,
    closedMessage: String(data.closedMessage ?? ''),
    turnstileSiteKey: data.turnstileSiteKey || null,
  }
}

export async function submitContact(payload) {
  if (import.meta.env.DEV && import.meta.env.VITE_MOCK_API === 'true') {
    try {
      return await (await import('../admin/mockApi.js')).mockSubmitContact(payload)
    } catch (err) {
      throw new ContactError(err.message, { status: err.status ?? 0, closedMessage: err.closedMessage ?? null })
    }
  }

  let res
  try {
    res = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    throw new ContactError("Couldn't reach the server. Check your connection and try again.")
  }

  if (res.ok) return { ok: true }

  const data = await res.json().catch(() => ({}))
  const opts = { status: res.status, fields: data.fields ?? [], closedMessage: data.closedMessage ?? null }
  switch (res.status) {
    case 400: throw new ContactError(data.error || 'Please check the form and try again.', opts)
    case 403: throw new ContactError(data.error || "Your message couldn't be sent.", opts)
    case 429: throw new ContactError('Too many messages. Please wait a few minutes and try again.', opts)
    default:  throw new ContactError('Something went wrong on our end. Please try again later.', opts)
  }
}
