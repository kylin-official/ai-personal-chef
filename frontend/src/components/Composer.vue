<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import Icon from './Icon.vue'
import { uploadImage } from '../api'
import { backend, draft, sendMessage, stopStreaming, streaming, toast } from '../store'

interface Attachment {
  key: number
  name: string
  preview: string
  url: string
  status: 'uploading' | 'done'
}

const attachments = ref<Attachment[]>([])
const textarea = ref<HTMLTextAreaElement | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const dragover = ref(false)
let seq = 0
let dragDepth = 0

const canSend = () =>
  !streaming.value &&
  (draft.value.trim().length > 0 || attachments.value.some((a) => a.status === 'done')) &&
  !attachments.value.some((a) => a.status === 'uploading')

function autogrow() {
  if (typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content')) return
  const el = textarea.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, 168)}px`
}
watch(draft, () => nextTick(autogrow))

function fill(text: string) {
  draft.value = text
  nextTick(() => {
    autogrow()
    textarea.value?.focus()
  })
}
defineExpose({ fill, focus: () => textarea.value?.focus() })

async function handleFiles(files: FileList | File[]) {
  for (const file of Array.from(files)) {
    if (!file.type.startsWith('image/')) {
      toast('info', `「${file.name}」不是图片，已跳过`)
      continue
    }
    if (file.size > 10 * 1024 * 1024) {
      toast('error', `「${file.name}」超过 10MB，请压缩后再传`)
      continue
    }
    const key = ++seq
    const preview = URL.createObjectURL(file)
    attachments.value.push({ key, name: file.name, preview, url: '', status: 'uploading' })
    try {
      const url = await uploadImage(file)
      const item = attachments.value.find((a) => a.key === key)
      if (item) {
        item.url = url
        item.status = 'done'
      }
    } catch (e) {
      attachments.value = attachments.value.filter((a) => a.key !== key)
      URL.revokeObjectURL(preview)
      toast('error', `图片上传失败：${(e as Error).message}`)
    }
  }
}

function removeAttachment(key: number) {
  const item = attachments.value.find((a) => a.key === key)
  if (item) URL.revokeObjectURL(item.preview)
  attachments.value = attachments.value.filter((a) => a.key !== key)
}

function onPick(e: Event) {
  const input = e.target as HTMLInputElement
  if (input.files?.length) handleFiles(input.files)
  input.value = ''
}

function onPaste(e: ClipboardEvent) {
  const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'))
  if (files.length) {
    e.preventDefault()
    handleFiles(files)
  }
}

function onDrop(e: DragEvent) {
  dragDepth = 0
  dragover.value = false
  if (e.dataTransfer?.files?.length) {
    e.preventDefault()
    handleFiles(e.dataTransfer.files)
  }
}
function onDragEnter(e: DragEvent) {
  if (e.dataTransfer?.types.includes('Files')) {
    dragDepth++
    dragover.value = true
  }
}
function onDragLeave() {
  dragDepth = Math.max(0, dragDepth - 1)
  if (!dragDepth) dragover.value = false
}

function submit() {
  if (!canSend()) return
  const urls = attachments.value.filter((a) => a.status === 'done').map((a) => a.url)
  const text = draft.value
  draft.value = ''
  for (const a of attachments.value) URL.revokeObjectURL(a.preview)
  attachments.value = []
  nextTick(autogrow)
  sendMessage(text, urls)
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) {
    if (e.isComposing || e.keyCode === 229) return
    e.preventDefault()
    submit()
  }
}
</script>

<template>
  <div class="composer-wrap">
    <div class="composer">
      <div
        class="composer-box"
        :class="{ dragover }"
        @dragenter="onDragEnter"
        @dragover.prevent
        @dragleave="onDragLeave"
        @drop="onDrop"
      >
        <div v-if="dragover" class="drop-hint" aria-hidden="true">
          <Icon name="image" :size="18" />
          <span>松开即可添加食材照片</span>
        </div>

        <div v-if="attachments.length" class="attach-row">
          <div v-for="a in attachments" :key="a.key" class="attach-item">
            <img :src="a.preview" :alt="a.name" />
            <span v-if="a.status === 'uploading'" class="attach-loading">
              <span class="spin"><Icon name="refresh" :size="16" /></span>
            </span>
            <button type="button" class="remove" aria-label="移除图片" title="移除图片" @click="removeAttachment(a.key)">
              <Icon name="x" :size="11" />
            </button>
          </div>
        </div>

        <label for="composer-input" class="sr-only">输入食材或烹饪需求</label>
        <textarea
          id="composer-input"
          ref="textarea"
          v-model="draft"
          class="composer-input"
          rows="1"
          placeholder="报一下手头的食材，或粘贴 / 拖入冰箱照片…"
          @keydown="onKeydown"
          @paste="onPaste"
        />

        <div class="composer-bar">
          <button type="button" class="icon-btn" aria-label="上传食材照片" title="上传食材照片（支持粘贴 / 拖拽）" @click="fileInput?.click()">
            <Icon name="image" :size="17" />
          </button>
          <input ref="fileInput" type="file" accept="image/*" multiple hidden @change="onPick" />

          <span class="composer-hint">
            <span v-if="streaming" class="cooking" style="font-size:10.5px">
              <svg class="steam" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
                <path d="M4 13c0-2 1.4-2 1.4-4S4 7 4 5" />
                <path d="M8 13c0-2 1.4-2 1.4-4S8 7 8 5" />
                <path d="M12 13c0-2 1.4-2 1.4-4S12 7 12 5" />
              </svg>
              掌勺中
            </span>
            <span class="keys">Enter 发送 · Shift+Enter 换行</span>
          </span>

          <button v-if="streaming" type="button" class="btn stop-btn" @click="stopStreaming">
            <Icon name="stop" :size="13" /> 停火
          </button>
          <button v-else type="button" class="btn btn-primary send-btn" :disabled="!canSend()" @click="submit">
            <Icon name="send" :size="14" /> 下订单
          </button>
        </div>
      </div>

      <div class="composer-note">
        <span class="dot" :class="backend" />
        <span v-if="backend === 'online'">食谱来自实时网络检索，出处见回复内链接</span>
        <span v-else-if="backend === 'offline'">后端未接通：请确认 FastAPI 已在 127.0.0.1:8000 启动</span>
        <span v-else>正在检测后端连接…</span>
      </div>
    </div>
  </div>
</template>