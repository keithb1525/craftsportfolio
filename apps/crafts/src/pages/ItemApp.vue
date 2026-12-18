<template>
  <main v-if="item" class="item-page">

    <section class="item-hero">
      <div class="item-image" :style="{ backgroundImage: `url(${image})` }" role="img" :aria-label="item.alt || item.title"></div>
    </section>

    <section class="item-detail">
      <div class="item-detail-inner">
        <span v-if="item.type" class="item-type">{{ item.type }}</span>
        <h1>{{ item.title }}</h1>
        <span class="item-availability" :class="availabilityClass">{{ availability }}</span>

        <div class="item-description">
          <p>{{ item.description }}</p>
        </div>

        <div class="item-meta">
          <div class="meta-row" v-if="item.price">
            <span class="meta-label">Price</span>
            <span class="meta-value">{{ item.price }}</span>
          </div>
          <div class="meta-row" v-if="item.medium">
            <span class="meta-label">Medium</span>
            <span class="meta-value">{{ item.medium }}</span>
          </div>
          <div class="meta-row" v-if="item.dimensions">
            <span class="meta-label">Dimensions</span>
            <span class="meta-value">{{ item.dimensions }}</span>
          </div>
        </div>

        <RouterLink :to="orderLink" class="order-btn">Ask about this piece</RouterLink>
      </div>
    </section>

  </main>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { craftItems } from '../api/content.js'
import { PLACEHOLDERS, img } from '../utils/images.js'

const route = useRoute()

// The router already sends unknown slugs to the 404 page.
const item = computed(() => craftItems.value.find(i => i.slug === route.params.slug))

const image        = computed(() => img(item.value?.image, PLACEHOLDERS.wide))
const availability = computed(() => item.value?.availability ?? 'Available')

const availabilityClass = computed(() => ({
  'avail--available':  availability.value === 'Available',
  'avail--sold':       availability.value === 'Sold',
  'avail--commission': availability.value === 'Commission Only',
}))

// Drupal linked to the contact webform; now the contact page, with the subject filled in.
const orderLink = computed(() => ({
  path: '/contact',
  query: { subject: `Order request: ${item.value?.title ?? ''}` },
}))
</script>

<style scoped>
.item-page {
  font-family: 'Lato', sans-serif;
  background: #e0f2fe;
  min-height: 100vh;
}

.item-hero { margin: 0 var(--app-margin); }
.item-image {
  height: 60vh;
  background-size: cover;
  background-position: center;
  border-radius: 0 0 24px 24px;
}

.item-detail {
  margin: 2.5rem var(--app-margin) 4rem;
  background: #f0f8ff;
  border-radius: 20px;
  padding: 3rem;
  box-shadow: 0 2px 16px rgba(15,45,74,0.08);
}
.item-detail-inner { max-width: 680px; }

.item-type {
  display: inline-block;
  background: #2e86ab;
  color: #f0f8ff;
  font-size: 0.72rem;
  letter-spacing: 2px;
  text-transform: uppercase;
  padding: 0.3rem 0.8rem;
  border-radius: 50px;
  margin-bottom: 1rem;
}

h1 {
  font-family: 'Playfair Display', serif;
  font-size: clamp(1.8rem, 3vw, 2.8rem);
  font-weight: 400;
  color: #0f2d4a;
  margin: 0.5rem 0 1rem;
}

.item-availability {
  display: inline-block;
  font-size: 0.8rem;
  font-weight: 600;
  letter-spacing: 1px;
  text-transform: uppercase;
  padding: 0.25rem 0.75rem;
  border-radius: 50px;
  margin-bottom: 1.5rem;
}
.avail--available { background: #d1fae5; color: #065f46; }
.avail--sold      { background: #fee2e2; color: #991b1b; }
.avail--commission{ background: #fef3c7; color: #92400e; }

.item-description p {
  font-size: 1.05rem;
  line-height: 1.9;
  color: #1e3a5f;
  margin-bottom: 2rem;
}

.item-meta {
  border-top: 1px solid #bde0f0;
  border-bottom: 1px solid #bde0f0;
  padding: 1.25rem 0;
  margin-bottom: 2rem;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}
.meta-row { display: flex; gap: 1rem; }
.meta-label {
  font-size: 0.8rem;
  letter-spacing: 1px;
  text-transform: uppercase;
  color: #2e86ab;
  font-weight: 600;
  min-width: 100px;
}
.meta-value { color: #0f2d4a; font-size: 0.95rem; }

.order-btn {
  display: inline-block;
  background: #2e86ab;
  color: #f0f8ff;
  padding: 0.9rem 2.5rem;
  border-radius: 50px;
  text-decoration: none;
  font-size: 0.9rem;
  letter-spacing: 2px;
  text-transform: uppercase;
  font-weight: 600;
  transition: background 0.2s, transform 0.2s;
  box-shadow: 0 4px 16px rgba(14,116,144,0.3);
}
.order-btn:hover { background: #0e7490; color: #f0f8ff; text-decoration: none; transform: translateY(-2px); }

@media (max-width: 1200px) {
  .item-hero, .item-detail { margin-left: var(--app-margin); margin-right: var(--app-margin); }
}
@media (max-width: 768px) {
  .item-hero { margin: 0; }
  .item-image { border-radius: 0; height: 45vw; }
  .item-detail { margin: 1rem; padding: 1.5rem; }
}
</style>
