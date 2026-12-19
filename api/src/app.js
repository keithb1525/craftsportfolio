/**
 * Request routing and business logic. Pure: every AWS dependency is injected,
 * so this file is unit-tested without AWS (see test/app.test.js).
 *
 * Public routes (served at /api/* through CloudFront on the site's domain):
 *   GET    /api/contact/status
 *   POST   /api/contact
 * Admin routes (Authorization: Bearer <Cognito access token>):
 *   GET    /api/admin/settings
 *   PUT    /api/admin/settings            { open, closedMessage, recipients[] }
 *   GET    /api/admin/submissions?limit=&cursor=
 *   PATCH  /api/admin/submissions/:id     { handled: boolean }
 *   DELETE /api/admin/submissions/:id
 *   GET/POST /api/admin/users
 *   POST   /api/admin/users/:id/resend
 *
 * Event format: Lambda function URL / API Gateway HTTP API payload v2.0.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { createContent } from './content.js'
import { createUsers } from './users.js'
import { validateContact, validateSettings } from './validate.js'

const MAX_BODY_BYTES = 16 * 1024
const HOUR_MS = 3_600_000
const RETENTION_DAYS = 730 // submissions auto-expire after 2 years (DynamoDB TTL)
const DEFAULT_RATE = { perIpPerHour: 5, globalPerHour: 60 }
const ID_RE = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z_[a-f0-9]{12}$/

const CLOSED_ERROR = 'The contact form is currently closed.'

export function createApp({
  store,
  media = null,
  userDirectory = null,
  mailer,
  verifyToken,
  verifyTurnstile = null, // null = Turnstile off
  config,
  now = () => Date.now(),
  log = defaultLog,
  rate = DEFAULT_RATE,
}) {
  const content = createContent({ store, media, json, log })
  const users = createUsers({ directory: userDirectory, store, now, log, json, parseJsonBody, methodNotAllowed })
  const defaults = {
    open: true,
    closedMessage: '',
    recipients: config.defaultRecipients ?? [],
  }

  async function getSettings() {
    return { ...defaults, ...((await store.getSettings()) ?? {}) }
  }

  // ---------------------------------------------------------------- public

  async function contactStatus() {
    const s = await getSettings()
    return json(200, {
      open: s.open,
      closedMessage: s.open ? '' : s.closedMessage,
      turnstileSiteKey: verifyTurnstile ? config.turnstileSiteKey ?? null : null,
    })
  }

  async function submitContact(event, ctx) {
    const parsed = parseJsonBody(event)
    if (parsed.response) return parsed.response
    const body = parsed.body

    // Honeypot filled: pretend success so bots don't learn anything.
    if (typeof body?.website === 'string' && body.website.trim() !== '') {
      log('warn', 'contact_honeypot', { reqId: ctx.reqId })
      return json(202, { ok: true })
    }

    const v = validateContact(body)
    if (v.error) return json(400, { error: v.error, fields: v.fields })

    const settings = await getSettings()
    if (!settings.open) {
      return json(403, { error: CLOSED_ERROR, closedMessage: settings.closedMessage || null })
    }

    // Rate limits: per visitor IP (hashed, never stored raw) and site-wide,
    // which caps email volume (and SES cost) even under a distributed flood.
    const ip = clientIp(event)
    const bucket = Math.floor(now() / HOUR_MS)
    const expiresAt = Math.floor(now() / 1000) + 2 * 3600
    const ipKey = 'RATE#' + createHash('sha256').update(ip).digest('hex').slice(0, 32)
    const [ipCount, globalCount] = await Promise.all([
      store.hitRateLimit(ipKey, bucket, expiresAt),
      store.hitRateLimit('RATE#GLOBAL', bucket, expiresAt),
    ])
    if (ipCount > rate.perIpPerHour || globalCount > rate.globalPerHour) {
      log('warn', 'contact_rate_limited', { reqId: ctx.reqId, scope: ipCount > rate.perIpPerHour ? 'ip' : 'global' })
      return json(429, { error: 'Too many messages. Please try again later.' })
    }

    if (verifyTurnstile) {
      const token = typeof body.turnstileToken === 'string' ? body.turnstileToken : ''
      if (!token || token.length > 2048) return json(403, { error: 'Please complete the spam check.' })
      let passed
      try {
        passed = await verifyTurnstile(token, ip)
      } catch (err) {
        log('error', 'turnstile_unavailable', { reqId: ctx.reqId, err: err.message })
        return json(503, { error: 'Spam check is unavailable. Please try again shortly.' })
      }
      if (!passed) {
        log('warn', 'turnstile_failed', { reqId: ctx.reqId })
        return json(403, { error: 'Spam check failed. Please refresh the page and try again.' })
      }
    }

    const createdAt = new Date(now()).toISOString()
    const submission = {
      id: `${createdAt}_${randomBytes(6).toString('hex')}`,
      createdAt,
      ...v.value,
      handled: false,
      emailStatus: 'pending',
      expiresAt: Math.floor(now() / 1000) + RETENTION_DAYS * 86400,
    }
    await store.saveSubmission(submission)

    // The message is saved and visible in the admin panel even if email fails.
    let emailStatus = 'skipped'
    if (settings.recipients.length) {
      try {
        await mailer.sendContactEmail({ to: settings.recipients, submission })
        emailStatus = 'sent'
      } catch (err) {
        emailStatus = 'failed'
        log('error', 'contact_email_failed', { reqId: ctx.reqId, id: submission.id, err: err.message })
      }
    } else {
      log('warn', 'contact_no_recipients', { reqId: ctx.reqId, id: submission.id })
    }
    await store.setEmailStatus(submission.id, emailStatus).catch(err =>
      log('error', 'email_status_update_failed', { reqId: ctx.reqId, id: submission.id, err: err.message }),
    )

    log('info', 'contact_received', { reqId: ctx.reqId, id: submission.id, emailStatus })
    return json(202, { ok: true })
  }

  // ----------------------------------------------------------------- admin

  async function requireAdmin(event, ctx) {
    const auth = header(event, 'authorization')
    const m = /^Bearer\s+(\S+)$/i.exec(auth)
    if (!m) return null
    try {
      const claims = await verifyToken(m[1])
      return { id: claims.username ?? claims.sub, subject: claims.sub }
    } catch (err) {
      log('warn', 'admin_auth_failed', { reqId: ctx.reqId, reason: err.message })
      return null
    }
  }

  async function adminGetSettings() {
    const s = await getSettings()
    return json(200, publicSettings(s))
  }

  async function adminPutSettings(event, ctx, admin) {
    const parsed = parseJsonBody(event)
    if (parsed.response) return parsed.response
    const v = validateSettings(parsed.body)
    if (v.error) return json(400, { error: v.error, fields: v.fields })

    const saved = { ...v.value, updatedAt: new Date(now()).toISOString(), updatedBy: admin.id }
    await store.putSettings(saved)
    log('info', 'admin_settings_updated', {
      reqId: ctx.reqId, by: admin.id, open: saved.open, recipients: saved.recipients.length,
    })
    return json(200, publicSettings(saved))
  }

  async function adminListSubmissions(event) {
    const q = event.queryStringParameters ?? {}
    const limit = Math.min(Math.max(parseInt(q.limit, 10) || 25, 1), 100)
    let startKey
    if (q.cursor) {
      startKey = decodeCursor(q.cursor)
      if (!startKey) return json(400, { error: 'Invalid cursor.' })
    }
    const { items, lastKey } = await store.listSubmissions({ limit, startKey })
    return json(200, {
      items: items.map(publicSubmission),
      nextCursor: lastKey ? encodeCursor(lastKey) : null,
    })
  }

  async function adminUpdateSubmission(event, ctx, admin, id) {
    const parsed = parseJsonBody(event)
    if (parsed.response) return parsed.response
    if (typeof parsed.body?.handled !== 'boolean') {
      return json(400, { error: 'Expected { handled: boolean }.', fields: ['handled'] })
    }
    const updated = await store.updateSubmission(id, {
      handled: parsed.body.handled,
      handledAt: parsed.body.handled ? new Date(now()).toISOString() : null,
      handledBy: parsed.body.handled ? admin.id : null,
    })
    if (!updated) return json(404, { error: 'Not found.' })
    log('info', 'admin_submission_updated', { reqId: ctx.reqId, by: admin.id, id, handled: parsed.body.handled })
    return json(200, publicSubmission(updated))
  }

  async function adminDeleteSubmission(ctx, admin, id) {
    const deleted = await store.deleteSubmission(id)
    if (!deleted) return json(404, { error: 'Not found.' })
    log('info', 'admin_submission_deleted', { reqId: ctx.reqId, by: admin.id, id })
    return { statusCode: 204, headers: baseHeaders() }
  }

  // ---------------------------------------------------------------- router

  async function route(event, ctx) {
    const method = event.requestContext?.http?.method ?? 'GET'
    const path = (event.rawPath ?? '/').replace(/\/+$/, '') || '/'

    if (path === '/api/content') {
      return method === 'GET' ? content.publicContent() : methodNotAllowed('GET')
    }
    const publicPhoto = /^\/api\/content\/photo\/([^/]+)$/.exec(path)
    if (publicPhoto) return method === 'GET' ? content.photo(publicPhoto[1], false) : methodNotAllowed('GET')
    if (path === '/api/contact/status') {
      return method === 'GET' ? contactStatus() : methodNotAllowed('GET')
    }
    if (path === '/api/contact') {
      return method === 'POST' ? submitContact(event, ctx) : methodNotAllowed('POST')
    }

    if (path === '/api/admin' || path.startsWith('/api/admin/')) {
      const admin = await requireAdmin(event, ctx)
      if (!admin) return json(401, { error: 'Unauthorized' })

      if (path === '/api/admin/users') return users(event, ctx, admin, { method, resendId: null })
      const resend = /^\/api\/admin\/users\/([^/]+)\/resend$/.exec(path)
      if (resend) {
        let resendId
        try { resendId = decodeURIComponent(resend[1]) } catch { resendId = '' }
        return users(event, ctx, admin, { method, resendId })
      }

      if (path === '/api/admin/content') {
        if (method === 'GET') return json(200, await content.get())
        if (method === 'PUT') return content.save(event)
        return methodNotAllowed('GET, PUT')
      }
      const adminPhoto = /^\/api\/admin\/content\/photo\/([^/]+)$/.exec(path)
      if (adminPhoto) return method === 'GET' ? content.photo(adminPhoto[1], true) : methodNotAllowed('GET')
      if (path === '/api/admin/settings') {
        if (method === 'GET') return adminGetSettings()
        if (method === 'PUT') return adminPutSettings(event, ctx, admin)
        return methodNotAllowed('GET, PUT')
      }
      if (path === '/api/admin/submissions') {
        return method === 'GET' ? adminListSubmissions(event) : methodNotAllowed('GET')
      }
      const m = /^\/api\/admin\/submissions\/([^/]+)$/.exec(path)
      if (m) {
        let id
        try { id = decodeURIComponent(m[1]) } catch { id = '' }
        if (!ID_RE.test(id)) return json(404, { error: 'Not found.' })
        if (method === 'PATCH') return adminUpdateSubmission(event, ctx, admin, id)
        if (method === 'DELETE') return adminDeleteSubmission(ctx, admin, id)
        return methodNotAllowed('PATCH, DELETE')
      }
    }

    return json(404, { error: 'Not found.' })
  }

  return async function handle(event) {
    const ctx = { reqId: event?.requestContext?.requestId }
    try {
      // Only CloudFront knows this secret, so the raw function URL can't be
      // called directly to bypass the site's caching/headers.
      if (config.originSecret && !safeEqual(header(event, 'x-origin-verify'), config.originSecret)) {
        log('warn', 'origin_check_failed', { reqId: ctx.reqId })
        return json(403, { error: 'Forbidden' })
      }
      return await route(event, ctx)
    } catch (err) {
      log('error', 'unhandled_error', { reqId: ctx.reqId, err: err.message, stack: err.stack })
      return json(500, { error: 'Internal error' })
    }
  }
}

// ------------------------------------------------------------------ helpers

function baseHeaders() {
  return {
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  }
}

export function json(statusCode, data) {
  return {
    statusCode,
    headers: { ...baseHeaders(), 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify(data),
  }
}

function methodNotAllowed(allow) {
  const res = json(405, { error: 'Method not allowed' })
  res.headers.allow = allow
  return res
}

function header(event, name) {
  const h = event?.headers ?? {}
  return String(h[name] ?? h[name.toLowerCase()] ?? '')
}

function parseJsonBody(event) {
  if (!/^application\/json\b/i.test(header(event, 'content-type'))) {
    return { response: json(415, { error: 'Expected application/json.' }) }
  }
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body ?? '', 'base64').toString('utf8')
    : String(event.body ?? '')
  if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) {
    return { response: json(413, { error: 'Request too large.' }) }
  }
  try {
    return { body: JSON.parse(raw) }
  } catch {
    return { response: json(400, { error: 'Invalid JSON.' }) }
  }
}

/** Visitor IP. CloudFront sends "ip:port" in cloudfront-viewer-address. */
export function clientIp(event) {
  const viewer = header(event, 'cloudfront-viewer-address')
  if (viewer) {
    const i = viewer.lastIndexOf(':')
    return (i > 0 ? viewer.slice(0, i) : viewer).replace(/^\[|\]$/g, '')
  }
  return event?.requestContext?.http?.sourceIp || 'unknown'
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a))
  const y = Buffer.from(String(b))
  return x.length === y.length && timingSafeEqual(x, y)
}

function encodeCursor(key) {
  return Buffer.from(JSON.stringify({ sk: key.sk })).toString('base64url')
}

function decodeCursor(cursor) {
  try {
    const { sk } = JSON.parse(Buffer.from(String(cursor), 'base64url').toString('utf8'))
    return typeof sk === 'string' && ID_RE.test(sk) ? { pk: 'SUB', sk } : null
  } catch {
    return null
  }
}

function publicSettings(s) {
  return {
    open: s.open,
    closedMessage: s.closedMessage ?? '',
    recipients: s.recipients ?? [],
    updatedAt: s.updatedAt ?? null,
    updatedBy: s.updatedBy ?? null,
  }
}

function publicSubmission(s) {
  return {
    id: s.id,
    createdAt: s.createdAt,
    name: s.name,
    email: s.email,
    subject: s.subject,
    message: s.message,
    handled: !!s.handled,
    handledAt: s.handledAt ?? null,
    handledBy: s.handledBy ?? null,
    emailStatus: s.emailStatus ?? null,
  }
}

function defaultLog(level, msg, fields = {}) {
  const line = JSON.stringify({ level, msg, ...fields })
  if (level === 'error') console.error(line)
  else if (level === 'warn') console.warn(line)
  else console.log(line)
}
