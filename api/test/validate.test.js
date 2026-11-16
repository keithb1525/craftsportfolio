import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateContact, validateSettings, cleanLine } from '../src/validate.js'

const good = { name: 'Ada', email: 'ada@example.com', subject: 'Hello', message: 'Hi there' }

test('accepts a valid contact message', () => {
  assert.deepEqual(validateContact(good).value, good)
})

test('rejects missing, too long, and non-string fields', () => {
  const r = validateContact({ ...good, name: '', subject: 'x'.repeat(151), message: 42 })
  assert.deepEqual(r.fields.sort(), ['message', 'name', 'subject'])
})

test('rejects bad emails, including header-injection attempts', () => {
  for (const email of ['nope', 'a@b', 'a b@c.com', 'a@b.com,evil@x.com', '<a@b.com>']) {
    assert.deepEqual(validateContact({ ...good, email }).fields, ['email'], email)
  }
})

test('strips CR/LF from single-line fields', () => {
  const r = validateContact({ ...good, subject: 'Hi\r\nBcc: evil@x.com' })
  assert.equal(r.value.subject, 'Hi Bcc: evil@x.com')
  assert.equal(cleanLine('a\u0000b\tc'), 'a b c')
})

test('keeps newlines in the message but normalizes them', () => {
  assert.equal(validateContact({ ...good, message: 'line1\r\nline2\u0007' }).value.message, 'line1\nline2')
})

test('rejects non-object bodies', () => {
  for (const b of [null, [], 'x', 1]) assert.ok(validateContact(b).error)
})

test('settings: valid input is normalized', () => {
  const r = validateSettings({ open: false, closedMessage: ' Back soon ', recipients: ['A@x.com', 'a@x.com', ' b@y.org '] })
  assert.deepEqual(r.value, { open: false, closedMessage: 'Back soon', recipients: ['a@x.com', 'b@y.org'] })
})

test('settings: invalid input is rejected', () => {
  assert.deepEqual(validateSettings({ open: 'yes', recipients: [] }).fields.sort(), ['open', 'recipients'])
  assert.deepEqual(validateSettings({ open: true, recipients: ['bad'] }).fields, ['recipients'])
  assert.deepEqual(validateSettings({ open: true, recipients: ['a@x.com'], closedMessage: 'x'.repeat(501) }).fields, ['closedMessage'])
  assert.deepEqual(
    validateSettings({ open: true, recipients: Array.from({ length: 11 }, (_, i) => `u${i}@x.com`) }).fields,
    ['recipients'],
  )
})
