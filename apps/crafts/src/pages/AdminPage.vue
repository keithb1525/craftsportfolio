<template>
  <div class="adm">
    <p v-if="demo" class="adm-demo">Local demo mode: nothing here is real and no email is sent.</p>

    <header class="adm-bar">
      <div class="adm-title-area">
        <h1>{{ site.siteName }} admin</h1>
        <a href="/" target="_blank" rel="noopener" class="adm-view-site">
          View site
          <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
            <path d="M6 4H3v9h9v-3M9 3h4v4M13 3 7 9" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <span class="sr-only"> (opens in a new tab)</span>
        </a>
      </div>
      <div v-if="session.status === 'signed-in'" class="adm-user">
        <span>{{ session.email }}</span>
        <button type="button" class="adm-btn adm-btn--ghost" @click="signOut">Sign out</button>
      </div>
    </header>

    <main class="adm-main">
      <p v-if="session.status === 'checking'" role="status">Checking your session…</p>
      <AdminLogin v-else-if="session.status !== 'signed-in'" />
      <AdminDashboard v-else />
    </main>
  </div>
</template>

<script setup>
import { onMounted } from 'vue'
import site from '../content/site.json'
import { session, restoreSession, signOut } from '../admin/session.js'
import AdminLogin from '../admin/AdminLogin.vue'
import AdminDashboard from '../admin/AdminDashboard.vue'
import '../admin/admin.css'

const demo = import.meta.env.DEV && import.meta.env.VITE_MOCK_API === 'true'

onMounted(() => {
  if (session.status === 'checking') restoreSession()
})
</script>

<style scoped>
.adm-title-area { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem 1rem; min-width: 0; }
.adm-view-site {
  display: inline-flex; align-items: center; gap: .35rem; min-height: 44px; padding: .32rem .85rem;
  color: #f0f8ff; border: 1px solid #93c5d8; border-radius: 3rem; font-size: .88rem; font-weight: 700;
}
.adm-view-site:hover { color: white; background: #1a5276; text-decoration: underline; }
.adm-view-site:focus-visible { outline-color: #bde0f0; }
.adm-user { flex-wrap: wrap; min-width: 0; gap: .3rem .85rem; }
.adm-user span { overflow-wrap: anywhere; }
</style>
