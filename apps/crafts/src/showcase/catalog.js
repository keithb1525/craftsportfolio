const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true })
const text = value => typeof value === 'string' ? value.trim() : ''
const availability = item => text(item.availability) || 'Available'

function normalize(value) {
  return text(value)
    .normalize('NFKD')
    .replace(/\p{Mark}/gu, '')
    .toLocaleLowerCase('en')
}

function options(items, getLabel) {
  const labels = new Map()
  for (const item of items) {
    const label = getLabel(item)
    const key = normalize(label)
    if (key && !labels.has(key)) labels.set(key, label)
  }
  return [...labels].map(([value, label]) => ({ value, label }))
    .sort((a, b) => collator.compare(a.label, b.label))
}

export function showcaseOptions(items) {
  return {
    categories: options(items, item => text(item.type)),
    availabilities: options(items, availability),
  }
}

export function showcaseResults(items, { search = '', category = '', status = '', order = 'default' } = {}) {
  const terms = normalize(search).split(/[^\p{Letter}\p{Number}]+/u).filter(Boolean)
  const results = items.filter(item => {
    if (category && normalize(item.type) !== category) return false
    if (status && normalize(availability(item)) !== status) return false
    if (!terms.length) return true
    const haystack = normalize([item.title, item.type, item.description].map(text).join(' '))
    return terms.every(term => haystack.includes(term))
  })
  if (order === 'name-asc' || order === 'name-desc') {
    const direction = order === 'name-desc' ? -1 : 1
    results.sort((a, b) => direction * collator.compare(text(a.title), text(b.title)))
  }
  return results
}
