import { randomUUID } from 'node:crypto'

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const PHOTO = /^[a-f0-9-]{36}$/
const EMPTY = { revision: 0, pages: {}, items: [], galleryManaged: false }
const MAX_PHOTO = 768 * 1024
const FIELDS = {
  site: {
    name: 100, brandLine: 80, ribbon: 100, navShowcase: 40, navAbout: 40, navFaq: 40, navContact: 40,
    inquiryLabel: 60, footerSlogan: 180, footerRights: 180, instagram: 400, facebook: 400, pinterest: 400, photoAlt: 160,
  },
  home: {
    title: 120, tagline: 250, aboutHeading: 120, bio: 2400, contactHeading: 120, contactSubtext: 400,
    kicker: 90, showcaseHeading: 120, showcaseButton: 60, customButton: 60, makerLabel: 90,
    showcaseLabel: 90, showcaseAll: 60, heroCaption: 120, photoAlt: 160,
  },
  showcase: { title: 120, intro: 500, kicker: 90, emptyText: 250, contactHeading: 120, contactSubtext: 400 },
  about: {
    title: 120, intro: 500, story: 3200, storyLabel: 90, storyHeading: 120,
    yearsExperience: 30, piecesMade: 30, materialsCount: 30, yearsLabel: 60, piecesLabel: 60,
    materialsCountLabel: 60, processLabel: 90, processHeading: 120, materialsLabel: 90, materialsHeading: 120,
    contactHeading: 120, contactSubtext: 400, photoAlt: 160,
  },
  faq: {
    title: 120, intro: 500, ctaHeading: 120, ctaButton: 60, emptyText: 250,
    contactHeading: 120, contactSubtext: 400, photoAlt: 160,
  },
  contact: { heading: 120, subtext: 500, button: 60, successText: 250 },
  item: { backLabel: 60, inquiryLabel: 60, emptyPhoto: 100, priceLabel: 40, mediumLabel: 40, dimensionsLabel: 40 },
  missing: { title: 120, description: 400, homeButton: 60, showcaseButton: 60 },
}
const PAGE_PHOTOS = new Set(['site', 'home', 'about', 'faq'])
const SOCIAL = new Set(['instagram', 'facebook', 'pinterest'])
const LIST_FIELDS = {
  faq: { items: { max: 20, keys: { question: 180, answer: 1600 } } },
  about: { processSteps: { max: 20, keys: { title: 120, description: 800 } }, materials: { max: 30, text: 80 } },
}
const LIMITS = { title: 120, type: 80, description: 1300, medium: 80, dimensions: 80, price: 40, availability: 60, alt: 160 }

function bounded(value, max) {
  if (typeof value !== 'string' || value.length > max) throw new Error('Please check the text lengths.')
  return value.trim()
}

function socialUrl(value) {
  if (!value) return ''
  let url
  try { url = new URL(value) } catch { /* handled below */ }
  if (!/^https:\/\//i.test(value) || /[\s\u0000-\u001f\u007f\\]/.test(value) ||
      !url || url.protocol !== 'https:' || !url.hostname || url.username || url.password) {
    throw new Error('Social links must use HTTPS and cannot contain sign-in details.')
  }
  return value
}

function requiredText(value, max) {
  const result = bounded(value, max)
  if (!result) throw new Error('Fill in every field in each list entry, or remove the entry.')
  return result
}

function pageFields(page, fields, existing) {
  if (fields == null) fields = {}
  if (typeof fields !== 'object' || Array.isArray(fields)) throw new Error('Expected page fields.')
  const next = Object.fromEntries(Object.entries(FIELDS[page]).flatMap(([key, max]) => {
    const candidate = key === 'photoAlt' && !Object.hasOwn(fields, key) ? existing.photoAlt : fields[key]
    const value = bounded(candidate ?? '', max)
    return value ? [[key, page === 'site' && SOCIAL.has(key) ? socialUrl(value) : value]] : []
  }))
  for (const [key, rule] of Object.entries(LIST_FIELDS[page] ?? {})) {
    // Omission is compatible with older editors. An explicit empty array opts out
    // of the frontend's template fallback.
    if (!Object.hasOwn(fields, key)) {
      if (Object.hasOwn(existing, key)) next[key] = existing[key]
      continue
    }
    const list = fields[key]
    if (!Array.isArray(list) || list.length > rule.max) throw new Error(`Use no more than ${rule.max} entries for this list.`)
    next[key] = list.map(entry => {
      if (rule.text) return requiredText(entry, rule.text)
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error('Invalid list entry.')
      return Object.fromEntries(Object.entries(rule.keys).map(([name, max]) => [name, requiredText(entry[name], max)]))
    })
  }
  return next
}

function photoBytes(photo) {
  if (typeof photo !== 'string' || photo.length > Math.ceil(MAX_PHOTO / 3) * 4 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(photo)) throw new Error('Choose a supported photo under the size limit.')
  const bytes = Buffer.from(photo, 'base64')
  if (bytes.length < 8 || bytes.length > MAX_PHOTO || bytes[0] !== 255 || bytes[1] !== 216 ||
      bytes[2] !== 255 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) throw new Error('Choose a valid JPEG photo.')
  return bytes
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
        if (typeof input.page !== 'string' || !Object.hasOwn(FIELDS, input.page)) throw new Error('Unknown page.')
        const page = input.page
        const existing = next.pages[page] ?? {}
        const fields = pageFields(page, input.fields, existing)
        if (input.photo != null || input.removePhoto === true) {
          if (!PAGE_PHOTOS.has(page)) throw new Error('This page does not have an editable photo.')
          if (input.photo != null && input.removePhoto === true) throw new Error('Choose either replace or remove, not both.')
        }
        let photoId = PAGE_PHOTOS.has(page) && PHOTO.test(existing.photoId ?? '') ? existing.photoId : null
        if (input.photo != null) {
          if (!media) return json(503, { error: 'Photo storage is not ready.' })
          bytes = photoBytes(input.photo)
          replaced = photoId
          added = photoId = randomUUID()
        } else if (input.removePhoto === true) {
          replaced = photoId
          photoId = null
        }
        if (photoId) {
          if (!fields.photoAlt) throw new Error('Add a short description of the photo for visitors who can’t see it.')
          fields.photoId = photoId
        } else if (input.removePhoto === true) {
          delete fields.photoAlt
        }
        next.pages[page] = fields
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
            bytes = photoBytes(input.photo)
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
      if (next.items.length > 32) throw new Error('The showcase is full. Remove an unused item before adding another.')
      if (Buffer.byteLength(JSON.stringify(next)) > 180 * 1024) {
        throw new Error('Saved site content is too large. Shorten the text or remove unused entries.')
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
    const { pages, items } = await get()
    // Page photos are public only after their page update commits. Draft item
    // photos keep the existing administrator-only access rule.
    const pagePhoto = [...PAGE_PHOTOS].some(page => pages[page]?.photoId === id)
    if (!pagePhoto && !items.some(item => item.photoId === id && (admin || item.published))) {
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
