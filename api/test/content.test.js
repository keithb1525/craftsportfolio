import test from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../src/app.js'

const sample = Buffer.from([255,216,255,1,2,3,255,217]).toString('base64')
const item = { kind: 'item', slug: 'woven-basket', newItem: true, fields: { title: 'Woven basket', alt: 'A small blue basket' } }
function setup() {
  const photos = new Map()
  let saved
  let failWrite = false
  const app = createApp({
    config: { originSecret: 'local-test-origin' },
    verifyToken: async token => {
      if (token === 'admin') return { sub: 'admin' }
      throw new Error('unauthorized')
    },
    log() {},
    store: {
      getSiteContent: async () => structuredClone(saved),
      putSiteContent: async (next, expected) => {
        if (failWrite || expected !== (saved?.revision ?? 0)) return false
        saved = structuredClone(next)
        return true
      },
    },
    media: {
      put: async (id, bytes) => photos.set(id, bytes),
      remove: async id => photos.delete(id),
      read: async id => photos.get(id),
    },
    mailer: { sendContactEmail: async () => assert.fail('Editor should never send mail') },
  })
  const send = (path, { method = 'GET', admin = false, body, origin = true } = {}) => app({
    requestContext: { http: { method } },
    rawPath: path,
    headers: { ...(origin && { 'x-origin-verify': 'local-test-origin' }),
      ...(admin && { authorization: 'Bearer admin' }), ...(body && { 'content-type': 'application/json' }) },
    body: body && JSON.stringify(body),
  })
  const edit = (body, admin = true) => send('/api/admin/content', { method: 'PUT', admin, body })
  return { send, edit, photos, rejectWrite: () => { failWrite = true } }
}
const data = res => JSON.parse(res.body)

test('non-admin cannot change content or get admin content; origin validation remains intact', async () => {
  const { send, edit } = setup()
  assert.equal((await edit({ ...item, revision: 0 }, false)).statusCode, 401)
  assert.equal((await send('/api/admin/content')).statusCode, 401)
  assert.equal((await send('/api/content', { origin: false })).statusCode, 403)
})
test('photo and item are private until published, and private again immediately after hiding', async () => {
  const { send, edit } = setup()
  const draft = await edit({ ...item, revision: 0, photo: sample })
  assert.equal(draft.statusCode, 200)
  const id = data(draft).items[0].photoId
  assert.deepEqual(data(await send('/api/content')).items, [])
  assert.equal((await send('/api/content/photo/' + id)).statusCode, 404)
  assert.equal((await send('/api/admin/content/photo/' + id)).statusCode, 401)
  assert.equal((await send('/api/admin/content/photo/' + id, { admin: true })).body, sample)
  assert.equal((await edit({ ...item, newItem: false, revision: 1, published: true })).statusCode, 200)
  const res = await send('/api/content/photo/' + id)
  assert.equal(res.body, sample)
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.equal(data(await send('/api/content')).galleryManaged, true)
  assert.equal((await edit({ ...item, newItem: false, revision: 2 })).statusCode, 200)
  assert.equal((await send('/api/content/photo/' + id)).statusCode, 404)
  assert.deepEqual(data(await send('/api/content')).items, [])
})
test('stale edits are rejected and competing replacement does not leave a new photo', async () => {
  const { photos, edit, rejectWrite } = setup()
  const first = data(await edit({ ...item, revision: 0, photo: sample }))
  assert.equal((await edit({ ...item, revision: 0 })).statusCode, 409)
  rejectWrite()
  assert.equal((await edit({ ...item, newItem: false, revision: 1, photo: sample })).statusCode, 409)
  assert.deepEqual([...photos.keys()], [first.items[0].photoId])
})
test('rejects bad types, missing alt text, duplicate links and oversized photos', async () => {
  const { photos, edit } = setup()
  assert.equal((await edit({ ...item, revision: 0, photo: 'YWJjZGVmZ2g=' })).statusCode, 400)
  assert.equal((await edit({ ...item, revision: 0, fields: { title: 'Basket' }, photo: sample })).statusCode, 400)
  assert.equal((await edit({ ...item, revision: 0, photo: 'A'.repeat(1050000) })).statusCode, 400)
  assert.equal(photos.size, 0)
  assert.equal((await edit({ ...item, revision: 0 })).statusCode, 200)
  assert.equal((await edit({ ...item, revision: 1 })).statusCode, 400)
})
test('page edits accept only supported fields and do not replace the showcase', async () => {
  const { edit, send } = setup()
  await edit({ ...item, revision: 0, published: true })
  assert.equal((await edit({ kind: 'page', page: '__proto__', revision: 1 })).statusCode, 400)
  await edit({ kind: 'page', page: 'home', revision: 1, fields: { title: 'Handmade at home', style: '<style>' } })
  const res = data(await send('/api/content'))
  assert.deepEqual(res.pages, { home: { title: 'Handmade at home' } })
  assert.equal(res.items.length, 1)
})
test('deleting a piece deletes the associated photo reference and stored bytes', async () => {
  const { edit, send, photos } = setup()
  const id = data(await edit({ ...item, revision: 0, published: true, photo: sample })).items[0].photoId
  assert.equal((await edit({ ...item, newItem: false, revision: 1, removeItem: true })).statusCode, 200)
  assert.equal(photos.size, 0)
  assert.equal((await send('/api/content/photo/' + id)).statusCode, 404)
})
