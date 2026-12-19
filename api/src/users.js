/** Business rules for the single-role, invite-only admin directory. */
import { createHash } from 'node:crypto'

const USER_ID = /^[a-z0-9._@+\-]{1,128}$/i
const EMAIL = /^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i
const HOUR_MS = 3_600_000
const PAGE_SIZE = 25

function inviteAddress(value) {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/.test(value)) return null
  const email = value.trim().toLowerCase()
  if (email.length > 128 || !EMAIL.test(email)) return null
  const [local] = email.split('@')
  return local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..') ? null : email
}

const noDirectory = 'User management is not enabled on this site.'
const badEmail = 'Enter one valid email address (up to 128 characters).'
const hash = value => createHash('sha256').update(value).digest('hex')

function publicUser(user, currentSubject) {
  const status = !user.enabled ? 'disabled'
    : user.status === 'CONFIRMED' ? 'active'
    : user.status === 'FORCE_CHANGE_PASSWORD' ? 'invited'
    : user.status === 'RESET_REQUIRED' ? 'reset-required'
    : 'unavailable'
  return {
    id: user.id,
    email: user.email || null,
    role: 'admin',
    status,
    isCurrent: user.subject === currentSubject,
    canResend: status === 'invited' && !!inviteAddress(user.email) && user.subject !== currentSubject,
  }
}

export function createUsers({ directory, store, now, log, json, parseJsonBody, methodNotAllowed }) {
  async function checkActor(admin) {
    if (!USER_ID.test(admin.subject ?? '')) return false
    try {
      const actor = await directory.get(admin.subject)
      return actor?.enabled === true && actor.subject === admin.subject && actor.status === 'CONFIRMED'
    } catch (err) {
      if (err.name === 'UserNotFoundException') return false
      throw err
    }
  }

  // These counters limit the invitation volume for this site's entire pool and
  // any individual destination (including resends) without storing the email.
  async function allowEmail(email) {
    const t = now()
    const hour = Math.floor(t / HOUR_MS)
    const ttl = Math.floor(t / 1000) + 7200
    const target = await store.hitRateLimit('RATE#ADMIN_INVITE#DEST#' + hash(email), hour, ttl)
    if (target > 2) return false
    return (await store.hitRateLimit('RATE#ADMIN_INVITE#GLOBAL', hour, ttl)) <= 10
  }

  return async (event, ctx, admin, { method, resendId }) => {
    if (resendId === null ? !['GET', 'POST'].includes(method) : method !== 'POST') {
      return methodNotAllowed(resendId === null ? 'GET, POST' : 'POST')
    }
    if (!directory) return json(503, { error: noDirectory })

    try {
      // Verify the signed token in the outer router, then check the actual
      // account here. A disabled/deleted account cannot manage users with an
      // otherwise-valid old JWT. No changes to authorization for other paths.
      if (!(await checkActor(admin))) return json(403, { error: 'An active admin account is required.' })

      if (method === 'GET') {
        const cursor = event.queryStringParameters?.cursor
        if (cursor !== undefined && (typeof cursor !== 'string' || !/^\S{1,4096}$/.test(cursor))) {
          return json(400, { error: 'Invalid page token. Refresh the user list.' })
        }
        const page = await directory.list({ cursor, limit: PAGE_SIZE })
        return json(200, { items: page.items.map(user => publicUser(user, admin.subject)), nextCursor: page.nextCursor ?? null })
      }

      const parsed = parseJsonBody(event)
      if (parsed.response) return parsed.response
      const payload = parsed.body
      const email = inviteAddress(payload?.email)
      if (!email || !payload || Array.isArray(payload) || Object.keys(payload).some(key => key !== 'email')) {
        return json(400, { error: badEmail, fields: ['email'] })
      }

      let resendAddress
      if (resendId !== null) {
        if (!USER_ID.test(resendId) || resendId === admin.subject) {
          return json(400, { error: 'Select a different pending invitation.' })
        }
        const target = await directory.get(resendId)
        if (!target || target.id !== resendId) return json(404, { error: 'That invitation no longer exists.' })
        if (!target.enabled || target.status !== 'FORCE_CHANGE_PASSWORD' || target.subject === admin.subject
          || inviteAddress(target.email) !== email) {
          return json(409, { error: 'That matching invitation is no longer pending. Refresh the user list.' })
        }
        resendAddress = target.email
      }

      if (!(await allowEmail(email))) return json(429, { error: 'Invitation limit reached. Try again next hour.' })

      if (resendId === null) {
        await directory.invite(email)
      } else {
        await directory.resend(resendAddress)
      }
      log('info', resendId === null ? 'admin_user_invited' : 'admin_user_invite_resent', {
        reqId: ctx.reqId, by: admin.subject, destinationHash: hash(email),
      })
      return json(resendId === null ? 201 : 200, { invitationRequested: true })
    } catch (err) {
      // AWS messages can contain private mailbox addresses or account data.
      // Return only user-facing descriptions; keep the service error code.
      const reason = err?.name
      log('warn', 'admin_user_directory_error', { reqId: ctx.reqId, reason })
      if (['UsernameExistsException', 'AliasExistsException'].includes(reason)) {
        return json(409, { error: 'An account already exists for that email. Use Resend invitation if it is still pending.' })
      }
      if (reason === 'UserNotFoundException') return json(404, { error: 'That invitation no longer exists.' })
      if (reason === 'InvalidParameterException') {
        return json(400, { error: method === 'GET' ? 'Invalid page token. Refresh the user list.'
          : 'Cognito rejected the invitation request. Check the address or refresh the user list.' })
      }
      if (['TooManyRequestsException', 'LimitExceededException', 'ThrottlingException', 'ProvisionedThroughputExceededException'].includes(reason)) {
        return json(429, { error: 'Invitation service is busy. Please wait and try again.' })
      }
      if (reason === 'CodeDeliveryFailureException') {
        return json(502, { error: 'Cognito could not deliver the invitation. Refresh the list before trying again.' })
      }
      return json(503, { error: 'The user directory is unavailable. Refresh the list before trying again.' })
    }
  }
}
