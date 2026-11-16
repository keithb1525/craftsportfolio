/** Input validation and cleanup for the contact API. */

// Rejects characters that could break out of an email header or address list.
export const EMAIL_RE = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/

const CONTACT_LIMITS = { name: 100, email: 254, subject: 150, message: 5000 }
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v)

/** Single-line text: control characters (incl. CR/LF) become spaces. Prevents header injection. */
export const cleanLine = s =>
  String(s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()

/** Multi-line text: normalize newlines, drop other control characters. */
export const cleanText = s =>
  String(s)
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()

export function validateContact(body) {
  if (!isObj(body)) return { error: 'Invalid request.', fields: [] }

  const value = {}
  const fields = []
  for (const [key, max] of Object.entries(CONTACT_LIMITS)) {
    const raw = typeof body[key] === 'string' ? body[key] : ''
    const v = key === 'message' ? cleanText(raw) : cleanLine(raw)
    if (!v || v.length > max) fields.push(key)
    value[key] = v
  }
  if (!fields.includes('email') && !EMAIL_RE.test(value.email)) fields.push('email')

  return fields.length
    ? { error: 'Please check the highlighted fields.', fields }
    : { value }
}

export function validateSettings(body) {
  if (!isObj(body)) return { error: 'Invalid request.', fields: [] }
  const fields = []

  if (typeof body.open !== 'boolean') fields.push('open')

  let closedMessage = ''
  if (body.closedMessage !== undefined && body.closedMessage !== null) {
    if (typeof body.closedMessage !== 'string') fields.push('closedMessage')
    else closedMessage = cleanText(body.closedMessage)
  }
  if (closedMessage.length > 500) fields.push('closedMessage')

  let recipients = []
  if (!Array.isArray(body.recipients) || body.recipients.some(r => typeof r !== 'string')) {
    fields.push('recipients')
  } else {
    recipients = [...new Set(body.recipients.map(r => r.trim().toLowerCase()).filter(Boolean))]
    if (
      recipients.length < 1 ||
      recipients.length > 10 ||
      recipients.some(r => r.length > 254 || !EMAIL_RE.test(r))
    ) fields.push('recipients')
  }

  return fields.length
    ? { error: 'Please check the highlighted fields.', fields: [...new Set(fields)] }
    : { value: { open: body.open, closedMessage, recipients } }
}
