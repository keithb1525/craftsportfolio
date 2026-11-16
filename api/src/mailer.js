/**
 * Contact notification email via Amazon SES (v2 API).
 * Plain text only, so visitor input can't inject HTML. The visitor's address
 * goes in Reply-To (already validated), never in From, which keeps SPF/DKIM
 * alignment on your own domain.
 */
import { SendEmailCommand } from '@aws-sdk/client-sesv2'
import { buildContactEmail } from './email.js'

export function createSesMailer({ ses, from, siteName, adminUrl, configurationSetName }) {
  return {
    async sendContactEmail({ to, submission }) {
      const { subject, text } = buildContactEmail({ siteName, adminUrl, submission })
      await ses.send(new SendEmailCommand({
        FromEmailAddress: from,
        Destination: { ToAddresses: to },
        ReplyToAddresses: [submission.email],
        Content: {
          Simple: {
            Subject: { Data: subject, Charset: 'UTF-8' },
            Body: { Text: { Data: text, Charset: 'UTF-8' } },
          },
        },
        ...(configurationSetName ? { ConfigurationSetName: configurationSetName } : {}),
      }))
    },
  }
}
