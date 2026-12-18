import { randomUUID } from 'node:crypto'

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const PHOTO = /^[a-f0-9-]{36}$/
const EMPTY = { revision: 0, pages: {}, items: [], galleryManaged: false }
const MAX_PHOTO = 768 * 1024
const FIELDS = {
  home: { title: 120, tagline: 250, aboutHeading: 120, bio: 2400, contactHeading: 120, contactSubtext: 400 },
  showcase: { title: 120, intro: 500 },
  about: { title: 120, intro: 500, story: 3200 },
  faq: { title: 120, intro: 500 },
  contact: { heading: 120, subtext: 500 },
}
const LIMITS = { title: 120, type: 80, description: 1300, price: 40, availability: 60, alt: 160 }

function bounded(value, max) {
  if (typeof value !== 'string' || value.length > max) throw new Error('Please check the text lengths.')
  return value.trim()
}

export function createContent({ store, media, json, log }) {
  const get = async () => (await store.getSiteContent()) ?? EMPTY
  async function remove(id) {
    try { if (media && PHOTO.test(id ?? '')) await media.remove(id) }
    catch { log('warn', 'editor_photo_cleanup_failed') }
  }

  async function save(event) {
    const type = event.headers?.['content-type'] ?? ''
    if (!/^application\/json\b/i.test(type)) return json(415, { error: 'Expected JSON.' })
    const raw = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body ?? ''
    if (Buffer.byteLength(raw) > 1100 * 1024) return json(413, { error: 'Photo or content is too large.' })
    let input
    try { input = JSON.parse(raw) } catch { return json(400, { error: 'Invalid JSON.' }) }
    if (!input || !Number.isSafeInteger(input.revision) || input.revision < 0) {
      return json(400, { error: 'Missing revision. Reload the editor and try again.' })
    }

    const current = await get()
    const conflict = () => json(409, { error: 'Another edit was saved first. Reload before editing again.' })
    if (input.revision !== current.revision) return conflict()
    const next = structuredClone(current)
    let added, replaced, bytes
    try {
      if (input.kind === 'page') {
        if (!Object.hasOwn(FIELDS, input.page)) throw new Error('Unknown page.')
        next.pages[input.page] = Object.fromEntries(Object.entries(FIELDS[input.page]).flatMap(([key, max]) => {
          const value = bounded(input.fields?.[key] ?? '', max)
          return value ? [[key, value]] : []
        }))
      } else if (input.kind === 'item') {
        const slug = bounded(input.slug, 65)
        if (!SLUG.test(slug)) throw new Error('Use letters, numbers and hyphens for the item link.')
        const index = next.items.findIndex(item => item.slug === slug)
        const old = next.items[index]
        if (input.newItem && old) throw new Error('An item already uses that link.')
        if (!input.newItem && !old) throw new Error('That item does not exist.')
        if (input.removeItem === true) {
          next.items.splice(index, 1)
          replaced = old.photoId
        } else {
          const text = Object.fromEntries(Object.entries(LIMITS).map(([key, max]) => [key, bounded(input.fields?.[key] ?? '', max)]))
          if (!text.title) throw new Error('Give the item a title.')
          let photoId = old?.photoId ?? null
          if (input.photo != null) {
            if (!media) return json(503, { error: 'Photo storage is not ready.' })
            if (typeof input.photo !== 'string' || input.photo.length > Math.ceil(MAX_PHOTO / 3) * 4 ||
                !/^[A-Za-z0-9+/]+={0,2}$/.test(input.photo)) throw new Error('Choose a supported photo under the size limit.')
            bytes = Buffer.from(input.photo, 'base64')
            if (bytes.length < 8 || bytes.length > MAX_PHOTO || bytes[0] !== 255 || bytes[1] !== 216 ||
                bytes[2] !== 255 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) throw new Error('Choose a valid JPEG photo.')
            replaced = photoId
            added = photoId = randomUUID()
          } else if (input.removePhoto === true) {
            replaced = photoId
            photoId = null
          }
          if (photoId && !text.alt) throw new Error('Add a short description of the photo for visitors who can’t see it.')
          const item = { slug, ...text, photoId, published: input.published === true }
          if (index < 0) next.items.unshift(item)
          else next.items[index] = item
          if (item.published) next.galleryManaged = true
        }
      } else {
        throw new Error('Unknown edit.')
      }
      if (next.items.length > 32 || Buffer.byteLength(JSON.stringify(next)) > 180 * 1024) {
        throw new Error('The showcase is full. Remove an unused item before adding another.')
      }
    } catch (err) {
      return json(400, { error: err.message })
    }
    next.revision++
    if (added) await media.put(added, bytes)
    if (!(await store.putSiteContent(next, current.revision))) {
      await remove(added)
      return conflict()
    }
    await remove(replaced)
    return json(200, next)
  }

  async function photo(id, admin) {
    if (!media || !PHOTO.test(id)) return json(404, { error: 'Photo not found.' })
    if (!(await get()).items.some(item => item.photoId === id && (admin || item.published))) {
      return json(404, { error: 'Photo not found.' })
    }
    const body = await media.read(id)
    if (!body) return json(404, { error: 'Photo not found.' })
    return {
      statusCode: 200,
      headers: { 'cache-control': 'no-store', 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff' },
      isBase64Encoded: true, body: Buffer.from(body).toString('base64'),
    }
  }

  async function publicContent() {
    const { pages, items, galleryManaged } = await get()
    return json(200, { pages, galleryManaged, items: items.filter(item => item.published).map(({ published, ...item }) => item) })
  }
  return { save, get, photo, publicContent }
}
