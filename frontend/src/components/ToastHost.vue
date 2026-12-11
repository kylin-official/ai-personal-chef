<script setup lang="ts">
import Icon from './Icon.vue'
import { dismissToast, toasts } from '../store'

const ICONS = { success: 'check', error: 'alert', info: 'info' } as const

function act(id: number, run: () => void) {
  dismissToast(id)
  run()
}
</script>

<template>
  <div class="toasts" aria-live="polite">
    <div v-for="t in toasts" :key="t.id" class="toast" :class="t.kind" role="status">
      <span class="icon"><Icon :name="ICONS[t.kind]" :size="15" /></span>
      <span>{{ t.text }}</span>
      <button v-if="t.action" class="toast-action" @click="act(t.id, t.action.run)">
        {{ t.action.label }}
      </button>
    </div>
  </div>
</template>