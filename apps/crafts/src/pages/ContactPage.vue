<template>
  <main class="contact-page">
    <h1 class="sr-only">Contact</h1>
    <!-- key: re-mount when arriving from a different item so the subject updates -->
    <ContactSection
      :key="subject"
      heading="Get in Touch"
      subtext="Interested in a piece or a commission? Send a message and I'll get back to you soon."
      :initial-subject="subject"
    />
  </main>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import ContactSection from '../components/ContactSection.vue'

const route = useRoute()
// "Request an Order" passes ?subject=Order request: <item>. Cap length defensively.
const subject = computed(() => String(route.query.subject ?? '').slice(0, 150))
</script>

<style scoped>
.contact-page {
  background: #e0f2fe;
  min-height: 70vh;
  padding: 1rem 0 2rem;
}
</style>
