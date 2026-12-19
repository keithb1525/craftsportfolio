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

const pageEdit = (page, revision, fields, extras) => ({ kind: 'page', page, revision, fields, ...extras })

test('admin can publish ordered FAQ entries and intentionally clear the list', async () => {
  const { edit, send } = setup()
  const items = [
    { question: '  Where can I send an idea? ', answer: 'Use our contact form.\nInclude details.' },
    { question: 'Can I ask about a piece?', answer: 'Yes. Open the item and follow the inquiry link.', internal: 'Discard this' },
  ]
  assert.equal((await edit(pageEdit('faq', 0, { items }), false)).statusCode, 401)
  assert.equal((await edit(pageEdit('faq', 0, { title: 'Questions', items }))).statusCode, 200)
  const faq = (await send('/api/content')).body
  assert.deepEqual(JSON.parse(faq).pages.faq, {
    title: 'Questions',
    items: [
      { question: 'Where can I send an idea?', answer: 'Use our contact form.\nInclude details.' },
      { question: items[1].question, answer: items[1].answer },
    ],
  })
  const saved = await edit(pageEdit('faq', 1, { title: 'Frequently Asked Questions' }))
  assert.equal(data(saved).pages.faq.items.length, 2)
  assert.equal((await edit(pageEdit('faq', 2, { items: [] }))).statusCode, 200)
  assert.deepEqual(data(await send('/api/content')).pages.faq.items, [])
})

test('nested content rejects invalid, empty, and over-limit FAQ and About entries', async () => {
  const { edit, send } = setup()
  const invalid = [
    ['faq', { items: null }],
    ['faq', { items: [null] }],
    ['faq', { items: [{ question: 'x', answer: '' }] }],
    ['faq', { items: [{ question: 'x'.repeat(181), answer: 'y' }] }],
    ['faq', { items: [{ question: 'x', answer: 'y'.repeat(1601) }] }],
    ['faq', { items: Array.from({ length: 21 }, () => ({ question: 'x', answer: 'y' })) }],
    ['about', { processSteps: [{ title: 'Step', description: '  ' }] }],
    ['about', { materials: [12] }],
    ['about', { materials: ['a'.repeat(81)] }],
    ['about', { materials: Array.from({ length: 31 }, () => 'a') }],
  ]
  for (const [page, fields] of invalid) {
    const res = await edit(pageEdit(page, 0, fields))
    assert.equal(res.statusCode, 400, JSON.stringify([res.statusCode, page]))
  }
  assert.equal(data(await send('/api/admin/content', { admin: true })).revision, 0)
  const result = await edit(pageEdit('about', 0, {
    storyHeading: ' The studio ', materials: [' Cotton ', 'Wood'],
    processSteps: [{ title: 'Sketch', description: 'Draw the layout', extra: 'not public' }],
  }))
  assert.equal(result.statusCode, 200)
  assert.deepEqual(data(await send('/api/content')).pages.about, {
    storyHeading: 'The studio', materials: ['Cotton', 'Wood'],
    processSteps: [{ title: 'Sketch', description: 'Draw the layout' }],
  })
})

test('editable site labels accept HTTPS social links and do not allow executable or credentialed URLs', async () => {
  const { edit, send } = setup()
  for (const instagram of ['javascript:alert(1)', 'http://example.test/', 'https://name:pass@example.test/', 'https://example.test/\u0000path', 'https:example.test']) {
    assert.equal((await edit(pageEdit('site', 0, { instagram }))).statusCode, 400)
  }
  assert.equal((await edit(pageEdit('site', 0, {
    name: 'Craft Studio', instagram: ' HTTPS://example.test/portfolio ', navFaq: 'Questions',
    photoId: '00000000-0000-0000-0000-000000000000', navigationHtml: '<nav>',
  }))).statusCode, 200)
  assert.deepEqual(data(await send('/api/content')).pages.site, {
    name: 'Craft Studio', instagram: 'HTTPS://example.test/portfolio', navFaq: 'Questions',
  })
})

test('page photo is public only by committed reference, survives text edits, and is cleaned up on replace and remove', async () => {
  const { edit, send, photos } = setup()
  assert.equal((await edit(pageEdit('showcase', 0, { title: 'Showcase' }, { photo: sample }))).statusCode, 400)
  assert.equal((await edit(pageEdit('home', 0, { title: 'Hello' }, { photo: sample }))).statusCode, 400)
  assert.equal((await edit(pageEdit('home', 0, { title: 'Hello', photoAlt: 'A colorful craft' }, { photo: 'a' }))).statusCode, 400)
  assert.equal(photos.size, 0)
  const result = await edit(pageEdit('home', 0, { title: 'Hello', photoAlt: 'A colorful craft' }, { photo: sample }))
  assert.equal(result.statusCode, 200)
  const id = data(result).pages.home.photoId
  assert.match(id, /^[a-f0-9-]{36}$/)
  const photo = await send('/api/content/photo/' + id)
  assert.equal(photo.statusCode, 200)
  assert.equal(photo.headers['content-type'], 'image/jpeg')
  assert.equal(photo.body, sample)
  assert.equal((await send('/api/admin/content/photo/' + id)).statusCode, 401)
  assert.equal((await send('/api/admin/content/photo/' + id, { admin: true })).body, sample)
  const publicPage = data(await send('/api/content')).pages.home
  assert.deepEqual(publicPage, { title: 'Hello', photoAlt: 'A colorful craft', photoId: id })
  const textEdit = await edit(pageEdit('home', 1, { title: 'Hello again' }))
  assert.deepEqual(data(textEdit).pages.home, { title: 'Hello again', photoAlt: 'A colorful craft', photoId: id })
  const next = await edit(pageEdit('home', 2, { title: 'A new photo', photoAlt: 'A replacement craft' }, { photo: sample }))
  const nextId = data(next).pages.home.photoId
  assert.notEqual(nextId, id)
  assert.equal(photos.has(id), false)
  assert.equal((await send('/api/content/photo/' + id)).statusCode, 404)
  assert.equal((await send('/api/content/photo/' + nextId)).body, sample)
  assert.equal((await edit(pageEdit('home', 3, { title: 'No photo' }, { removePhoto: true }))).statusCode, 200)
  assert.deepEqual(data(await send('/api/content')).pages.home, { title: 'No photo' })
  assert.equal(photos.size, 0)
  assert.equal((await send('/api/content/photo/' + nextId)).statusCode, 404)
})

test('a competing page photo edit cleans up its upload and preserves the current photo', async () => {
  const { edit, send, photos, rejectWrite } = setup()
  const first = await edit(pageEdit('faq', 0, { photoAlt: 'First header' }, { photo: sample }))
  assert.equal(first.statusCode, 200)
  const id = data(first).pages.faq.photoId
  rejectWrite()
  assert.equal((await edit(pageEdit('faq', 1, { photoAlt: 'Second header' }, { photo: sample }))).statusCode, 409)
  assert.deepEqual([...photos.keys()], [id])
  assert.equal((await send('/api/content/photo/' + id)).body, sample)
})

test('medium and dimensions authored on a published item reach the public detail page', async () => {
  const { send, edit } = setup()
  const payload = { ...item, revision: 0, published: true,
    fields: { ...item.fields, medium: 'Hand-dyed cotton', dimensions: '18 × 18 in' } }
  assert.equal((await edit(payload)).statusCode, 200)
  const [published] = data(await send('/api/content')).items
  assert.equal(published.medium, 'Hand-dyed cotton')
  assert.equal(published.dimensions, '18 × 18 in')
  assert.equal((await edit({ ...payload, revision: 1, newItem: false, fields: { ...payload.fields, medium: 'x'.repeat(81) } })).statusCode, 400)
})
