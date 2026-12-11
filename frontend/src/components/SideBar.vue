<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import Icon from './Icon.vue'
import {
  activeId, backend, checkBackend, createSession, deleteSession,
  renameSession, sessions, sidebarOpen, switchSession,
} from '../store'

const query = ref('')
const editingId = ref('')
const editTitle = ref('')
const confirmId = ref('')
let confirmTimer: ReturnType<typeof setTimeout> | undefined

onBeforeUnmount(() => clearTimeout(confirmTimer))

const TABS = ['c-tomato', 'c-saffron', 'c-basil', 'c-blueberry', 'c-plum']

const vFocus = { mounted: (el: HTMLInputElement) => el.focus() }

const filtered = computed(() => {
  const list = [...sessions.value].sort((a, b) => b.updatedAt - a.updatedAt)
  const q = query.value.trim().toLowerCase()
  return q ? list.filter((s) => s.title.toLowerCase().includes(q)) : list
})

function relTime(ts: number): string {
  const diff = Date.now() - ts
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
  const d = new Date(ts)
  const today = new Date()
  if (d.toDateString() === new Date(today.getTime() - 86_400_000).toDateString()) return '昨天'
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

function startEdit(id: string, title: string) {
  editingId.value = id
  editTitle.value = title
}
function onEditEnter(e: KeyboardEvent, id: string) {
  if (e.isComposing || e.keyCode === 229) return
  commitEdit(id)
}
function commitEdit(id: string) {
  renameSession(id, editTitle.value)
  editingId.value = ''
}
function askDelete(id: string) {
  if (confirmId.value === id) {
    confirmId.value = ''
    clearTimeout(confirmTimer)
    deleteSession(id)
    return
  }
  confirmId.value = id
  clearTimeout(confirmTimer)
  confirmTimer = setTimeout(() => (confirmId.value = ''), 2600)
}

const statusText = computed(() =>
  backend.value === 'online' ? '灶火已接通' : backend.value === 'offline' ? '后端未接通' : '检查灶火…',
)
</script>

<template>
  <aside class="sidebar" :class="{ open: sidebarOpen }">
    <div class="brand">
      <div class="brand-mark"><Icon name="hat" :size="22" /></div>
      <div>
        <div class="brand-name">私厨</div>
        <div class="brand-sub">PERSONAL CHIEF</div>
      </div>
    </div>

    <div class="side-new">
      <button class="btn" @click="createSession">
        <Icon name="plus" /> 新开一单
      </button>
    </div>

    <div class="side-search">
      <label class="search-box">
        <Icon name="search" :size="14" />
        <input v-model="query" type="text" placeholder="搜索订单…" aria-label="搜索会话" />
        <button v-if="query" class="icon-btn" style="width:20px;height:20px" aria-label="清除搜索" @click="query = ''">
          <Icon name="x" :size="12" />
        </button>
      </label>
    </div>

    <div class="side-label">订单夹 · {{ filtered.length }}</div>

    <div class="side-list side-scroll">
      <div v-if="!filtered.length" class="side-empty">
        {{ query ? '没有匹配的订单' : '还没有订单，新开一单吧' }}
      </div>
      <div
        v-for="(s, i) in filtered"
        :key="s.id"
        class="stub"
        :class="{ active: s.id === activeId }"
        role="button"
        tabindex="0"
        @click="switchSession(s.id)"
        @keydown.enter="switchSession(s.id)"
      >
        <span class="stub-tab" :class="TABS[i % TABS.length]" />
        <span class="stub-body">
          <input
            v-if="editingId === s.id"
            v-model="editTitle"
            v-focus
            class="stub-title"
            style="width:100%;border:1px solid var(--saffron);border-radius:3px;background:var(--card);color:var(--ink);padding:2px 5px;font-size:12.5px;outline:none"
            maxlength="30"
            aria-label="重命名会话"
            @click.stop
            @keydown.enter="onEditEnter($event, s.id)"
            @keydown.esc="editingId = ''"
            @blur="commitEdit(s.id)"
          />
          <span v-else class="stub-title">{{ s.title }}</span>
          <span class="stub-meta">
            <span>NO.{{ s.id.slice(0, 6).toUpperCase() }}</span>
            <span>·</span>
            <span>{{ relTime(s.updatedAt) }}</span>
          </span>
        </span>
        <button v-if="confirmId === s.id" class="stub-confirm" title="确认删除该会话" @click.stop="askDelete(s.id)">再点确认</button>
        <span v-else class="stub-actions">
          <button class="icon-btn" aria-label="重命名" title="重命名" @click.stop="startEdit(s.id, s.title)">
            <Icon name="edit" :size="13" />
          </button>
          <button class="icon-btn danger" aria-label="删除会话" title="删除（点两次确认）" @click.stop="askDelete(s.id)">
            <Icon name="trash" :size="13" />
          </button>
        </span>
      </div>
    </div>

    <div class="side-foot">
      <span class="dot" :class="backend" />
      <span>{{ statusText }}</span>
      <button class="icon-btn" aria-label="重新检测后端" title="重新检测后端" @click="checkBackend">
        <Icon name="refresh" :size="13" />
      </button>
    </div>
  </aside>
</template>