/**
 * Local-development fake of the whole backend (contact form + admin API + sign-in).
 * Enabled by VITE_MOCK_API=true in apps/crafts/.env.local, and only ever in the dev
 * server: production builds strip it out (see the import.meta.env.DEV guards).
 *
 * Sign-in with any email and these passwords to try each screen:
 *   demo  -> signs straight in
 *   temp  -> asks you to choose a new password first (invited-user flow)
 *   mfa   -> asks for an authenticator code (use 123456)
 *
 * State is kept in localStorage so a page reload doesn't wipe it.
 */
const KEY = 'craftsportfolio-mock-api'

const DEFAULT_STATE = {
  settings: {
    open: true,
    closedMessage: "I'm not taking new requests right now. Please check back soon.",
    recipients: ['keithb1525@gmail.com'],
    updatedAt: null,
    updatedBy: null,
  },
  submissions: [],
  adminUsers: [{ id: 'mock-admin', email: 'owner@example.com', role: 'admin', status: 'active', isCurrent: true, canResend: false }],
  content: { revision: 0, pages: {}, items: [], galleryManaged: false },
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    if (saved?.settings && Array.isArray(saved.submissions)) return { ...structuredClone(DEFAULT_STATE), ...saved }
  } catch { /* ignore */ }
  return structuredClone(DEFAULT_STATE)
}

let state = load()
const save = () => localStorage.setItem(KEY, JSON.stringify(state))
const sleep = ms => new Promise(r => setTimeout(r, ms))

// ------------------------------------------------------------------ contact

export async function mockContactStatus() {
  await sleep(150)
  const s = state.settings
  return { open: s.open, closedMessage: s.open ? '' : s.closedMessage, turnstileSiteKey: null }
}

export async function mockSubmitContact(payload) {
  await sleep(400)
  if (!state.settings.open) {
    const err = new Error('The contact form is currently closed.')
    err.status = 403
    err.closedMessage = state.settings.closedMessage
    throw err
  }
  const createdAt = new Date().toISOString()
  state.submissions.unshift({
    id: `${createdAt}_${Math.random().toString(16).slice(2, 14).padEnd(12, '0')}`,
    createdAt,
    name: payload.name,
    email: payload.email,
    subject: payload.subject,
    message: payload.message,
    handled: false,
    handledAt: null,
    handledBy: null,
    emailStatus: 'sent',
  })
  save()
  return { ok: true }
}

// ------------------------------------------------------------------ sign-in

export function createMockCognito() {
  const tokens = () => ({
    accessToken: 'mock-access-token',
    refreshToken: 'mock-refresh-token',
    expiresAt: Date.now() + 60 * 60 * 1000,
  })
  const fail = (message, code) => Object.assign(new Error(message), { code })

  return {
    async beginReset() {},
    async finishReset(_email, code) { if (code !== '123456') throw fail('Use 123456 in mock mode.', 'CodeMismatchException') },
    async signIn(username, password) {
      await sleep(300)
      if (password === 'demo') return { tokens: tokens() }
      if (password === 'temp') return { challenge: { name: 'NEW_PASSWORD_REQUIRED', session: 'mock', username } }
      if (password === 'mfa') return { challenge: { name: 'SOFTWARE_TOKEN_MFA', session: 'mock', username } }
      throw fail('Incorrect email or password.', 'NotAuthorizedException')
    },
    async setNewPassword(challenge, newPassword) {
      await sleep(300)
      if (newPassword.length < 12) throw fail('That password is too weak. Use at least 12 characters with upper case, lower case and a number.', 'InvalidPasswordException')
      return { tokens: tokens() }
    },
    async submitMfaCode(challenge, code) {
      await sleep(300)
      if (code !== '123456') throw fail('That code is not correct. Try the latest one from your authenticator app.', 'CodeMismatchException')
      return { tokens: tokens() }
    },
    async refresh() {
      await sleep(100)
      return { ...tokens(), refreshToken: null }
    },
    async signOut() {},
  }
}

// -------------------------------------------------------------------- admin

/** Same request/response shapes as the real /api/admin/* endpoints. */
export async function mockAdminRequest(method, path, body) {
  await sleep(150)
  const fail = (status, message) => Object.assign(new Error(message), { status })

  const url = new URL(path, 'http://x')
  if (url.pathname === '/api/admin/users') {
    if (method === 'GET') {
      const start = Number(url.searchParams.get('cursor')) || 0
      const end = start + 25
      return { items: structuredClone(state.adminUsers.slice(start, end)), nextCursor: end < state.adminUsers.length ? String(end) : null }
    }
    if (method === 'POST') {
      const email = body.email?.trim().toLowerCase()
      if (!email || !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email)) throw fail(400, 'Enter one valid email address.')
      if (state.adminUsers.some(u => u.email === email)) throw fail(409, 'An account already exists for that email.')
      state.adminUsers.unshift({ id: crypto.randomUUID(), role: 'admin', email, status: 'invited', canResend: true, isCurrent: false })
      save()
      return { invitationRequested: true }
    }
  }
  const invite = /^\/api\/admin\/users\/([^/]+)\/resend$/.exec(url.pathname)
  if (invite && method === 'POST') {
    const user = state.adminUsers.find(u => u.id === decodeURIComponent(invite[1]))
    if (!user) throw fail(404, 'That invitation no longer exists.')
    if (!user.canResend || user.email !== body.email) throw fail(409, 'That matching invitation is no longer pending.')
    return { invitationRequested: true }
  }

  if (path === '/api/admin/settings') {
    if (method === 'GET') return structuredClone(state.settings)
    if (method === 'PUT') {
      state.settings = { ...body, updatedAt: new Date().toISOString(), updatedBy: 'mock-admin' }
      save()
      return structuredClone(state.settings)
    }
  }

  if (path.startsWith('/api/admin/submissions') && method === 'GET') {
    const url = new URL(path, 'http://x')
    const limit = Number(url.searchParams.get('limit')) || 25
    const cursor = url.searchParams.get('cursor')
    const start = cursor ? Number(cursor) : 0
    const items = state.submissions.slice(start, start + limit)
    const next = start + limit
    return { items: structuredClone(items), nextCursor: next < state.submissions.length ? String(next) : null }
  }

  const m = /^\/api\/admin\/submissions\/(.+)$/.exec(path)
  if (m) {
    const id = decodeURIComponent(m[1])
    const sub = state.submissions.find(s => s.id === id)
    if (!sub) throw fail(404, 'Not found.')
    if (method === 'PATCH') {
      sub.handled = body.handled
      sub.handledAt = body.handled ? new Date().toISOString() : null
      sub.handledBy = body.handled ? 'mock-admin' : null
      save()
      return structuredClone(sub)
    }
    if (method === 'DELETE') {
      state.submissions = state.submissions.filter(s => s.id !== id)
      save()
      return null
    }
  }

  throw fail(404, 'Not found.')
}

export function mockPublicContent() {
  const { pages, galleryManaged, items } = state.content
  return { pages, galleryManaged, items: items.filter(i => i.published) }
}
export const mockEditorPhoto = id => state.content.items.find(i => i.photoId === id)?.preview
  || Object.values(state.content.pages).find(section => section.photoId === id)?.preview || ''
export function mockEditorRequest(method, edit) {
  if (method === 'GET') return structuredClone(state.content)
  if (edit.revision !== state.content.revision) throw Object.assign(new Error('Another edit was saved first.'), { status: 409 })
  const { kind, page, slug, fields, photo, removePhoto, published, removeItem } = edit
  const current = state.content
  if (kind === 'page') {
    const old = current.pages[page] ?? {}
    const next = Object.fromEntries(Object.entries(fields).filter(([,v]) => Array.isArray(v) || (typeof v === 'string' && v.trim())))
    for (const key of ['items','materials','processSteps']) if (!Object.hasOwn(next,key) && Array.isArray(old[key])) next[key] = old[key]
    if (photo) {
      next.photoId = crypto.randomUUID()
      next.preview = 'data:image/jpeg;base64,' + photo
    } else if (!removePhoto && old.photoId) {
      next.photoId = old.photoId
      next.preview = old.preview
      next.photoAlt ||= old.photoAlt
    }
    if (removePhoto) delete next.photoAlt
    current.pages[page] = next
  } else {
    const index = current.items.findIndex(i => i.slug === slug)
    if (removeItem) current.items.splice(index, 1)
    else {
      const old = current.items[index]
      const photoId = photo ? crypto.randomUUID() : removePhoto ? null : old?.photoId
      const preview = photo ? 'data:image/jpeg;base64,' + photo : removePhoto ? '' : old?.preview
      const { title, type, description, price, availability, alt, medium, dimensions } = fields
      const item = { slug, title, type, description, price, availability, alt, medium, dimensions, photoId, preview, published }
      if (index < 0) current.items.unshift(item)
      else current.items[index] = item
      if (published) current.galleryManaged = true
    }
  }
  current.revision++
  save()
  return structuredClone(current)
}
