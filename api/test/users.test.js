import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../src/app.js'
import { fakeStore, fakeMailer, event } from '../testing/fakes.js'

const ACTOR = { subject: 'owner-uuid', id: 'owner-uuid', email: 'owner@example.com', enabled: true, status: 'CONFIRMED' }
const PENDING = { subject: 'pending-uuid', id: 'pending-uuid', email: 'pending@example.com', enabled: true, status: 'FORCE_CHANGE_PASSWORD' }
const DISABLED = { subject: 'disabled-uuid', id: 'disabled-uuid', email: 'disabled@example.com', enabled: false, status: 'CONFIRMED' }
const AUTH = { authorization: 'Bearer valid-owner' }
const USERS = '/api/admin/users'
const read = response => JSON.parse(response.body)
const awsError = name => Object.assign(new Error('private AWS reason for part@example.com'), { name })

function setup({ actor = ACTOR, target = PENDING, active = true, faults = {}, current = '2026-12-18T15:00:00Z' } = {}) {
  const calls = [], logs = []
  const store = fakeStore()
  const directory = {
    async get(id) {
      calls.push(['get', id])
      if (faults.get) throw faults.get
      if (id === ACTOR.subject) return actor
      if (id === 'disabled-uuid') return DISABLED
      if (id === PENDING.id) return target
      throw awsError('UserNotFoundException')
    },
    async list(options) {
      calls.push(['list', options])
      if (faults.list) throw faults.list
      return { items: [{ ...ACTOR, secret: 'not an output field' }, PENDING, DISABLED], nextCursor: 'more+users==' }
    },
    async invite(email) { calls.push(['invite', email]); if (faults.invite) throw faults.invite },
    async resend(id) { calls.push(['resend', id]); if (faults.resend) throw faults.resend },
  }
  const app = createApp({
    store, mailer: fakeMailer(), userDirectory: active ? directory : null, config: { originSecret: 'cloud-only' },
    verifyToken: async token => {
      if (token !== 'valid-owner') throw new Error('invalid')
      return { username: ACTOR.id, sub: ACTOR.subject }
    },
    now: () => Date.parse(current),
    log: (...fields) => logs.push(fields),
  })
  const origin = { 'x-origin-verify': 'cloud-only' }
  const invoke = (method, path = USERS, { headers = AUTH, body, query } = {}) =>
    app(event(method, path, { body, headers: { ...origin, ...headers }, query }))
  return { app, invoke, calls, logs, store }
}

test('users endpoints require CloudFront and a valid admin token before touching Cognito', async () => {
  const { app, invoke, calls } = setup()
  for (const [method, path] of [['GET', USERS], ['POST', USERS], ['POST', USERS + '/pending-uuid/resend']]) {
    assert.equal((await app(event(method, path, { headers: AUTH }))).statusCode, 403)
    assert.equal((await invoke(method, path, { headers: {} })).statusCode, 401)
    assert.equal((await invoke(method, path, { headers: { authorization: 'Bearer invalid' } })).statusCode, 401)
  }
  assert.deepEqual(calls, [])
})

test('feature is disabled when not configured, and no delete or patch route is exposed', async () => {
  const { invoke, calls } = setup({ active: false })
  const result = await invoke('GET')
  assert.equal(result.statusCode, 503)
  assert.match(read(result).error, /not enabled/)
  assert.equal((await invoke('DELETE')).statusCode, 405)
  assert.equal((await invoke('PATCH', USERS + '/pending-uuid')).statusCode, 404)
  assert.deepEqual(calls, [])
})

test('rejects stale, disabled, pending, or wrong subject identities', async () => {
  for (const actor of [null, { ...ACTOR, enabled: false }, { ...ACTOR, status: 'FORCE_CHANGE_PASSWORD' }, { ...ACTOR, subject: 'wrong' }]) {
    const { invoke, calls } = setup({ actor })
    assert.equal((await invoke('GET')).statusCode, 403)
    assert.equal((await invoke('POST', USERS, { body: { email: 'new@example.com' } })).statusCode, 403)
    assert.ok(calls.every(([fn]) => fn === 'get'))
  }
})

test('lists minimal single-role identities and forwards a bounded page cursor', async () => {
  const { invoke, calls } = setup()
  const response = await invoke('GET', USERS, { query: { cursor: 'start+here==' } })
  assert.equal(response.statusCode, 200)
  assert.equal(response.headers['cache-control'], 'no-store')
  assert.deepEqual(read(response), {
    items: [
      { id: ACTOR.id, email: ACTOR.email, role: 'admin', status: 'active', isCurrent: true, canResend: false },
      { id: PENDING.id, email: PENDING.email, role: 'admin', status: 'invited', isCurrent: false, canResend: true },
      { id: DISABLED.id, email: DISABLED.email, role: 'admin', status: 'disabled', isCurrent: false, canResend: false },
    ],
    nextCursor: 'more+users==',
  })
  assert.deepEqual(calls, [['get', ACTOR.subject], ['list', { cursor: 'start+here==', limit: 25 }]])
})

test('rejects malformed cursor and multiple or injected invite recipients', async () => {
  const { invoke, calls } = setup()
  assert.equal((await invoke('GET', USERS, { query: { cursor: ' spaces ' } })).statusCode, 400)
  for (const body of [
    { email: 'a@example.com\r\nb@example.com' }, { email: 'a@example.com,b@example.com' },
    { email: 'a@example.com;b@example.com' }, { email: ['a@example.com'] }, { email: 'a@example.com', role: 'owner' },
    { email: 'new..admin@example.com' }, { email: 'a'.repeat(65) + '@example.com' }, { email: 'bad domain@example .com' },
  ]) {
    assert.equal((await invoke('POST', USERS, { body })).statusCode, 400)
  }
  assert.ok(calls.every(([fn]) => fn === 'get'))
})

test('invites only the normalized address and writes a PII-minimized audit log', async () => {
  const { invoke, calls, logs } = setup()
  const r = await invoke('POST', USERS, { body: { email: '  New.Admin+Test@Example.COM  ' } })
  assert.equal(r.statusCode, 201)
  assert.deepEqual(read(r), { invitationRequested: true })
  assert.deepEqual(calls, [['get', ACTOR.subject], ['invite', 'new.admin+test@example.com']])
  assert.ok(logs.some(([level, message, meta]) =>
    level === 'info' && message === 'admin_user_invited' && meta.by === ACTOR.subject && /^[a-f0-9]{64}$/.test(meta.destinationHash),
  ))
  assert.ok(!JSON.stringify(logs).includes('@'))
})

test('resends only for the same email and an enabled pending invitation, never the current account', async () => {
  const path = USERS + '/pending-uuid/resend'
  const { invoke, calls } = setup()
  assert.equal((await invoke('POST', path, { body: { email: 'wrong@example.com' } })).statusCode, 409)
  assert.equal((await invoke('POST', USERS + '/owner-uuid/resend', { body: { email: ACTOR.email } })).statusCode, 400)
  assert.equal((await invoke('POST', USERS + '/disabled-uuid/resend', { body: { email: DISABLED.email } })).statusCode, 409)
  assert.equal((await invoke('POST', USERS + '/absent/resend', { body: { email: PENDING.email } })).statusCode, 404)
  const { invoke: activeTarget, calls: activeCalls } = setup({ target: { ...PENDING, status: 'CONFIRMED' } })
  assert.equal((await activeTarget('POST', path, { body: { email: PENDING.email } })).statusCode, 409)
  assert.ok(!activeCalls.some(([fn]) => fn === 'resend'))
  assert.ok(!calls.some(([fn]) => fn === 'resend'))
  const r = await invoke('POST', path, { body: { email: PENDING.email } })
  assert.equal(r.statusCode, 200)
  assert.deepEqual(calls.at(-1), ['resend', PENDING.email])
})

test('caps invitation and resend attempts together per address and per pool', async () => {
  const { invoke, calls } = setup()
  await invoke('POST', USERS, { body: { email: PENDING.email } })
  assert.equal((await invoke('POST', USERS + '/pending-uuid/resend', { body: { email: PENDING.email } })).statusCode, 200)
  assert.equal((await invoke('POST', USERS, { body: { email: PENDING.email.toUpperCase() } })).statusCode, 429)
  for (let i = 0; i < 8; i++) {
    assert.equal((await invoke('POST', USERS, { body: { email: `admin${i}@example.com` } })).statusCode, 201)
  }
  assert.equal((await invoke('POST', USERS, { body: { email: 'overflow@example.com' } })).statusCode, 429)
  assert.equal(calls.filter(([fn]) => fn === 'invite' || fn === 'resend').length, 10)
})

test('maps Cognito errors without logging or returning provider details', async () => {
  for (const [name, status] of [['UsernameExistsException', 409], ['AliasExistsException', 409],
    ['CodeDeliveryFailureException', 502], ['TooManyRequestsException', 429], ['AccessDeniedException', 503]]) {
    const { invoke, logs } = setup({ faults: { invite: awsError(name) } })
    const r = await invoke('POST', USERS, { body: { email: 'valid@example.com' } })
    assert.equal(r.statusCode, status)
    assert.ok(!JSON.stringify([r, logs]).includes('part@example.com'))
    assert.ok(logs.some(([, msg, data]) => msg === 'admin_user_directory_error' && data.reason === name))
  }
})
