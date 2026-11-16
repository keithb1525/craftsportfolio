<template>
  <nav class="navbar" :class="{ 'navbar--scrolled': scrolled }" aria-label="Main">
    <div class="nav-container">
      <div class="nav-links">
        <RouterLink
          v-for="item in menuItems"
          :key="item.to"
          :to="item.to"
          class="nav-link"
        >{{ item.title }}</RouterLink>
      </div>
    </div>
  </nav>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'

defineProps({
  menuItems: { type: Array, default: () => [] },
})

const scrolled = ref(false)
const onScroll = () => { scrolled.value = window.scrollY > 40 }
onMounted(() => window.addEventListener('scroll', onScroll, { passive: true }))
onUnmounted(() => window.removeEventListener('scroll', onScroll))
</script>

<style scoped>
.navbar {
  background: #0f2d4a;
  border-bottom: 1.5px solid #2e86ab;
  padding: 1.1rem 0;
  position: sticky;
  top: 0;
  z-index: 100;
  transition: padding 0.3s ease, background 0.3s ease, box-shadow 0.3s ease, backdrop-filter 0.3s ease;
}
.navbar--scrolled {
  padding: 0.65rem 0;
  background: rgba(15,45,74,0.88);
  backdrop-filter: blur(12px);
  box-shadow: 0 4px 24px rgba(15,45,74,0.25);
}
.nav-container {
  max-width: 1200px;
  margin: 0 auto;
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 0 20px;
}
.nav-links { display: flex; gap: 2.5rem; flex-wrap: wrap; justify-content: center; }
.nav-link {
  color: #e0f2fe;
  text-decoration: none;
  font-family: 'Lato', sans-serif;
  font-size: 0.85rem;
  letter-spacing: 2px;
  text-transform: uppercase;
  padding: 0.3rem 0;
  position: relative;
  transition: color 0.2s;
}
.nav-link::after {
  content: '';
  position: absolute;
  bottom: 0; left: 0;
  width: 0; height: 1.5px;
  background: #2e86ab;
  transition: width 0.25s;
}
.nav-link:hover { color: #7dd3fc; text-decoration: none; }
.nav-link:hover::after { width: 100%; }
</style>
