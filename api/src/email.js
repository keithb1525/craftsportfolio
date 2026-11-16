/** Builds the plain-text notification email for a contact submission. */
export function buildContactEmail({ siteName, adminUrl, submission: s }) {
  const subject = `[${siteName}] ${s.subject}`.slice(0, 200)
  const text = [
    `New message from the contact form on ${siteName}`,
    '',
    `Name:     ${s.name}`,
    `Email:    ${s.email}`,
    `Subject:  ${s.subject}`,
    `Received: ${s.createdAt}`,
    '',
    s.message,
    '',
    '---',
    `Reply to this email to respond to ${s.name} directly.`,
    adminUrl ? `Manage messages: ${adminUrl}` : '',
  ].join('\n').trimEnd() + '\n'
  return { subject, text }
}
