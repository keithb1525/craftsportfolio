<template>
  <main v-if="item" class="item-page">
    <div class="item-shell">
      <RouterLink to="/showcase" class="back-link">
        <span aria-hidden="true">←</span> {{ labels.backLabel || 'Back to showcase' }}
      </RouterLink>

      <article class="item-card">
        <header class="item-heading">
          <p v-if="item.type" class="item-type">{{ item.type }}</p>
          <h1>{{ item.title }}</h1>
          <span class="item-status" :class="availabilityClass">{{ availability }}</span>
        </header>

        <div class="item-photo">
          <img
            v-if="showPhoto"
            :key="item.image"
            :src="item.image"
            :alt="item.alt || item.title"
            decoding="async"
            @error="onPhotoError"
          >
          <p v-else class="photo-placeholder">{{ labels.emptyPhoto || 'No photo available' }}</p>
        </div>

        <div class="item-details">
          <RouterLink :to="orderLink" class="inquiry-link">{{ labels.inquiryLabel || 'Ask about this piece' }}</RouterLink>
          <p v-if="item.description" class="item-description">{{ item.description }}</p>

          <dl v-if="specs.length" class="item-specs">
            <div v-for="spec in specs" :key="spec.key" class="spec">
              <dt>{{ spec.label }}</dt>
              <dd>{{ spec.value }}</dd>
            </div>
          </dl>
        </div>
      </article>
    </div>
  </main>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { craftItems, pageText } from '../api/content.js'

const route = useRoute()
const labels = pageText('item')

// The router sends unknown slugs to the 404 page.
const item = computed(() => craftItems.value.find(i => i.slug === route.params.slug))
const failedPhoto = ref('')
const showPhoto = computed(() => Boolean(item.value?.image && item.value.image !== failedPhoto.value))
const onPhotoError = event => { failedPhoto.value = event.currentTarget.getAttribute('src') }

const availability = computed(() => item.value?.availability || 'Available')
const availabilityClass = computed(() => ({
  'status--available': availability.value === 'Available',
  'status--sold': availability.value === 'Sold',
  'status--commission': availability.value === 'Commission Only',
}))

const specs = computed(() => [
  { key: 'price', label: labels.value.priceLabel || 'Price', value: item.value?.price },
  { key: 'medium', label: labels.value.mediumLabel || 'Medium', value: item.value?.medium },
  { key: 'dimensions', label: labels.value.dimensionsLabel || 'Dimensions', value: item.value?.dimensions },
].filter(spec => spec.value))

// Preserve the item name in contact form inquiries.
const orderLink = computed(() => ({
  path: '/contact',
  query: { subject: `Order request: ${item.value?.title ?? ''}` },
}))
</script>

<style scoped>
.item-page {
  padding: clamp(1rem, 2.5vw, 2rem) clamp(0.75rem, 4vw, 2.5rem) clamp(2rem, 6vw, 4rem);
  background: #e0f2fe;
}

.item-shell {
  max-width: 70rem;
  margin-inline: auto;
}

.back-link {
  display: inline-flex;
  gap: 0.45rem;
  align-items: center;
  min-height: 2.75rem;
  margin-bottom: 0.5rem;
  color: #1a5276;
  font-size: 0.9rem;
  font-weight: 650;
}

.item-card {
  display: grid;
  grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr);
  grid-template-rows: auto 1fr;
  grid-template-areas: "photo heading" "photo details";
  column-gap: clamp(1.5rem, 4vw, 3.25rem);
  row-gap: 1.1rem;
  align-items: start;
  padding: clamp(1.4rem, 3vw, 2.3rem);
  border: 1px solid #c5deeb;
  border-radius: 1.25rem;
  background: #f9fcff;
  box-shadow: 0 8px 28px rgb(15 45 74 / 7%);
  overflow-wrap: anywhere;
}

.item-heading { grid-area: heading; }
.item-photo { grid-area: photo; }
.item-details { grid-area: details; }

.item-photo {
  display: grid;
  place-items: center;
  block-size: clamp(15rem, min(34vw, 58vh), 28rem);
  min-inline-size: 0;
  padding: clamp(0.45rem, 1.2vw, 0.85rem);
  border: 1px solid #d4e5ef;
  border-radius: 1rem;
  background: #edf4f8;
}

.item-photo img {
  display: block;
  inline-size: 100%;
  block-size: 100%;
  min-inline-size: 0;
  min-block-size: 0;
  object-fit: scale-down;
  border-radius: 0.4rem;
}

.photo-placeholder {
  margin: 0;
  color: #405773;
  font-size: 0.9rem;
  text-align: center;
}

.item-type {
  margin: 0 0 0.45rem;
  color: #28607d;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.13em;
  text-transform: uppercase;
}

h1 {
  margin: 0 0 0.75rem;
  font: 500 clamp(1.8rem, 1.3rem + 1.5vw, 2.85rem)/1.12 'Playfair Display', Georgia, serif;
}

.item-status {
  display: inline-block;
  padding: 0.2rem 0.6rem;
  border-radius: 999px;
  background: #e6edf4;
  color: #253a4f;
  font-size: 0.8rem;
  font-weight: 700;
}
.status--available { background: #d1fae5; color: #065f46; }
.status--sold { background: #fee2e2; color: #991b1b; }
.status--commission { background: #fef3c7; color: #92400e; }

.inquiry-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 2.75rem;
  max-width: 100%;
  padding: 0.55rem 1.05rem;
  border-radius: 0.65rem;
  color: #fff;
  background: #155774;
  font-size: 0.95rem;
  font-weight: 700;
  text-align: center;
}

.inquiry-link:hover {
  color: #fff;
  background: #0f4057;
  text-decoration: none;
}

.item-description {
  margin: 1rem 0 0;
  color: #294560;
  line-height: 1.65;
  white-space: pre-line;
}

.item-specs {
  margin: 1rem 0 0;
  border-top: 1px solid #d4e5ef;
}

.spec {
  display: grid;
  grid-template-columns: minmax(5rem, 0.38fr) minmax(0, 1fr);
  gap: 0.7rem;
  padding-block: 0.45rem;
  border-bottom: 1px solid #d4e5ef;
}
.spec dt { color: #405773; font-weight: 700; }
.spec dd { margin: 0; color: #0f2d4a; }

@media (max-width: 45rem) {
  .item-card {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto;
    grid-template-areas: "heading" "photo" "details";
    row-gap: 0.85rem;
    padding: clamp(0.85rem, 4vw, 1.4rem);
  }
  .item-photo { block-size: clamp(9rem, min(54vw, 37vh), 19rem); }
  .inquiry-link { width: 100%; }
}
</style>
