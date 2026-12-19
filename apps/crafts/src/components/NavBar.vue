<template>
  <header class="garden-header">
    <div class="garden-ribbon"><span aria-hidden="true">✦</span> Handmade &amp; personalized <span aria-hidden="true">✦</span></div>
    <div class="garden-nav-inner">
      <RouterLink to="/" class="garden-wordmark" aria-label="Pillow of Faith Crafts home">
        <svg viewBox="0 0 28 28" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
          <path d="M6 24c3-7 7-12 16-19M13 15c-5 1-8-2-8-6 5 0 8 2 8 6Zm2-3c0-5 3-8 8-8 0 5-3 8-8 8Zm-5 7c2-4 6-5 10-3-2 4-6 5-10 3Z"/>
        </svg>
        <span>Pillow of Faith <small>Crafts</small></span>
      </RouterLink>
      <nav class="garden-nav-links" aria-label="Main">
        <RouterLink v-for="item in navigation" :key="item.to" :to="item.to" :class="{ 'garden-current': isCurrent(item.to) }">{{ item.title }}</RouterLink>
      </nav>
      <RouterLink to="/contact" class="garden-nav-inquiry">Start an inquiry <span aria-hidden="true">→</span></RouterLink>
    </div>
  </header>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'

const props = defineProps({ menuItems: { type: Array, default: () => [] } })
const route = useRoute()
const navigation = computed(() => props.menuItems
  .filter(item => item.to !== '/')
  .flatMap(item => item.to === '/#contact'
    ? [{ title: item.title, to: '/contact' }]
    : item.to === '/showcase' ? [item, { title: 'About', to: '/#maker' }] : [item]))
const isCurrent = to => to === '/#maker'
  ? route.path === '/' && route.hash === '#maker'
  : route.path === to || (to === '/showcase' && route.name === 'item')
</script>
