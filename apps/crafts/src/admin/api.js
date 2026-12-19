/**
 * Client for the admin API (/api/admin/*). Sends the signed-in user's access
 * token, refreshes it once if the server rejects it, and signs the user out if
 * that doesn't help.
 */
import { getAccessToken, forceRefresh, expireSession } from './session.js'

const TIMEOUT_MS = 10000

export class ApiError extends Error {
  constructor(message, { status = 0, fields = [] } = {}) {
    super(message)
    this.status = status
    this.fields = fields
  }
}

async function send(method, path, body, token) {
  try {
    return await fetch(path, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    throw new ApiError("Couldn't reach the server. Check your connection and try again.")
  }
}

async function request(method, path, body) {
  if (import.meta.env.DEV && import.meta.env.VITE_MOCK_API === 'true') {
    const { mockAdminRequest, mockEditorRequest } = await import('./mockApi.js')
    try {
      return path === '/api/admin/content' ? mockEditorRequest(method, body) : await mockAdminRequest(method, path, body)
    } catch (err) {
      throw new ApiError(err.message, { status: err.status })
    }
  }

  let res = await send(method, path, body, await getAccessToken())
  if (res.status === 401) {
    res = await send(method, path, body, await forceRefresh())
    if (res.status === 401) {
      expireSession()
      throw new ApiError('Your session expired. Please sign in again.', { status: 401 })
    }
  }

  if (res.status === 204) return null
  const data = await res.json().catch(() => ({}))
  if (res.ok) return data

  const message =
    /^\/api\/admin\/users(?:[/?]|$)/.test(path) && typeof data.error === 'string' ? data.error
    : res.status === 400 ? data.error || 'Please check the highlighted fields.'
    : res.status === 404 ? 'That item no longer exists.'
    : res.status === 429 ? 'Too many requests. Please wait a moment and try again.'
    : res.status >= 500 ? 'Something went wrong on the server. Please try again.'
    : data.error || 'The request failed.'
  throw new ApiError(message, { status: res.status, fields: data.fields ?? [] })
}

export const getSettings = () => request('GET', '/api/admin/settings')

export const saveSettings = settings => request('PUT', '/api/admin/settings', settings)

export const listSubmissions = ({ cursor, limit = 25 } = {}) => {
  const q = new URLSearchParams({ limit: String(limit) })
  if (cursor) q.set('cursor', cursor)
  return request('GET', `/api/admin/submissions?${q}`)
}

export const setHandled = (id, handled) =>
  request('PATCH', `/api/admin/submissions/${encodeURIComponent(id)}`, { handled })

export const deleteSubmission = id =>
  request('DELETE', `/api/admin/submissions/${encodeURIComponent(id)}`)

export const getContent = () => request('GET', '/api/admin/content')
export const saveContent = edit => request('PUT', '/api/admin/content', edit)
export async function getEditorPhoto(id) {
  if (import.meta.env.DEV && import.meta.env.VITE_MOCK_API === 'true') {
    const { mockEditorPhoto } = await import('./mockApi.js')
    return mockEditorPhoto(id)
  }
  const path = `/api/admin/content/photo/${encodeURIComponent(id)}`
  let res = await send('GET', path, undefined, await getAccessToken())
  if (res.status === 401) res = await send('GET', path, undefined, await forceRefresh())
  if (!res.ok || res.headers.get('content-type') !== 'image/jpeg') throw new ApiError('Photo unavailable.')
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    res.blob().then(blob => reader.readAsDataURL(blob), reject)
  })
}

const USERS = '/api/admin/users'
export const listAdminUsers = ({ cursor } = {}) =>
  request('GET', cursor ? `${USERS}?${new URLSearchParams({ cursor })}` : USERS)
export const inviteAdminUser = email => request('POST', USERS, { email })
export const resendAdminInvite = (id, email) =>
  request('POST', `${USERS}/${encodeURIComponent(id)}/resend`, { email })
