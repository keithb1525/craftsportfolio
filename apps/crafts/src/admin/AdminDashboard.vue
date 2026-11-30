<template>
  <div>
    <nav class="adm-tabs" aria-label="Admin sections">
      <button type="button" :aria-current="tab === 'messages' ? 'page' : undefined" @click="tab = 'messages'">Messages</button>
      <button type="button" :aria-current="tab === 'settings' ? 'page' : undefined" @click="tab = 'settings'">Contact settings</button>
    </nav>

    <MessagesPanel v-if="tab === 'messages'" />
    <SettingsPanel v-else />
  </div>
</template>

<script setup>
import { ref } from 'vue'
import MessagesPanel from './MessagesPanel.vue'
import SettingsPanel from './SettingsPanel.vue'

const tab = ref('messages')
</script>
