import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkCrafts } from './smoke-crafts.mjs'

const base = 'https://example.test'
const asset = '/assets/index-current.js'
const html = `<script type="module" src="${asset}"></script>`
const response = (body, type, status = 200) => new Response(body, {
  status, headers: { 'content-type': type },
})
const routes = {
  '/': () => response(html, 'text/html; charset=utf-8'),
  '/admin': () => response(html, 'text/html'),
  [asset]: () => response('const ready = true;', 'application/javascript'),
  '/api/contact/status': () => Response.json({ open: true, closedMessage: '' }),
}
const mock = (overrides = {}) => async url => ({ ...routes, ...overrides })[url.pathname]()

test('accepts the right release, admin route, and healthy API', async () => {
  await checkCrafts(base, html, mock())
})

test('accepts a deliberately closed contact form', async () => {
  await checkCrafts(base, html, mock({
    '/api/contact/status': () => Response.json({ open: false, closedMessage: 'Back soon' }),
  }))
})

test('rejects stale HTML and a missing admin route', async () => {
  await assert.rejects(checkCrafts(base, html, mock({
    '/': () => response(html.replace('current', 'old'), 'text/html'),
  })), /newly built Vue entry/)
  await assert.rejects(checkCrafts(base, html, mock({
    '/admin': () => response('Not found', 'text/html', 404),
  })), /HTTP 404/)
})

test('rejects a missing asset, SPA fallback, API errors, and incorrect JSON', async () => {
  for (const [path, reply, error] of [
    [asset, () => response(html, 'text/html'), /unexpected content type/],
    [asset, () => response('', 'text/javascript'), /Vue entry is empty/],
    ['/api/contact/status', () => response('Unavailable', 'text/plain', 503), /HTTP 503/],
    ['/api/contact/status', () => response(html, 'text/html'), /unexpected content type/],
    ['/api/contact/status', () => Response.json({ message: 'wrong shape' }), /invalid contact status/],
  ]) {
    await assert.rejects(checkCrafts(base, html, mock({ [path]: reply })), error)
  }
})
