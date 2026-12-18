/**
 * Minimal Amazon Cognito client for the admin sign-in (no SDK, just fetch).
 *
 * The user pool is invite-only and the app client has no secret, so the browser
 * can sign in directly over HTTPS. Supports: password sign-in, the first-login
 * "choose a new password" step, an optional authenticator-app (TOTP) code,
 * token refresh, and sign-out (which revokes the refresh token).
 *
 * Every sign-in step returns either
 *   { tokens: { accessToken, refreshToken, expiresAt } }   signed in, or
 *   { challenge: { name, session, username } }             another step is needed
 */

export class AuthError extends Error {
  constructor(message, code = '') {
    super(message)
    this.code = code
  }
}

const FRIENDLY = {
  NotAuthorizedException: 'Incorrect email or password.',
  UserNotFoundException: 'Incorrect email or password.',
  UserNotConfirmedException: 'This account is not confirmed yet. Check your email for the invitation.',
  PasswordResetRequiredException: 'Your password needs to be reset. Ask the site owner to send you a new invitation.',
  InvalidPasswordException: 'That password is too weak. Use at least 12 characters with upper case, lower case and a number.',
  CodeMismatchException: 'That code is not correct. Try the latest one from your authenticator app.',
  ExpiredCodeException: 'That code has expired. Try the latest one from your authenticator app.',
  LimitExceededException: 'Too many attempts. Please wait a few minutes and try again.',
  TooManyRequestsException: 'Too many attempts. Please wait a few minutes and try again.',
  TooManyFailedAttemptsException: 'Too many attempts. Please wait a few minutes and try again.',
}

export function createCognito({ region, clientId, fetchImpl = (...a) => fetch(...a), now = () => Date.now() }) {
  if (!region || !clientId) throw new AuthError('Sign-in is not configured for this site.', 'NotConfigured')
  const endpoint = `https://cognito-idp.${region}.amazonaws.com/`

  async function call(target, body) {
    let res
    try {
      res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-amz-json-1.1',
          'X-Amz-Target': `AWSCognitoIdentityProviderService.${target}`,
        },
        body: JSON.stringify(body),
      })
    } catch {
      throw new AuthError("Couldn't reach the sign-in service. Check your connection and try again.", 'Network')
    }
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      const code = String(data.__type ?? '').split('#').pop()
      throw new AuthError(FRIENDLY[code] ?? 'Sign-in failed. Please try again.', code)
    }
    return data
  }

  function toResult(data, username) {
    const r = data.AuthenticationResult
    if (r?.AccessToken) {
      return {
        tokens: {
          accessToken: r.AccessToken,
          refreshToken: r.RefreshToken ?? null, // not returned on refresh
          expiresAt: now() + (r.ExpiresIn ?? 3600) * 1000,
        },
      }
    }
    if (data.ChallengeName) {
      // Pools that sign in by email expect the internal user id on follow-up steps.
      const id = data.ChallengeParameters?.USER_ID_FOR_SRP ?? username
      return { challenge: { name: data.ChallengeName, session: data.Session, username: id } }
    }
    throw new AuthError('Unexpected response from the sign-in service.', 'Unexpected')
  }

  return {
    async beginReset(username) {
      try {
        await call('ForgotPassword', { ClientId: clientId, Username: username })
      } catch (err) {
        // Keep responses for unknown and unverified accounts indistinguishable.
        if (!['UserNotFoundException', 'InvalidParameterException', 'NotAuthorizedException'].includes(err.code)) throw err
      }
    },

    async finishReset(username, code, password) {
      try {
        await call('ConfirmForgotPassword', { ClientId: clientId, Username: username, ConfirmationCode: code, Password: password })
      } catch (err) {
        if (['CodeMismatchException', 'ExpiredCodeException', 'UserNotFoundException'].includes(err.code)) {
          throw new AuthError('That reset code is invalid or expired. Request a new code.', err.code)
        }
        throw err
      }
    },

    async signIn(username, password) {
      const data = await call('InitiateAuth', {
        AuthFlow: 'USER_PASSWORD_AUTH',
        ClientId: clientId,
        AuthParameters: { USERNAME: username, PASSWORD: password },
      })
      return toResult(data, username)
    },

    async respond(challenge, answers) {
      const data = await call('RespondToAuthChallenge', {
        ClientId: clientId,
        ChallengeName: challenge.name,
        Session: challenge.session,
        ChallengeResponses: { USERNAME: challenge.username, ...answers },
      })
      return toResult(data, challenge.username)
    },

    setNewPassword(challenge, newPassword) {
      return this.respond(challenge, { NEW_PASSWORD: newPassword })
    },

    submitMfaCode(challenge, code) {
      return this.respond(challenge, { SOFTWARE_TOKEN_MFA_CODE: code })
    },

    async refresh(refreshToken) {
      const data = await call('InitiateAuth', {
        AuthFlow: 'REFRESH_TOKEN_AUTH',
        ClientId: clientId,
        AuthParameters: { REFRESH_TOKEN: refreshToken },
      })
      return toResult(data, '').tokens
    },

    /** Best effort: revokes the session server-side. Local sign-out always happens anyway. */
    async signOut(accessToken) {
      try {
        await call('GlobalSignOut', { AccessToken: accessToken })
      } catch {
        /* token already expired or revoked */
      }
    },
  }
}
