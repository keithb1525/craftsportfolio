/**
 * Placeholder images, same as the Drupal build used when an image field was empty.
 * Real images live in apps/crafts/public/images/ and are referenced in the
 * content JSON as "/images/<file>".
 */
export const PLACEHOLDERS = {
  collage: 'https://placehold.co/800x600/bde0f0/1a5276?text=Image+Coming+Soon',
  card:    'https://placehold.co/600x500/bde0f0/1a5276?text=Image+Coming+Soon',
  wide:    'https://placehold.co/1200x700/bde0f0/1a5276?text=Image+Coming+Soon',
  step:    'https://placehold.co/600x400/bde0f0/1a5276?text=Image+Coming+Soon',
  aboutHero: 'https://placehold.co/1400x600/0f2d4a/f0f8ff?text=About',
}

/** Return the image URL, or the fallback when the field is empty. */
export const img = (url, fallback = '') => url || fallback

/** Background style with a tint over an optional image (matches the Drupal views). */
export function tintedBg(url, rgba) {
  return url
    ? { backgroundImage: `linear-gradient(${rgba}, ${rgba}), url(${url}) center/cover no-repeat` }
    : {}
}
