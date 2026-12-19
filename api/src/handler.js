/**
 * Lambda entry point. Wires real AWS clients into the app.
 *
 * Environment (set by Terraform in step 6):
 *   TABLE_NAME              DynamoDB table
 *   SITE_NAME               e.g. "Pillow of Faith Crafts"
 *   SITE_URL                e.g. "https://pillowoffaithcrafts.com" (admin link in emails)
 *   MAIL_FROM               e.g. "Pillow of Faith Crafts <noreply@pillowoffaithcrafts.com>"
 *   DEFAULT_RECIPIENTS      comma-separated, used until the admin saves settings
 *   COGNITO_USER_POOL_ID, COGNITO_CLIENT_ID
 *   ENABLE_ADMIN_USER_MANAGEMENT  optional; only enabled with pool-scoped IAM
 *   ORIGIN_SECRET_PARAM     SSM parameter name holding the CloudFront origin secret
 *   TURNSTILE_SITE_KEY      optional; enables Turnstile together with:
 *   TURNSTILE_SECRET_PARAM  optional SSM parameter name holding the Turnstile secret
 *   SES_CONFIGURATION_SET   optional
 * AWS_REGION is provided by Lambda.
 */
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb'
import { S3Client, GetObjectCommand, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'
import { SESv2Client } from '@aws-sdk/client-sesv2'
import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider'
import { SSMClient, GetParametersCommand } from '@aws-sdk/client-ssm'
import { createApp } from './app.js'
import { createDynamoStore } from './store.js'
import { createSesMailer } from './mailer.js'
import { createVerifier } from './auth.js'
import { createCognitoUsers } from './cognito-users.js'
import { createTurnstileVerifier } from './turnstile.js'

async function loadSecrets(region, names) {
  if (!names.length) return {}
  const ssm = new SSMClient({ region })
  const res = await ssm.send(new GetParametersCommand({ Names: names, WithDecryption: true }))
  if (res.InvalidParameters?.length) {
    throw new Error(`Missing SSM parameters: ${res.InvalidParameters.join(', ')}`)
  }
  return Object.fromEntries((res.Parameters ?? []).map(p => [p.Name, p.Value]))
}

async function fetchJwks(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(5000) })
  if (!res.ok) throw new Error(`JWKS http ${res.status}`)
  return res.json()
}

async function init() {
  const env = process.env
  const region = env.AWS_REGION
  for (const k of ['TABLE_NAME', 'MAIL_FROM', 'COGNITO_USER_POOL_ID', 'COGNITO_CLIENT_ID']) {
    if (!env[k]) throw new Error(`Missing env ${k}`)
  }

  const secretNames = [env.ORIGIN_SECRET_PARAM, env.TURNSTILE_SECRET_PARAM].filter(Boolean)
  const secrets = await loadSecrets(region, secretNames)

  const doc = DynamoDBDocumentClient.from(new DynamoDBClient({ region }), {
    marshallOptions: { removeUndefinedValues: true },
  })
  const siteName = env.SITE_NAME || 'Website'
  const siteUrl = (env.SITE_URL || '').replace(/\/+$/, '')

  const turnstileSecret = env.TURNSTILE_SECRET_PARAM ? secrets[env.TURNSTILE_SECRET_PARAM] : ''
  const turnstileOn = Boolean(env.TURNSTILE_SITE_KEY && turnstileSecret)

  const bucket = env.CRAFTS_MEDIA_BUCKET
  const s3 = bucket ? new S3Client({ region }) : null
  const target = id => ({ Bucket: bucket, Key: 'editor-private/crafts/' + id + '.jpg' })
  const userDirectory = env.ENABLE_ADMIN_USER_MANAGEMENT === 'true' ? createCognitoUsers({
    userPoolId: env.COGNITO_USER_POOL_ID,
    // Do not automatically retry a request that may already have sent email.
    client: new CognitoIdentityProviderClient({ region, maxAttempts: 1 }),
  }) : null
  return createApp({
    userDirectory,
    media: s3 && {
      put: (id, Body) => s3.send(new PutObjectCommand({ ...target(id), Body, ContentType: 'image/jpeg' })),
      remove: id => s3.send(new DeleteObjectCommand(target(id))),
      async read(id) {
        try {
          const { Body } = await s3.send(new GetObjectCommand(target(id)))
          return await Body.transformToByteArray()
        } catch (err) {
          if (err.name === 'NoSuchKey' || err.$metadata?.httpStatusCode === 404) return null
          throw err
        }
      },
    },
    store: createDynamoStore({ doc, tableName: env.TABLE_NAME }),
    mailer: createSesMailer({
      ses: new SESv2Client({ region }),
      from: env.MAIL_FROM,
      siteName,
      adminUrl: siteUrl ? `${siteUrl}/admin` : '',
      configurationSetName: env.SES_CONFIGURATION_SET || undefined,
    }),
    verifyToken: createVerifier({
      region,
      userPoolId: env.COGNITO_USER_POOL_ID,
      clientId: env.COGNITO_CLIENT_ID,
      fetchJwks,
    }),
    verifyTurnstile: turnstileOn ? createTurnstileVerifier({ secret: turnstileSecret }) : null,
    config: {
      originSecret: env.ORIGIN_SECRET_PARAM ? secrets[env.ORIGIN_SECRET_PARAM] : '',
      turnstileSiteKey: env.TURNSTILE_SITE_KEY || null,
      defaultRecipients: (env.DEFAULT_RECIPIENTS || '')
        .split(',').map(s => s.trim().toLowerCase()).filter(Boolean),
    },
  })
}

// Initialized once per Lambda container (cold start), reused across requests.
let appPromise = null

export const handler = async event => {
  if (!appPromise) {
    appPromise = init().catch(err => {
      appPromise = null // retry init on the next request
      throw err
    })
  }
  const app = await appPromise
  return app(event)
}
