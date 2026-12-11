<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import Icon from './Icon.vue'
import type { UIMessage } from '../types'
import { renderMarkdown } from '../markdown'
import { lightbox, toast } from '../store'

const props = defineProps<{ message: UIMessage }>()

const html = computed(() => renderMarkdown(props.message.text))
const copied = ref(false)
let copyTimer: ReturnType<typeof setTimeout> | undefined

onBeforeUnmount(() => clearTimeout(copyTimer))

function fmtTime(ts: number): string {
  if (!ts) return '历史'
  return new Date(ts).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}

async function copy() {
  try {
    await navigator.clipboard.writeText(props.message.text)
    copied.value = true
    clearTimeout(copyTimer)
    copyTimer = setTimeout(() => (copied.value = false), 1800)
  } catch {
    toast('error', '复制失败，请手动选择文本复制')
  }
}
</script>

<template>
  <div v-if="message.role === 'user'" class="msg msg-user">
    <div class="ticket">
      <div class="msg-head">
        <span class="msg-who">你 · ORDER IN</span>
        <span class="msg-time">{{ fmtTime(message.ts) }}</span>
      </div>
      <div v-if="message.images.length" class="msg-images">
        <img
          v-for="url in message.images"
          :key="url"
          :src="url"
          alt="食材照片"
          loading="lazy"
          @click="lightbox = url"
        />
      </div>
      <div v-if="message.text" class="msg-text">{{ message.text }}</div>
    </div>
  </div>

  <div v-else class="msg msg-chef">
    <div class="ticket">
      <div class="chef-head">
        <span class="chef-avatar"><Icon name="hat" :size="15" /></span>
        <span class="chef-name">私厨</span>
        <span class="stamp">Chef's Report</span>
        <span class="msg-time">{{ fmtTime(message.ts) }}</span>
      </div>
      <div class="chef-body">
        <div v-if="message.error" class="msg-error">
          <span class="icon"><Icon name="alert" /></span>
          <span>{{ message.error }}</span>
        </div>
        <template v-else>
          <div v-if="message.text" class="md" v-html="html" />
          <span v-if="message.streaming" class="cursor" />
          <div v-if="message.streaming && !message.text" class="cooking">
            <svg class="steam" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
              <path d="M4 13c0-2 1.4-2 1.4-4S4 7 4 5" />
              <path d="M8 13c0-2 1.4-2 1.4-4S8 7 8 5" />
              <path d="M12 13c0-2 1.4-2 1.4-4S12 7 12 5" />
            </svg>
            私厨正在检索食谱…
          </div>
        </template>
      </div>
      <div v-if="!message.streaming && message.text && !message.error" class="chef-foot">
        <span>REPORT END</span>
        <button class="icon-btn" style="margin-left:auto" :aria-label="copied ? '已复制' : '复制回复'" :title="copied ? '已复制' : '复制回复'" @click="copy">
          <Icon :name="copied ? 'check' : 'copy'" :size="14" />
        </button>
        <span v-if="copied" class="copy-ok">已复制</span>
      </div>
    </div>
  </div>
</template>