<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from './components/Icon.vue'
import SideBar from './components/SideBar.vue'
import ChatMessage from './components/ChatMessage.vue'
import Composer from './components/Composer.vue'
import EmptyState from './components/EmptyState.vue'
import ToastHost from './components/ToastHost.vue'
import {
  activeId, activeSession, checkBackend, clearActiveConversation, exportConversation,
  lightbox, loadingHistory, messages, sidebarOpen, streaming, switchSession,
} from './store'

const chatScroll = ref<HTMLElement | null>(null)
const composer = ref<InstanceType<typeof Composer> | null>(null)
const lightboxDialog = ref<HTMLDialogElement | null>(null)
const nearBottom = ref(true)
const confirmClear = ref(false)
let clearTimer: ReturnType<typeof setTimeout> | undefined
let pressedOutsideDialog = false

const session = computed(() => activeSession())
const ticketNo = computed(() => `NO.${activeId.value.slice(0, 6).toUpperCase()}`)

function isOutsideDialog(e: PointerEvent, dialog: HTMLDialogElement): boolean {
  const r = dialog.getBoundingClientRect()
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
}

watch(lightbox, async (url) => {
  await nextTick()
  const dialog = lightboxDialog.value
  if (!dialog) return
  if (url) {
    if (!dialog.open) dialog.showModal()
  } else if (dialog.open) {
    dialog.close()
  }
})

function onLightboxClose() {
  lightbox.value = null
}

function onLightboxPointerDown(e: PointerEvent) {
  const dialog = lightboxDialog.value
  if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return
  pressedOutsideDialog = isOutsideDialog(e, dialog)
}

function onLightboxPointerUp(e: PointerEvent) {
  const dialog = lightboxDialog.value
  if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return
  if (pressedOutsideDialog && isOutsideDialog(e, dialog)) dialog.close()
  pressedOutsideDialog = false
}

function scrollToEnd(smooth = false) {
  const el = chatScroll.value
  if (!el) return
  el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
}
function onScroll() {
  const el = chatScroll.value
  if (!el) return
  nearBottom.value = el.scrollHeight - el.scrollTop - el.clientHeight < 90
}

watch(
  () => [messages.value.length, messages.value[messages.value.length - 1]?.text.length ?? 0],
  async () => {
    await nextTick()
    if (nearBottom.value) scrollToEnd()
  },
)
watch(activeId, async () => {
  nearBottom.value = true
  await nextTick()
  scrollToEnd()
})

function askClear() {
  if (confirmClear.value) {
    confirmClear.value = false
    clearTimeout(clearTimer)
    clearActiveConversation()
    return
  }
  confirmClear.value = true
  clearTimeout(clearTimer)
  clearTimer = setTimeout(() => (confirmClear.value = false), 2600)
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && !lightbox.value && sidebarOpen.value) {
    sidebarOpen.value = false
  }
}

onMounted(() => {
  checkBackend()
  switchSession(activeId.value)
  window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  clearTimeout(clearTimer)
})
</script>

<template>
  <div class="shell">
    <SideBar />
    <div v-if="sidebarOpen" class="scrim" @click="sidebarOpen = false" />

    <main class="main">
      <header class="topbar">
        <button class="icon-btn menu-btn" aria-label="打开订单夹" @click="sidebarOpen = true">
          <Icon name="menu" :size="18" />
        </button>
        <span class="topbar-title">{{ session?.title ?? '私厨' }}</span>
        <span class="ticket-no">{{ ticketNo }}</span>
        <span v-if="messages.length" class="topbar-count">{{ messages.length }} 条</span>
        <span class="topbar-actions">
          <button class="btn btn-ghost btn-sm" title="导出本单为 Markdown" @click="exportConversation">
            <Icon name="download" :size="14" /> <span>导出</span>
          </button>
          <button
            class="btn btn-sm"
            :class="confirmClear ? 'btn-danger' : 'btn-ghost'"
            :disabled="!messages.length && !confirmClear"
            title="清空本单对话（点两次确认）"
            @click="askClear"
          >
            <Icon name="trash" :size="14" /> <span>{{ confirmClear ? '确认清空？' : '清空' }}</span>
          </button>
        </span>
      </header>

      <div ref="chatScroll" class="chat-scroll" @scroll="onScroll">
        <div class="chat-inner">
          <div v-if="loadingHistory" class="history-loading">
            <span class="cooking">
              <svg class="steam" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
                <path d="M4 13c0-2 1.4-2 1.4-4S4 7 4 5" />
                <path d="M8 13c0-2 1.4-2 1.4-4S8 7 8 5" />
                <path d="M12 13c0-2 1.4-2 1.4-4S12 7 12 5" />
              </svg>
              正在翻找这张订单…
            </span>
          </div>

          <EmptyState v-else-if="!messages.length" @fill="(t) => composer?.fill(t)" />

          <template v-else>
            <ChatMessage v-for="m in messages" :key="m.id" :message="m" />
          </template>
        </div>

        <button v-if="!nearBottom && messages.length" class="scroll-fab" aria-label="回到底部" title="回到底部" @click="scrollToEnd(true)">
          <Icon name="down" :size="16" />
        </button>
      </div>

      <Composer ref="composer" />
    </main>

    <dialog
      ref="lightboxDialog"
      class="lightbox-dialog"
      closedby="any"
      aria-label="查看食材照片"
      @close="onLightboxClose"
      @pointerdown="onLightboxPointerDown"
      @pointerup="onLightboxPointerUp"
    >
      <div v-if="lightbox" class="lightbox-frame">
        <img :src="lightbox" alt="食材照片大图" />
        <button type="button" class="lightbox-close" aria-label="关闭大图" @click="lightboxDialog?.close()">
          <Icon name="x" :size="16" />
        </button>
      </div>
    </dialog>

    <ToastHost />
  </div>
</template>