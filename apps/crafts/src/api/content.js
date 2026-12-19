import { computed, shallowRef } from 'vue'
import sampleItems from '../content/items.json'

const state = shallowRef({ pages: {}, items: [], galleryManaged: false })
let request
export async function loadContent() {
  if (!request) request = (async () => {
    try {
      if (import.meta.env.DEV && import.meta.env.VITE_MOCK_API === 'true') {
        const { mockPublicContent } = await import('../admin/mockApi.js')
        state.value = mockPublicContent()
      } else {
        const res = await fetch('/api/content', { signal: AbortSignal.timeout(2600) })
        if (res.ok) {
          const data = await res.json()
          if (Array.isArray(data?.items) && data?.pages && typeof data.galleryManaged === 'boolean') state.value = data
        }
      }
    } catch { /* The template remains available if the endpoint is unavailable. */ }
  })()
  await request
}

export const pageText = name => computed(() => state.value.pages[name] ?? {})
export const craftItems = computed(() => !state.value.galleryManaged ? sampleItems :
  state.value.items.map(item => ({
    ...item,
    image: item.preview || (item.photoId ? `/api/content/photo/${item.photoId}` : null),
  })))

// Public page images share the published-photo route with showcase images.
export function pagePhoto(section) {
  const text = pageText(section)
  return computed(() => {
    const saved = text.value
    if (import.meta.env.DEV && import.meta.env.VITE_MOCK_API === 'true' &&
        saved.preview?.startsWith('data:image/jpeg;base64,')) return saved.preview
    return /^[a-f0-9-]{36}$/.test(saved.photoId ?? '') ? '/api/content/photo/' + saved.photoId : ''
  })
}
