import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync, createSign } from 'node:crypto'
import { createVerifier } from '../src/auth.js'

const region = 'us-east-1'
const userPoolId = 'us-east-1_TEST'
const clientId = 'client123'
const iss = `https://cognito-idp.${region}.amazonaws.com/${userPoolId}`
const NOW = 1_800_000_000_000

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const other = generateKeyPairSync('rsa', { modulusLength: 2048 })
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' }

function sign(payload, { key = privateKey, kid = 'k1', alg = 'RS256' } = {}) {
  const h = Buffer.from(JSON.stringify({ alg, kid })).toString('base64url')
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const s = createSign('RSA-SHA256').update(`${h}.${p}`).sign(key).toString('base64url')
  return `${h}.${p}.${s}`
}

const claims = (over = {}) => ({
  iss, client_id: clientId, token_use: 'access', sub: 'u-1', username: 'keith',
  exp: NOW / 1000 + 3600, ...over,
})

function verifier() {
  let fetches = 0
  const v = createVerifier({
    region, userPoolId, clientId, now: () => NOW,
    fetchJwks: async url => { fetches++; assert.equal(url, `${iss}/.well-known/jwks.json`); return { keys: [jwk] } },
  })
  return { v, fetches: () => fetches }
}

test('accepts a valid access token and caches the JWKS', async () => {
  const { v, fetches } = verifier()
  assert.equal((await v(sign(claims()))).username, 'keith')
  await v(sign(claims()))
  assert.equal(fetches(), 1)
})

test('rejects tampered, wrong-key, and malformed tokens', async () => {
  const { v } = verifier()
  const t = sign(claims())
  const [h, , s] = t.split('.')
  const forged = `${h}.${Buffer.from(JSON.stringify(claims({ username: 'evil' }))).toString('base64url')}.${s}`
  await assert.rejects(v(forged), /bad signature/)
  await assert.rejects(v(sign(claims(), { key: other.privateKey })), /bad signature/)
  await assert.rejects(v(sign(claims(), { kid: 'nope' })), /unknown key/)
  await assert.rejects(v(sign(claims(), { alg: 'HS256' })), /unsupported alg/)
  await assert.rejects(v('not.a.jwt.at.all'), /malformed/)
  await assert.rejects(v('a.b.c'), /malformed/)
})

test('rejects wrong issuer, client, token type, and expired tokens', async () => {
  const { v } = verifier()
  await assert.rejects(v(sign(claims({ iss: 'https://evil' }))), /issuer/)
  await assert.rejects(v(sign(claims({ client_id: 'other' }))), /client/)
  await assert.rejects(v(sign(claims({ token_use: 'id' }))), /access token/)
  await assert.rejects(v(sign(claims({ exp: NOW / 1000 - 120 }))), /expired/)
})
