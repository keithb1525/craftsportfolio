#!/usr/bin/env node
/**
 * Export crafts-site content from a Drupal MariaDB dump (mysqldump format)
 * into the static JSON files consumed by apps/crafts.
 *
 * Usage:
 *   node tools/export-drupal-content.mjs <path/to/db-backup.sql> [outDir]
 *
 * outDir defaults to apps/crafts/src/content.
 *
 * The parser reads CREATE TABLE column lists so field columns are matched by
 * name, then reads INSERT rows. It only handles the tables the crafts site
 * needs. Image fields are exported as public URLs under /images/ when the dump
 * contains file_managed rows; otherwise they are left empty and the Vue
 * components fall back to their placeholders (same behavior as Drupal today).
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const [, , dumpPath, outArg] = process.argv
if (!dumpPath) {
  console.error('Usage: node tools/export-drupal-content.mjs <db-backup.sql> [outDir]')
  process.exit(1)
}
const outDir = resolve(outArg ?? resolve(here, '../apps/crafts/src/content'))
const sql = readFileSync(dumpPath, 'utf8')

// ---------------------------------------------------------------------------
// SQL dump parsing
// ---------------------------------------------------------------------------

/** Map of table name -> ordered column names, from CREATE TABLE statements. */
function parseColumns(text) {
  const cols = {}
  const re = /CREATE TABLE `([^`]+)` \(([\s\S]*?)\n\)/g
  let m
  while ((m = re.exec(text))) {
    cols[m[1]] = m[2]
      .split('\n')
      .map(l => l.trim().match(/^`([^`]+)`/))
      .filter(Boolean)
      .map(x => x[1])
  }
  return cols
}

/** Parse a VALUES list "(a,'b',NULL),(...)" into arrays of JS values. */
function parseTuples(body) {
  const rows = []
  let i = 0
  const n = body.length
  while (i < n) {
    while (i < n && body[i] !== '(') i++
    if (i >= n) break
    i++ // skip (
    const row = []
    let done = false
    while (!done && i < n) {
      while (body[i] === ' ' || body[i] === '\n' || body[i] === '\r') i++
      if (body[i] === "'") {
        i++
        let s = ''
        while (i < n) {
          const c = body[i]
          if (c === '\\') {
            const e = body[i + 1]
            s += { n: '\n', r: '\r', t: '\t', '0': '\0', Z: '\x1a' }[e] ?? e
            i += 2
          } else if (c === "'" && body[i + 1] === "'") {
            s += "'"
            i += 2
          } else if (c === "'") {
            i++
            break
          } else {
            s += c
            i++
          }
        }
        row.push(s)
      } else {
        let j = i
        while (j < n && body[j] !== ',' && body[j] !== ')') j++
        const raw = body.slice(i, j).trim()
        row.push(raw === 'NULL' ? null : Number.isNaN(Number(raw)) ? raw : Number(raw))
        i = j
      }
      while (body[i] === ' ' || body[i] === '\n' || body[i] === '\r') i++
      if (body[i] === ',') i++
      else if (body[i] === ')') { i++; done = true }
    }
    rows.push(row)
  }
  return rows
}

const columns = parseColumns(sql)

/** Return rows of a table as objects keyed by column name. */
function table(name) {
  const cols = columns[name]
  if (!cols) return []
  const out = []
  const re = new RegExp('INSERT INTO `' + name + '` VALUES\\s*([\\s\\S]*?);\\n', 'g')
  let m
  while ((m = re.exec(sql))) {
    for (const r of parseTuples(m[1])) {
      out.push(Object.fromEntries(cols.map((c, k) => [c, r[k]])))
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// Field helpers
// ---------------------------------------------------------------------------

/** Rows for a node/paragraph field table, grouped by entity_id, sorted by delta. */
function fieldRows(entityType, field) {
  const rows = table(`${entityType}__${field}`).filter(r => !r.deleted)
  const by = new Map()
  for (const r of rows) {
    if (!by.has(r.entity_id)) by.set(r.entity_id, [])
    by.get(r.entity_id).push(r)
  }
  for (const list of by.values()) list.sort((a, b) => a.delta - b.delta)
  return by
}

const cache = new Map()
function rowsFor(entityType, field) {
  const key = entityType + ':' + field
  if (!cache.has(key)) cache.set(key, fieldRows(entityType, field))
  return cache.get(key)
}

/** Single scalar value (string/int/bool/list_string or text "value"). */
function val(entityType, id, field) {
  const r = rowsFor(entityType, field).get(id)?.[0]
  return r ? r[`${field}_value`] ?? null : null
}
function vals(entityType, id, field) {
  return (rowsFor(entityType, field).get(id) ?? []).map(r => r[`${field}_value`])
}
function linkUri(id, field) {
  const r = rowsFor('node', field).get(id)?.[0]
  const uri = r?.[`${field}_uri`]
  if (!uri) return null
  // internal:/foo -> /foo ; entity:node/N handled by alias map later
  return uri.replace(/^internal:/, '')
}
function targetIds(entityType, id, field) {
  return (rowsFor(entityType, field).get(id) ?? []).map(r => r[`${field}_target_id`])
}

// Files -> public URL. Drupal stores public://path; we serve them from /images/.
const files = new Map(table('file_managed').map(f => [f.fid, f]))
function fileUrl(fid) {
  const f = files.get(fid)
  if (!f?.uri) return null
  return '/images/' + f.uri.replace(/^public:\/\//, '')
}
function image(entityType, id, field) {
  const fid = targetIds(entityType, id, field)[0]
  return fid ? fileUrl(fid) : null
}
function images(entityType, id, field) {
  return targetIds(entityType, id, field).map(fileUrl).filter(Boolean)
}

/** Strip a leading/trailing <p> wrapper the Vue templates don't expect for plain text. */
const plain = s => (s ?? '').replace(/<[^>]+>/g, '').trim()

// ---------------------------------------------------------------------------
// Build content
// ---------------------------------------------------------------------------

const nodes = table('node_field_data').filter(n => n.status === 1 && n.default_langcode !== 0)
const aliasRows = table('path_alias').filter(a => a.status === 1)
const aliasOf = new Map(aliasRows.map(a => [a.path, a.alias]))

/** URL-safe slug from a title, e.g. "Indigo Macramé Wall" -> "indigo-macrame-wall". */
const slugify = s =>
  String(s ?? '')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

/** Slug for a node: last segment of its Drupal alias, else slugified title, else node-N. */
function slugFor(nid) {
  const alias = aliasOf.get(`/node/${nid}`)
  if (alias) return alias.replace(/^\//, '').split('/').pop()
  const node = nodes.find(n => n.nid === nid)
  return slugify(node?.title) || `node-${nid}`
}

const byType = t => nodes.filter(n => n.type === t).sort((a, b) => a.nid - b.nid)
const body = nid => val('node', nid, 'body') ?? ''

// --- Site settings
const siteConfig = table('config').find(c => c.name === 'system.site')
let siteName = 'Pillow of Faith Crafts'
let siteSlogan = ''
if (siteConfig) {
  // PHP-serialized; pull name/slogan with a light regex.
  const s = String(siteConfig.data)
  siteName = s.match(/s:4:"name";s:\d+:"([^"]*)"/)?.[1] || siteName
  siteSlogan = s.match(/s:6:"slogan";s:\d+:"([^"]*)"/)?.[1] || ''
}
// Drupal's install default was never changed on the live site.
if (siteName === 'My blog') siteName = 'Pillow of Faith Crafts'

// --- Welcome page (home)
const welcomeNode = byType('welcome_page')[0]
const home = welcomeNode && {
  title: welcomeNode.title,
  tagline: val('node', welcomeNode.nid, 'field_tagline'),
  bio: val('node', welcomeNode.nid, 'field_bio') ?? body(welcomeNode.nid),
  heroImages: images('node', welcomeNode.nid, 'field_hero_images'),
  aboutBg: image('node', welcomeNode.nid, 'field_about_bg'),
  socialBg: image('node', welcomeNode.nid, 'field_social_bg'),
  aboutHeading: val('node', welcomeNode.nid, 'field_about_heading'),
  socialHeading: val('node', welcomeNode.nid, 'field_social_heading'),
  contactHeading: val('node', welcomeNode.nid, 'field_contact_heading'),
  contactSubtext: val('node', welcomeNode.nid, 'field_contact_subtext'),
  socials: {
    instagram: linkUri(welcomeNode.nid, 'field_instagram'),
    facebook: linkUri(welcomeNode.nid, 'field_facebook'),
    pinterest: linkUri(welcomeNode.nid, 'field_pinterest'),
  },
}

// --- Items (products)
const items = byType('item')
  .sort((a, b) => b.created - a.created) // Showcase lists newest first
  .map(n => ({
    slug: slugFor(n.nid),
    legacyNid: n.nid,
    title: n.title,
    type: val('node', n.nid, 'field_item_type'),
    description: plain(val('node', n.nid, 'field_description')),
    price: val('node', n.nid, 'field_price'),
    availability: val('node', n.nid, 'field_availability'),
    medium: val('node', n.nid, 'field_medium'),
    dimensions: val('node', n.nid, 'field_dimensions'),
    image: image('node', n.nid, 'field_image'),
  }))

// --- Showcase
const showcaseNode = byType('showcase')[0]
const showcase = showcaseNode && {
  title: showcaseNode.title,
  intro: plain(body(showcaseNode.nid)),
  heroImage: image('node', showcaseNode.nid, 'field_hero_image'),
}

// --- About
const aboutNode = byType('about')[0]
const about = aboutNode && {
  title: aboutNode.title,
  intro: val('node', aboutNode.nid, 'field_intro'),
  story: val('node', aboutNode.nid, 'field_story'),
  heroImage: image('node', aboutNode.nid, 'field_hero_image'),
  storyBg: image('node', aboutNode.nid, 'field_story_bg'),
  materialsBg: image('node', aboutNode.nid, 'field_materials_bg'),
  stats: {
    yearsExperience: val('node', aboutNode.nid, 'field_years_experience'),
    piecesMade: val('node', aboutNode.nid, 'field_pieces_made'),
    materialsCount: val('node', aboutNode.nid, 'field_materials_count'),
  },
  materials: vals('node', aboutNode.nid, 'field_materials'),
  processSteps: targetIds('node', aboutNode.nid, 'field_process_steps').map(pid => ({
    title: val('paragraph', pid, 'field_step_title') ?? '',
    description: plain(val('paragraph', pid, 'field_step_description')),
    image: image('paragraph', pid, 'field_step_image'),
  })),
}

// --- FAQ
const faqNode = byType('faq')[0]
const faq = faqNode && {
  title: faqNode.title,
  intro: plain(body(faqNode.nid)),
  heroImage: image('node', faqNode.nid, 'field_hero_image'),
  items: targetIds('node', faqNode.nid, 'field_faq_items').map(pid => ({
    question: val('paragraph', pid, 'field_question') ?? '',
    answer: plain(val('paragraph', pid, 'field_answer')),
  })),
}

// --- Main menu. Drupal paths -> new SPA routes.
const routeFor = path => {
  if (path === '/' || path === '/home') return '/'
  if (path.startsWith('#')) return '/' + path // #contact anchors on home
  const m = path.match(/^\/node\/(\d+)$/)
  if (m) {
    const nid = Number(m[1])
    const node = nodes.find(n => n.nid === nid)
    return (node?.type === 'item' ? '/items/' : '/') + slugFor(nid)
  }
  return path
}
const menu = table('menu_link_content_data')
  .filter(l => l.menu_name === 'main' && l.enabled === 1)
  .sort((a, b) => a.weight - b.weight)
  .map(l => {
    const raw = String(l.link__uri ?? '')
      .replace(/^internal:/, '')
      .replace(/^entity:node\//, '/node/')
    return { title: l.title, to: routeFor(raw) }
  })

// ---------------------------------------------------------------------------
// Write
// ---------------------------------------------------------------------------

mkdirSync(outDir, { recursive: true })
const write = (file, data) => {
  writeFileSync(resolve(outDir, file), JSON.stringify(data, null, 2) + '\n')
  console.log('wrote', basename(file))
}

// Old Drupal URLs -> new routes, so existing links and bookmarks keep working.
const redirects = Object.fromEntries([
  ...nodes.map(n => {
    const to = n.type === 'item' ? `/items/${slugFor(n.nid)}`
      : n.type === 'welcome_page' ? '/'
      : n.type === 'showcase' ? '/showcase'
      : n.type === 'about' ? '/about'
      : n.type === 'faq' ? '/faq'
      : null
    return to && [`/node/${n.nid}`, to]
  }).filter(Boolean),
  ['/home', '/'],
  ['/form/contact', '/contact'],
  ['/webform/contact', '/contact'],
])

write('site.json', { siteName, siteSlogan, menu, redirects })
if (home) write('home.json', home)
if (showcase) write('showcase.json', showcase)
write('items.json', items)
if (about) write('about.json', about)
if (faq) write('faq.json', faq)

const imageRefs = [
  ...(home?.heroImages ?? []), home?.aboutBg, home?.socialBg,
  showcase?.heroImage, ...items.map(i => i.image),
  about?.heroImage, about?.storyBg, about?.materialsBg, ...(about?.processSteps ?? []).map(s => s.image),
  faq?.heroImage,
].filter(Boolean)
console.log(`\n${items.length} items, ${faq?.items.length ?? 0} FAQs, ${about?.processSteps.length ?? 0} process steps, ${menu.length} menu links`)
console.log(`${imageRefs.length} image references` + (imageRefs.length ? ' — copy the files into apps/crafts/public/images/' : ' (no file_managed rows in dump; placeholders will be used)'))
