import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApp, clientIp } from '../src/app.js'
import { buildContactEmail } from '../src/email.js'
import { fakeStore, fakeMailer, event, silentLog } from '../testing/fakes.js'

const GOOD = { name: 'Ada', email: 'ada@example.com', subject: 'Mug', message: 'Is it available?', website: '' }
const ADMIN = { authorization: 'Bearer good-token' }

function setup(opts = {}) {
  const store = opts.store ?? fakeStore()
  const mailer = opts.mailer ?? fakeMailer()
  let clock = Date.parse('2026-08-10T12:00:00.000Z')
  const app = createApp({
    store,
    mailer,
    verifyToken: async t => {
      if (t !== 'good-token') throw new Error('bad token')
      return { username: 'keith' }
    },
    verifyTurnstile: opts.verifyTurnstile ?? null,
    config: {
      originSecret: opts.originSecret ?? '',
      turnstileSiteKey: 'site-key',
      defaultRecipients: ['keithb1525@gmail.com'],
    },
    now: () => (clock += 1000), // each call moves 1s so ids are unique and ordered
    log: silentLog,
    rate: opts.rate,
  })
  return { app, store, mailer }
}

const body = res => (res.body ? JSON.parse(res.body) : undefined)

// ---------------------------------------------------------------- status

test('status defaults to open with no Turnstile key when Turnstile is off', async () => {
  const { app } = setup()
  const res = await app(event('GET', '/api/contact/status'))
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.deepEqual(body(res), { open: true, closedMessage: '', turnstileSiteKey: null })
})

test('status reports closed with the admin message', async () => {
  const { app, store } = setup({ verifyTurnstile: async () => true })
  await store.putSettings({ open: false, closedMessage: 'On vacation', recipients: ['a@x.com'] })
  assert.deepEqual(body(await app(event('GET', '/api/contact/status'))), {
    open: false, closedMessage: 'On vacation', turnstileSiteKey: 'site-key',
  })
})

// ---------------------------------------------------------------- submit

test('valid submission is saved and emailed to recipients', async () => {
  const { app, store, mailer } = setup()
  const res = await app(event('POST', '/api/contact', { body: GOOD }))
  assert.equal(res.statusCode, 202)

  const [saved] = store._subs.values()
  assert.equal(saved.email, 'ada@example.com')
  assert.equal(saved.handled, false)
  assert.equal(saved.emailStatus, 'sent')
  assert.ok(saved.expiresAt > Date.now() / 1000)
  assert.equal('website' in saved, false)

  assert.equal(mailer.sent.length, 1)
  assert.deepEqual(mailer.sent[0].to, ['keithb1525@gmail.com'])
  assert.equal(mailer.sent[0].submission.id, saved.id)
})

test('admin-configured recipients are used instead of the default', async () => {
  const { app, store, mailer } = setup()
  await store.putSettings({ open: true, closedMessage: '', recipients: ['one@x.com', 'two@x.com'] })
  await app(event('POST', '/api/contact', { body: GOOD }))
  assert.deepEqual(mailer.sent[0].to, ['one@x.com', 'two@x.com'])
})

test('honeypot submissions get a fake success and are dropped', async () => {
  const { app, store, mailer } = setup()
  const res = await app(event('POST', '/api/contact', { body: { ...GOOD, website: 'http://spam' } }))
  assert.equal(res.statusCode, 202)
  assert.equal(store._subs.size, 0)
  assert.equal(mailer.sent.length, 0)
})

test('invalid fields return 400 with the field names', async () => {
  const { app, store } = setup()
  const res = await app(event('POST', '/api/contact', { body: { ...GOOD, email: 'bad', message: '' } }))
  assert.equal(res.statusCode, 400)
  assert.deepEqual(body(res).fields.sort(), ['email', 'message'])
  assert.equal(store._subs.size, 0)
})

test('closed form returns 403 with the closed message and saves nothing', async () => {
  const { app, store, mailer } = setup()
  await store.putSettings({ open: false, closedMessage: 'Back in May', recipients: ['a@x.com'] })
  const res = await app(event('POST', '/api/contact', { body: GOOD }))
  assert.equal(res.statusCode, 403)
  assert.equal(body(res).closedMessage, 'Back in May')
  assert.equal(store._subs.size, 0)
  assert.equal(mailer.sent.length, 0)
})

test('per-IP rate limit blocks the 6th message in an hour', async () => {
  const { app } = setup()
  for (let i = 0; i < 5; i++) {
    assert.equal((await app(event('POST', '/api/contact', { body: GOOD }))).statusCode, 202)
  }
  assert.equal((await app(event('POST', '/api/contact', { body: GOOD }))).statusCode, 429)
  // A different visitor is unaffected.
  assert.equal((await app(event('POST', '/api/contact', { body: GOOD, ip: '198.51.100.9' }))).statusCode, 202)
})

test('site-wide rate limit caps total email volume', async () => {
  const { app } = setup({ rate: { perIpPerHour: 100, globalPerHour: 2 } })
  const send = ip => app(event('POST', '/api/contact', { body: GOOD, ip }))
  assert.equal((await send('1.1.1.1')).statusCode, 202)
  assert.equal((await send('2.2.2.2')).statusCode, 202)
  assert.equal((await send('3.3.3.3')).statusCode, 429)
})

test('Turnstile: missing token, failed check, outage, and pass', async () => {
  let result = false
  let outage = false
  const seen = []
  const { app, store } = setup({
    verifyTurnstile: async (token, ip) => {
      seen.push({ token, ip })
      if (outage) throw new Error('down')
      return result
    },
  })
  const post = b => app(event('POST', '/api/contact', { body: b, ip: '192.0.2.44' }))

  assert.equal((await post(GOOD)).statusCode, 403)
  assert.equal((await post({ ...GOOD, turnstileToken: 'tok' })).statusCode, 403)
  outage = true
  assert.equal((await post({ ...GOOD, turnstileToken: 'tok' })).statusCode, 503)
  outage = false
  result = true
  assert.equal((await post({ ...GOOD, turnstileToken: 'tok' })).statusCode, 202)

  assert.equal(store._subs.size, 1)
  assert.deepEqual(seen.at(-1), { token: 'tok', ip: '192.0.2.44' })
})

test('email failure still saves the message and returns success', async () => {
  const { app, store } = setup({ mailer: fakeMailer({ fail: true }) })
  assert.equal((await app(event('POST', '/api/contact', { body: GOOD }))).statusCode, 202)
  assert.equal([...store._subs.values()][0].emailStatus, 'failed')
})

test('rejects bad JSON, wrong content type, and oversized bodies', async () => {
  const { app } = setup()
  assert.equal((await app(event('POST', '/api/contact', { body: '{nope' }))).statusCode, 400)
  assert.equal((await app(event('POST', '/api/contact', { body: GOOD, headers: { 'content-type': 'text/plain' } }))).statusCode, 415)
  assert.equal((await app(event('POST', '/api/contact', { body: { ...GOOD, message: 'x'.repeat(20000) } }))).statusCode, 413)
})

test('base64-encoded bodies are decoded', async () => {
  const { app } = setup()
  const e = event('POST', '/api/contact', { body: GOOD })
  e.body = Buffer.from(e.body).toString('base64')
  e.isBase64Encoded = true
  assert.equal((await app(e)).statusCode, 202)
})

// ---------------------------------------------------------------- routing / origin

test('unknown paths are 404 and wrong methods are 405', async () => {
  const { app } = setup()
  assert.equal((await app(event('GET', '/api/nope'))).statusCode, 404)
  const res = await app(event('GET', '/api/contact'))
  assert.equal(res.statusCode, 405)
  assert.equal(res.headers.allow, 'POST')
})

test('origin secret is enforced when configured', async () => {
  const { app } = setup({ originSecret: 's3cret' })
  assert.equal((await app(event('GET', '/api/contact/status'))).statusCode, 403)
  assert.equal((await app(event('GET', '/api/contact/status', { headers: { 'x-origin-verify': 'wrong!' } }))).statusCode, 403)
  assert.equal((await app(event('GET', '/api/contact/status', { headers: { 'x-origin-verify': 's3cret' } }))).statusCode, 200)
})

test('client IP comes from CloudFront, handling IPv6', () => {
  assert.equal(clientIp(event('GET', '/', { ip: '203.0.113.7' })), '203.0.113.7')
  assert.equal(clientIp({ headers: { 'cloudfront-viewer-address': '2001:db8::1:443' } }), '2001:db8::1')
  assert.equal(clientIp({ headers: {}, requestContext: { http: { sourceIp: '10.1.1.1' } } }), '10.1.1.1')
})

// ---------------------------------------------------------------- admin

test('admin routes require a valid token', async () => {
  const { app } = setup()
  assert.equal((await app(event('GET', '/api/admin/settings'))).statusCode, 401)
  assert.equal((await app(event('GET', '/api/admin/settings', { headers: { authorization: 'Bearer bad' } }))).statusCode, 401)
  assert.equal((await app(event('GET', '/api/admin/nope', { headers: ADMIN }))).statusCode, 404)
})

test('admin can read and update settings, and status reflects it', async () => {
  const { app } = setup()
  const get = await app(event('GET', '/api/admin/settings', { headers: ADMIN }))
  assert.deepEqual(body(get).recipients, ['keithb1525@gmail.com'])

  const put = await app(event('PUT', '/api/admin/settings', {
    headers: ADMIN, body: { open: false, closedMessage: 'Closed for the holidays', recipients: ['keithb1525@gmail.com', 'helper@x.com'] },
  }))
  assert.equal(put.statusCode, 200)
  assert.equal(body(put).updatedBy, 'keith')

  assert.deepEqual(body(await app(event('GET', '/api/contact/status'))), {
    open: false, closedMessage: 'Closed for the holidays', turnstileSiteKey: null,
  })
})

test('admin settings validation errors return 400', async () => {
  const { app } = setup()
  const res = await app(event('PUT', '/api/admin/settings', { headers: ADMIN, body: { open: true, recipients: ['not-an-email'] } }))
  assert.equal(res.statusCode, 400)
  assert.deepEqual(body(res).fields, ['recipients'])
})

test('admin lists submissions newest first with pagination', async () => {
  const { app } = setup()
  for (const subject of ['first', 'second', 'third']) {
    await app(event('POST', '/api/contact', { body: { ...GOOD, subject } }))
  }
  const page1 = body(await app(event('GET', '/api/admin/submissions', { headers: ADMIN, query: { limit: '2' } })))
  assert.deepEqual(page1.items.map(i => i.subject), ['third', 'second'])
  assert.ok(page1.nextCursor)

  const page2 = body(await app(event('GET', '/api/admin/submissions', { headers: ADMIN, query: { limit: '2', cursor: page1.nextCursor } })))
  assert.deepEqual(page2.items.map(i => i.subject), ['first'])
  assert.equal(page2.nextCursor, null)

  assert.equal((await app(event('GET', '/api/admin/submissions', { headers: ADMIN, query: { cursor: 'garbage' } }))).statusCode, 400)
})

test('admin can mark handled and delete submissions', async () => {
  const { app, store } = setup()
  await app(event('POST', '/api/contact', { body: GOOD }))
  const [{ id }] = store._subs.values()
  const path = `/api/admin/submissions/${encodeURIComponent(id)}`

  const patched = await app(event('PATCH', path, { headers: ADMIN, body: { handled: true } }))
  assert.equal(patched.statusCode, 200)
  assert.equal(body(patched).handled, true)
  assert.equal(body(patched).handledBy, 'keith')

  assert.equal((await app(event('PATCH', path, { headers: ADMIN, body: { handled: 'yes' } }))).statusCode, 400)
  assert.equal((await app(event('DELETE', path, { headers: ADMIN }))).statusCode, 204)
  assert.equal((await app(event('DELETE', path, { headers: ADMIN }))).statusCode, 404)
  assert.equal((await app(event('PATCH', '/api/admin/submissions/not-an-id', { headers: ADMIN, body: { handled: true } }))).statusCode, 404)
})

// ---------------------------------------------------------------- email content

test('email is plain text with a prefixed subject and admin link', () => {
  const { subject, text } = buildContactEmail({
    siteName: 'Pillow of Faith Crafts',
    adminUrl: 'https://pillowoffaithcrafts.com/admin',
    submission: { ...GOOD, createdAt: '2026-08-10T12:00:00.000Z' },
  })
  assert.equal(subject, '[Pillow of Faith Crafts] Mug')
  assert.match(text, /Email: {4}ada@example\.com/)
  assert.match(text, /Is it available\?/)
  assert.match(text, /Manage messages: https:\/\/pillowoffaithcrafts\.com\/admin/)
})
