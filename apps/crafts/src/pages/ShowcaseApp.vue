<template>
  <main class="showcase">
    <section class="showcase-hero" :style="heroBgStyle">
      <h1>{{ title }}</h1>
      <p class="showcase-intro">{{ intro }}</p>
    </section>

    <section class="showcase-grid" aria-label="Items">
      <p v-if="!cards.length" class="showcase-loading">New pieces coming soon.</p>
      <article v-for="item in cards" :key="item.slug" class="item-card">
        <div class="item-card-image" :style="{ backgroundImage: `url(${item.image})` }" role="img" :aria-label="item.alt || item.name">
          <span v-if="item.type" class="item-type-badge">{{ item.type }}</span>
        </div>
        <div class="item-card-body">
          <h3>{{ item.name }}</h3>
          <p>{{ truncate(item.description) }}</p>
          <RouterLink :to="`/items/${item.slug}`" class="item-card-link">
            View Item <span aria-hidden="true">→</span><span class="sr-only">: {{ item.name }}</span>
          </RouterLink>
        </div>
      </article>
    </section>

    <ContactSection />

  </main>
</template>

<script setup>
import showcase from '../content/showcase.json'
import { computed } from 'vue'
import { craftItems, pageText } from '../api/content.js'
import ContactSection from '../components/ContactSection.vue'
import { PLACEHOLDERS, img, tintedBg } from '../utils/images.js'

const text = pageText('showcase')
const title = computed(() => text.value.title ?? showcase.title ?? 'Our Collection')
const intro = computed(() => text.value.intro || showcase.intro || 'Explore our handcrafted works, each piece made with care.')
const heroBgStyle = tintedBg(showcase.heroImage, 'rgba(15,45,74,0.72)')

// items.json is already sorted newest first (same order as the Drupal view).
const cards = computed(() => craftItems.value.map(i => ({
  slug: i.slug,
  name: i.title,
  type: i.type ?? '',
  description: i.description ?? '',
  image: img(i.image, PLACEHOLDERS.card),
  alt: i.alt,
})))

const truncate = (text, limit = 120) =>
  text.length > limit ? text.slice(0, limit).trimEnd() + '…' : text
</script>

<style scoped>
.showcase {
  font-family: 'Lato', sans-serif;
  background: #e0f2fe;
  min-height: 100vh;
  padding-bottom: 4rem;
}

.showcase-hero {
  text-align: center;
  padding: 4rem 2rem 2rem;
  background: linear-gradient(rgba(15,45,74,0.72), rgba(15,45,74,0.72)) #0f2d4a;
  color: #f0f8ff;
}
.showcase-hero h1 {
  font-family: 'Playfair Display', serif;
  font-size: clamp(2rem, 4vw, 3.5rem);
  font-weight: 400;
  color: inherit;
  margin-bottom: 1rem;
  animation: fadeUp 0.8s ease both;
}
.showcase-intro {
  font-size: 1.1rem;
  opacity: 0.88;
  font-style: italic;
  max-width: 600px;
  margin: 0 auto;
  animation: fadeUp 0.8s 0.2s ease both;
}

.showcase-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1.75rem;
  margin: 3rem var(--app-margin);
}

.item-card {
  background: #f0f8ff;
  border-radius: 16px;
  overflow: hidden;
  box-shadow: 0 2px 12px rgba(15,45,74,0.1);
  transition: transform 0.3s ease, box-shadow 0.3s ease;
  animation: cardFadeUp 0.6s ease both;
}
.item-card:nth-child(1) { animation-delay: 0.05s; }
.item-card:nth-child(2) { animation-delay: 0.15s; }
.item-card:nth-child(3) { animation-delay: 0.25s; }
.item-card:nth-child(4) { animation-delay: 0.35s; }
.item-card:nth-child(5) { animation-delay: 0.45s; }
.item-card:nth-child(6) { animation-delay: 0.55s; }
.item-card:nth-child(n+7) { animation-delay: 0.65s; }
.item-card:hover {
  transform: translateY(-6px);
  box-shadow: 0 12px 32px rgba(15,45,74,0.2);
}
.item-card-image {
  height: 220px;
  background-size: cover;
  background-position: center;
  position: relative;
  background-color: #bde0f0;
  overflow: hidden;
  transition: transform 0.5s ease;
}
.item-card:hover .item-card-image {
  transform: scale(1.05);
}
.showcase-loading {
  grid-column: 1 / -1;
  text-align: center;
  padding: 3rem;
  color: #1a5276;
  font-style: italic;
}
.item-type-badge {
  position: absolute;
  top: 0.75rem;
  left: 0.75rem;
  background: #2e86ab;
  color: #f0f8ff;
  font-size: 0.72rem;
  letter-spacing: 1.5px;
  text-transform: uppercase;
  padding: 0.25rem 0.65rem;
  border-radius: 50px;
}
.item-card-body {
  padding: 1.25rem 1.5rem 1.5rem;
}
.item-card-body h3 {
  font-family: 'Playfair Display', serif;
  font-size: 1.15rem;
  font-weight: 400;
  color: #0f2d4a;
  margin-bottom: 0.5rem;
}
.item-card-body p {
  font-size: 0.9rem;
  color: #1e3a5f;
  line-height: 1.65;
  margin-bottom: 1rem;
}
.item-card-link {
  font-size: 0.85rem;
  color: #2e86ab;
  text-decoration: none;
  font-weight: 600;
  letter-spacing: 0.5px;
  transition: color 0.2s;
}
.item-card-link:hover { color: #0e7490; }

@media (max-width: 1200px) {
  .showcase-hero { padding: 4rem 2rem 2rem; }
  .showcase-grid { margin: 3rem var(--app-margin); grid-template-columns: repeat(2, 1fr); }
}
@media (max-width: 768px) {
  .showcase-hero { padding: 3rem 1.5rem 2rem; }
  .showcase-grid { margin: 2rem 1rem; grid-template-columns: 1fr; }
}
</style>
