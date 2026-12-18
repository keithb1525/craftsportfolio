/**
 * Admin sign-in state, shared by the whole admin page.
 *
 * The access token lives in memory only. The refresh token is kept in
 * sessionStorage so a page reload in the same tab doesn't sign you out; closing
 * the tab does. Both are cleared on sign-out.
 */
import { reactive } from 'vue'
import { createCognito } from './cognito.js'

const REFRESH_KEY = 'crafts-admin-refresh'
const EMAIL_KEY = 'crafts-admin-email'
const SKEW_MS = 60_000

/** status: checking | signed-out | challenge | signed-in */
export const session = reactive({
  status: 'checking',
  email: '',
  challenge: null,
  notice: '',
})

let tokens = null
let client = null
let refreshing = null

async function getClient() {
  if (client) return client
  if (import.meta.env.DEV && import.meta.env.VITE_MOCK_API === 'true') {
    client = (await import('./mockApi.js')).createMockCognito()
  } else {
    client = createCognito({
      region: import.meta.env.VITE_COGNITO_REGION || 'us-east-1',
      clientId: import.meta.env.VITE_COGNITO_CLIENT_ID,
    })
  }
  return client
}

function applyTokens(t) {
  tokens = { ...t, refreshToken: t.refreshToken ?? tokens?.refreshToken ?? null }
  if (tokens.refreshToken) sessionStorage.setItem(REFRESH_KEY, tokens.refreshToken)
}

function clearLocal() {
  tokens = null
  sessionStorage.removeItem(REFRESH_KEY)
  sessionStorage.removeItem(EMAIL_KEY)
  session.email = ''
  session.challenge = null
}

function handleResult(result, email) {
  if (result.tokens) {
    applyTokens(result.tokens)
    session.email = email
    sessionStorage.setItem(EMAIL_KEY, email)
    session.challenge = null
    session.status = 'signed-in'
  } else {
    session.challenge = result.challenge
    session.status = 'challenge'
  }
}

/** On page load: resume a session from the stored refresh token, if there is one. */
export async function restoreSession() {
  const stored = sessionStorage.getItem(REFRESH_KEY)
  if (!stored) {
    session.status = 'signed-out'
    return
  }
  try {
    const c = await getClient()
    applyTokens({ ...(await c.refresh(stored)), refreshToken: stored })
    session.email = sessionStorage.getItem(EMAIL_KEY) ?? ''
    session.status = 'signed-in'
  } catch {
    clearLocal()
    session.status = 'signed-out'
  }
}

export async function signIn(email, password) {
  session.notice = ''
  const e = email.trim().toLowerCase()
  session.email = e // kept through any follow-up steps (new password, code)
  const c = await getClient()
  handleResult(await c.signIn(e, password), e)
}

export async function completeNewPassword(newPassword) {
  const c = await getClient()
  handleResult(await c.setNewPassword(session.challenge, newPassword), session.email || '')
}

export async function completeMfa(code) {
  const c = await getClient()
  handleResult(await c.submitMfaCode(session.challenge, code.trim()), session.email || '')
}

/** Abandon a half-finished sign-in and go back to the first screen. */
export function cancelChallenge() {
  session.challenge = null
  session.status = 'signed-out'
}

export async function signOut() {
  const access = tokens?.accessToken
  clearLocal()
  session.notice = ''
  session.status = 'signed-out'
  if (access) {
    const c = await getClient()
    await c.signOut(access)
  }
}

/** The session can't continue (refresh failed or the server said 401). */
export function expireSession() {
  clearLocal()
  session.notice = 'Your session expired. Please sign in again.'
  session.status = 'signed-out'
}

async function refreshNow() {
  const refreshToken = tokens?.refreshToken ?? sessionStorage.getItem(REFRESH_KEY)
  if (!refreshToken) {
    expireSession()
    throw new Error('Not signed in')
  }
  refreshing ??= (async () => {
    try {
      const c = await getClient()
      applyTokens({ ...(await c.refresh(refreshToken)), refreshToken })
      return tokens.accessToken
    } catch (err) {
      expireSession()
      throw err
    } finally {
      refreshing = null
    }
  })()
  return refreshing
}

/** A valid access token, refreshing it first if it's about to expire. */
export async function getAccessToken() {
  if (!tokens) return refreshNow()
  if (tokens.expiresAt - SKEW_MS > Date.now()) return tokens.accessToken
  return refreshNow()
}

/** Force a refresh even if the token looks valid (the server rejected it). */
export const forceRefresh = refreshNow

export const requestPasswordReset = async email => (await getClient()).beginReset(email.trim().toLowerCase())
export const confirmPasswordReset = async (email, code, password) =>
  (await getClient()).finishReset(email.trim().toLowerCase(), code.trim(), password)
