<template>
  <main class="garden-home">
    <section class="garden-hero garden-wrap" aria-labelledby="garden-title">
      <div class="garden-hero-copy">
        <p class="garden-kicker"><span aria-hidden="true">✦</span> {{ text.kicker || 'Made personal, made by hand' }}</p>
        <h1 id="garden-title">{{ title }}</h1>
        <p class="garden-lede">{{ tagline }}</p>
        <div class="garden-actions">
          <RouterLink class="garden-button" to="/showcase">{{ text.showcaseButton || 'Browse the showcase' }} <span aria-hidden="true">→</span></RouterLink>
          <RouterLink class="garden-text-link" to="/contact">{{ text.customButton || 'Tell us your idea' }}</RouterLink>
        </div>
      </div>
      <figure class="garden-hero-art">
        <img :src="heroImage" width="760" height="540" :alt="heroPhoto ? text.photoAlt || '' : ''" fetchpriority="high">
        <figcaption v-if="text.heroCaption || (!heroPhoto && !home.heroImages?.[0])">{{ text.heroCaption || 'Illustration · personalization example' }}</figcaption>
      </figure>
    </section>

    <section class="garden-featured garden-wrap" aria-labelledby="garden-featured-label">
      <div class="garden-section-head">
        <div>
          <p class="garden-kicker">01 <span aria-hidden="true">/</span> {{ text.showcaseLabel || 'The showcase' }}</p>
          <h2 id="garden-featured-label">{{ text.showcaseHeading || 'Made to be given.' }}</h2>
        </div>
        <RouterLink class="garden-text-link" to="/showcase">{{ text.showcaseAll || 'See all pieces' }} <span aria-hidden="true">→</span></RouterLink>
      </div>
      <div v-if="featured.length" class="garden-feature-grid">
        <article v-for="item in featured" :key="item.slug" class="garden-piece">
          <RouterLink :to="{ name: 'item', params: { slug: item.slug } }">
            <div class="garden-piece-image">
              <img v-if="item.image && !missing.has(item.image)" :src="item.image" :alt="item.alt || ''" loading="lazy" decoding="async" width="400" height="280" @error="missing.add(item.image)">
              <span v-else>No photo available</span>
            </div>
            <div class="garden-piece-caption">
              <p v-if="item.type" class="garden-kicker">{{ item.type }}</p>
              <h3>{{ item.title }} <span aria-hidden="true">→</span></h3>
            </div>
          </RouterLink>
        </article>
      </div>
      <p v-else class="garden-empty">{{ showcaseText.emptyText || 'New pieces are coming to the showcase.' }} <RouterLink class="garden-text-link" to="/contact">{{ text.customButton || 'Tell us your idea' }}</RouterLink>.</p>
    </section>

    <section class="garden-wrap garden-maker" id="maker" aria-labelledby="garden-maker-title">
      <div>
        <p class="garden-kicker">02 <span aria-hidden="true">/</span> {{ text.makerLabel || 'The studio' }}</p>
        <h2 id="garden-maker-title">{{ aboutHeading }}</h2>
      </div>
      <div>
        <p class="garden-maker-copy">{{ bio }}</p>
        <div v-if="socials.length" class="garden-actions">
          <a v-for="s in socials" :key="s.label" :href="s.url" class="garden-text-link" target="_blank" rel="noopener noreferrer">{{ s.label }} <span aria-hidden="true">→</span></a>
        </div>
      </div>
    </section>

    <ContactSection :heading="contactHeading" :subtext="contactSubtext" />
  </main>
</template>

<script setup>
import { computed, reactive } from 'vue'
import { craftItems, pageText, pagePhoto } from '../api/content.js'
import home from '../content/home.json'
import ContactSection from '../components/ContactSection.vue'
import gardenArt from '../styles/garden-hero.svg'

const text = pageText('home')
const siteInfo = pageText('site')
const showcaseText = pageText('showcase')
const title = computed(() => text.value.title || 'A little more meaningful.')
const tagline = computed(() => text.value.tagline || 'Personalized keepsakes for the people and moments worth celebrating.')
const aboutHeading = computed(() => text.value.aboutHeading || 'A personal touch.')
const bio = computed(() => text.value.bio || 'Pillow of Faith Crafts is a place to browse handmade pieces and start a conversation about something personal.')
const contactHeading = computed(() => text.value.contactHeading || home.contactHeading || 'Tell us your idea.')
const contactSubtext = computed(() => text.value.contactSubtext || home.contactSubtext || 'Have a piece in mind? Send a note to start the conversation.')
const heroPhoto = pagePhoto('home')
const heroImage = computed(() => heroPhoto.value || home.heroImages?.[0] || gardenArt)
const missing = reactive(new Set())
// A stock homepage is not a profile link. Keep any configured profile pages.
const socials = computed(() => Object.entries({ ...home.socials, ...Object.fromEntries(
  ['instagram','facebook','pinterest'].flatMap(key => siteInfo.value[key] ? [[key,siteInfo.value[key]]] : [])
) }).flatMap(([label, url]) => {
  if (!url) return []
  try { const u = new URL(url); if (u.protocol !== 'https:' || !u.pathname.replace(/\//g, '')) return [] } catch { return [] }
  return [{ label: label[0].toUpperCase() + label.slice(1), url }]
}))
const featured = computed(() => craftItems.value.slice(0, 3))
</script>
