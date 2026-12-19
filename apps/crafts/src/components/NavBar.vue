<template>
  <header class="garden-header">
    <div class="garden-ribbon"><span aria-hidden="true">✦</span> {{ header.ribbon || 'Handmade & personalized' }} <span aria-hidden="true">✦</span></div>
    <div class="garden-nav-inner">
      <RouterLink to="/" class="garden-wordmark" :aria-label="`${brandName} home`">
        <img v-if="logo" :src="logo" alt="" width="30" height="30" class="garden-logo">
        <svg v-else viewBox="0 0 28 28" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
          <path d="M6 24c3-7 7-12 16-19M13 15c-5 1-8-2-8-6 5 0 8 2 8 6Zm2-3c0-5 3-8 8-8 0 5-3 8-8 8Zm-5 7c2-4 6-5 10-3-2 4-6 5-10 3Z"/>
        </svg>
        <span>{{ header.name || 'Pillow of Faith' }} <small>{{ header.brandLine || 'Crafts' }}</small></span>
      </RouterLink>
      <nav class="garden-nav-links" aria-label="Main">
        <RouterLink v-for="item in navigation" :key="item.to" :to="item.to" :class="{ 'garden-current': isCurrent(item.to) }">{{ item.title }}</RouterLink>
      </nav>
      <RouterLink to="/contact" class="garden-nav-inquiry">{{ header.inquiryLabel || 'Start an inquiry' }} <span aria-hidden="true">→</span></RouterLink>
    </div>
  </header>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { pageText, pagePhoto } from '../api/content.js'

const props = defineProps({ menuItems: { type: Array, default: () => [] } })
const route = useRoute()
const header = pageText('site')
const logo = pagePhoto('site')
const brandName = computed(() => [header.value.name || 'Pillow of Faith', header.value.brandLine || 'Crafts'].join(' '))
const navigation = computed(() => props.menuItems
  .filter(item => item.to !== '/')
  .flatMap(item => item.to === '/#contact'
    ? [{ title: header.value.navContact || item.title, to: '/contact' }]
    : item.to === '/showcase' ? [{ ...item, title: header.value.navShowcase || item.title }, { title: header.value.navAbout || 'About', to: '/about' }]
    : item.to === '/faq' ? [{ ...item, title: header.value.navFaq || item.title }] : [item]))
const isCurrent = to => route.path === to || (to === '/showcase' && route.name === 'item')
</script>

<style scoped>
.garden-logo { object-fit: contain; flex: none; }
.garden-wordmark { min-width: 0; }
.garden-wordmark span { white-space: normal; overflow-wrap: anywhere; }
.garden-nav-links { flex-wrap: wrap; row-gap: 0; }
.garden-nav-links a { overflow-wrap: anywhere; min-width: 0; }
.garden-nav-inquiry { white-space: normal; overflow-wrap: anywhere; }
</style>
