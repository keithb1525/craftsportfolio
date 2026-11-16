/**
 * Cognito access-token verification using only node:crypto (no dependencies).
 *
 * Checks: RS256 signature against the user pool's JWKS, issuer, token_use=access,
 * client_id, and expiry. The pool is invite-only (self sign-up disabled in
 * Terraform), so any valid user of this pool + app client is an admin.
 */
import { createPublicKey, verify } from 'node:crypto'

const JWKS_REFRESH_MS = 60_000
const CLOCK_SKEW_S = 60

export function createVerifier({ region, userPoolId, clientId, fetchJwks, now = () => Date.now() }) {
  if (!region || !userPoolId || !clientId) throw new Error('Cognito verifier is not configured')
  const issuer = `https://cognito-idp.${region}.amazonaws.com/${userPoolId}`

  let keys = null
  let fetchedAt = 0

  async function getKey(kid) {
    const stale = !keys || (!keys.has(kid) && now() - fetchedAt > JWKS_REFRESH_MS)
    if (stale) {
      const jwks = await fetchJwks(`${issuer}/.well-known/jwks.json`)
      keys = new Map(
        (jwks?.keys ?? [])
          .filter(k => k.kty === 'RSA' && k.kid)
          .map(k => [k.kid, createPublicKey({ key: k, format: 'jwk' })]),
      )
      fetchedAt = now()
    }
    return keys.get(kid)
  }

  return async function verifyToken(token) {
    const parts = String(token).split('.')
    if (parts.length !== 3) throw new Error('malformed token')
    const [h, p, s] = parts

    let header, payload
    try {
      header = JSON.parse(Buffer.from(h, 'base64url').toString('utf8'))
      payload = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'))
    } catch {
      throw new Error('malformed token')
    }
    if (header.alg !== 'RS256') throw new Error('unsupported alg')

    const key = await getKey(header.kid)
    if (!key) throw new Error('unknown key')

    const ok = verify('sha256', Buffer.from(`${h}.${p}`), key, Buffer.from(s, 'base64url'))
    if (!ok) throw new Error('bad signature')

    const nowS = Math.floor(now() / 1000)
    if (payload.iss !== issuer) throw new Error('bad issuer')
    if (payload.token_use !== 'access') throw new Error('not an access token')
    if (payload.client_id !== clientId) throw new Error('bad client')
    if (typeof payload.exp !== 'number' || payload.exp + CLOCK_SKEW_S < nowS) throw new Error('expired')
    if (typeof payload.nbf === 'number' && payload.nbf - CLOCK_SKEW_S > nowS) throw new Error('not yet valid')

    return payload
  }
}
