import test from 'node:test'
import assert from 'node:assert/strict'
import { showcaseOptions, showcaseResults } from '../apps/crafts/src/showcase/catalog.js'

const ceramics = { slug: 'cup-10', title: 'Café Mug 10', type: 'Ceramics', description: 'Glossy sea blue', availability: 'Sold' }
const print = { slug: 'print', title: 'Aspen Print', type: 'Print', description: 'Blue woodland', availability: 'Commission Only' }
const secondCup = { slug: 'cup-2', title: 'Café Mug 2', type: 'ceramics', description: 'Glazed blue' }
const plaque = { slug: 'plaque', title: 'Door Sign', type: '', description: 'A hand-painted custom sign.', availability: 'Available' }
const items = [ceramics, print, secondCup, plaque]
const slugs = values => values.map(item => item.slug)

test('builds case-insensitive choices from the published catalog, excluding empty categories', () => {
  assert.deepEqual(showcaseOptions(items), {
    categories: [{ value: 'ceramics', label: 'Ceramics' }, { value: 'print', label: 'Print' }],
    availabilities: [
      { value: 'available', label: 'Available' },
      { value: 'commission only', label: 'Commission Only' },
      { value: 'sold', label: 'Sold' },
    ],
  })
  assert.deepEqual(showcaseOptions([]), { categories: [], availabilities: [] })
})

test('matches every search term across title, category, and description; ignores case and accents', () => {
  assert.deepEqual(slugs(showcaseResults(items, { search: '  CAFE, BLUE  ' })), ['cup-10', 'cup-2'])
  assert.deepEqual(slugs(showcaseResults(items, { search: 'custom sign' })), ['plaque'])
  assert.deepEqual(slugs(showcaseResults(items, { search: 'aspen ceramics' })), [])
  assert.deepEqual(slugs(showcaseResults(items, { search: '!!!' })), slugs(items))
})

test('combines both filters with search and treats missing availability as available', () => {
  assert.deepEqual(slugs(showcaseResults(items, { search: 'blue', category: 'ceramics', status: 'available' })), ['cup-2'])
  assert.deepEqual(slugs(showcaseResults(items, { status: 'sold', category: 'print' })), [])
})

test('preserves published ordering by default and sorts naturally without editing the source list', () => {
  assert.deepEqual(slugs(showcaseResults(items)), ['cup-10', 'print', 'cup-2', 'plaque'])
  assert.deepEqual(slugs(showcaseResults(items, { order: 'name-asc' })), ['print', 'cup-2', 'cup-10', 'plaque'])
  assert.deepEqual(slugs(showcaseResults(items, { order: 'name-desc', category: 'ceramics' })), ['cup-10', 'cup-2'])
  assert.deepEqual(slugs(showcaseResults(items, { order: 'unknown' })), slugs(items))
  assert.deepEqual(slugs(items), ['cup-10', 'print', 'cup-2', 'plaque'])
})
