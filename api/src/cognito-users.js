import {
  AdminCreateUserCommand, AdminGetUserCommand, ListUsersCommand,
} from '@aws-sdk/client-cognito-identity-provider'

function mapUser(user) {
  const attributes = user?.Attributes ?? user?.UserAttributes ?? []
  const get = name => attributes.find(attribute => attribute.Name === name)?.Value
  return {
    id: user?.Username, subject: get('sub'), email: get('email'),
    enabled: user?.Enabled === true, status: user?.UserStatus,
  }
}

/** Cognito operations are bound server-side to this site's admin pool only. */
export function createCognitoUsers({ client, userPoolId: UserPoolId }) {
  return {
    async get(Username) {
      const user = await client.send(new AdminGetUserCommand({ UserPoolId, Username }))
      return mapUser(user)
    },
    async list({ cursor, limit }) {
      const page = await client.send(new ListUsersCommand({
        UserPoolId, Limit: limit, ...(cursor ? { PaginationToken: cursor } : {}),
      }))
      return { items: (page.Users ?? []).map(mapUser), nextCursor: page.PaginationToken }
    },
    async invite(email) {
      // The existing Crafts pool signs in with email and uses password auth.
      // Cognito generates the temporary password and only emails it to this
      // address. As for the Terraform-provisioned admin, this address is
      // eligible for email recovery. Do not transfer existing aliases.
      await client.send(new AdminCreateUserCommand({
        UserPoolId, Username: email,
        UserAttributes: [{ Name: 'email', Value: email }, { Name: 'email_verified', Value: 'true' }],
        DesiredDeliveryMediums: ['EMAIL'], ForceAliasCreation: false,
      }))
    },
    async resend(email) {
      // AdminCreateUser uses the sign-in identifier for this email-only pool.
      // The caller has just checked its pending account by immutable ID.
      await client.send(new AdminCreateUserCommand({
        UserPoolId, Username: email, MessageAction: 'RESEND', DesiredDeliveryMediums: ['EMAIL'],
      }))
    },
  }
}
