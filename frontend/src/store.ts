import { ref, watch } from 'vue'
import type { BackendStatus, Session, Toast, UIMessage } from './types'
import { clearHistory, fetchHistory, pingBackend, streamChat } from './api'

const LS_SESSIONS = 'chief.sessions.v1'
const LS_ACTIVE = 'chief.active.v1'

function loadSessions(): Session[] {
  try {
    const raw = localStorage.getItem(LS_SESSIONS)
    const list = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list.filter((s) => s?.id && s?.title) : []
  } catch {
    return []
  }
}

function newId(): string {
  return crypto.randomUUID()
}

export const sessions = ref<Session[]>(loadSessions())
export const activeId = ref<string>(localStorage.getItem(LS_ACTIVE) ?? '')
export const messages = ref<UIMessage[]>([])
export const loadingHistory = ref(false)
export const streaming = ref(false)
export const backend = ref<BackendStatus>('checking')
export const toasts = ref<Toast[]>([])
export const sidebarOpen = ref(false)
export const lightbox = ref<string | null>(null)
export const draft = ref('')

const historyCache = new Map<string, UIMessage[]>()
let aborter: AbortController | null = null
let toastSeq = 0

if (!sessions.value.length) {
  const s: Session = { id: newId(), title: '新的小灶', createdAt: Date.now(), updatedAt: Date.now() }
  sessions.value = [s]
  activeId.value = s.id
} else if (!sessions.value.some((s) => s.id === activeId.value)) {
  activeId.value = sessions.value[0].id
}
localStorage.setItem(LS_ACTIVE, activeId.value)

watch(
  sessions,
  (list) => {
    localStorage.setItem(LS_SESSIONS, JSON.stringify(list))
  },
  { deep: true },
)
watch(activeId, (id) => localStorage.setItem(LS_ACTIVE, id))

export function toast(kind: Toast['kind'], text: string, action?: Toast['action']) {
  const id = ++toastSeq
  toasts.value.push({ id, kind, text, action })
  setTimeout(() => dismissToast(id), action ? 5200 : 3600)
}

export function dismissToast(id: number) {
  toasts.value = toasts.value.filter((t) => t.id !== id)
}

export function activeSession(): Session | undefined {
  return sessions.value.find((s) => s.id === activeId.value)
}

function touchSession(id: string) {
  const s = sessions.value.find((x) => x.id === id)
  if (s) s.updatedAt = Date.now()
}

export async function checkBackend() {
  backend.value = 'checking'
  backend.value = (await pingBackend()) ? 'online' : 'offline'
}

export async function switchSession(id: string) {
  if (id === activeId.value && messages.value.length) {
    sidebarOpen.value = false
    return
  }
  stopStreaming()
  activeId.value = id
  sidebarOpen.value = false
  const cached = historyCache.get(id)
  if (cached) {
    messages.value = cached
    return
  }
  loadingHistory.value = true
  messages.value = []
  try {
    const list = await fetchHistory(id)
    if (activeId.value !== id) return
    historyCache.set(id, list)
    messages.value = list
  } catch (e) {
    if (activeId.value === id) {
      messages.value = []
      toast('error', `历史消息加载失败：${(e as Error).message}`)
    }
  } finally {
    if (activeId.value === id) loadingHistory.value = false
  }
}

export function createSession() {
  stopStreaming()
  const s: Session = { id: newId(), title: '新的小灶', createdAt: Date.now(), updatedAt: Date.now() }
  sessions.value.unshift(s)
  activeId.value = s.id
  messages.value = []
  historyCache.set(s.id, [])
  sidebarOpen.value = false
}

export function renameSession(id: string, title: string) {
  const s = sessions.value.find((x) => x.id === id)
  const clean = title.trim().slice(0, 30)
  if (s && clean) s.title = clean
}

export async function deleteSession(id: string) {
  const idx = sessions.value.findIndex((s) => s.id === id)
  if (idx < 0) return
  const removed = sessions.value[idx]
  const wasActive = id === activeId.value
  const cachedMsgs = historyCache.get(id) ?? (wasActive ? messages.value : [])
  if (wasActive) stopStreaming()
  sessions.value.splice(idx, 1)
  historyCache.delete(id)
  let undone = false
  const timer = setTimeout(() => {
    if (!undone) clearHistory(id).catch(() => undefined)
  }, 5200)
  if (!sessions.value.length) {
    createSession()
  } else if (wasActive) {
    const next = sessions.value[Math.min(idx, sessions.value.length - 1)]
    await switchSession(next.id)
  }
  toast('info', `已撕掉「${removed.title}」`, {
    label: '撤销',
    run: () => {
      undone = true
      clearTimeout(timer)
      sessions.value.splice(Math.min(idx, sessions.value.length), 0, removed)
      historyCache.set(id, cachedMsgs)
      if (wasActive) switchSession(id)
      toast('success', '订单已恢复')
    },
  })
}

export async function clearActiveConversation() {
  const id = activeId.value
  stopStreaming()
  const snapshot = messages.value
  const s = activeSession()
  const oldTitle = s?.title
  messages.value = []
  historyCache.set(id, [])
  if (s) s.title = '新的小灶'
  let undone = false
  const timer = setTimeout(() => {
    if (!undone) clearHistory(id).catch((e) => toast('error', `清空失败：${(e as Error).message}`))
  }, 5200)
  toast('success', '本单已清空，重新开火', {
    label: '撤销',
    run: () => {
      undone = true
      clearTimeout(timer)
      historyCache.set(id, snapshot)
      if (activeId.value === id) {
        messages.value = snapshot
        if (s && oldTitle) s.title = oldTitle
      }
      toast('success', '对话已恢复')
    },
  })
}

export function stopStreaming() {
  aborter?.abort()
  aborter = null
  streaming.value = false
  const last = messages.value[messages.value.length - 1]
  if (last?.streaming) {
    last.streaming = false
    if (!last.text) last.text = '（已停火）'
  }
}

export async function sendMessage(text: string, images: string[]) {
  const clean = text.trim()
  if ((!clean && !images.length) || streaming.value) return
  const threadId = activeId.value
  const userMsg: UIMessage = { id: newId(), role: 'user', text: clean, images, ts: Date.now() }
  messages.value.push(userMsg, { id: newId(), role: 'assistant', text: '', images: [], ts: Date.now(), streaming: true })
  // 必须取数组内的响应式代理来累加流式文本，直接改原始对象不会触发视图更新
  const chefMsg = messages.value[messages.value.length - 1]
  historyCache.set(threadId, messages.value)

  const s = activeSession()
  if (s && (s.title === '新的小灶' || !s.title)) {
    s.title = clean ? clean.slice(0, 20) : '图片食材订单'
  }
  touchSession(threadId)

  streaming.value = true
  aborter = new AbortController()
  try {
    await streamChat(clean, images[0] ?? null, threadId, (chunk) => {
      chefMsg.text += chunk
    }, aborter.signal)
    chefMsg.streaming = false
    if (!chefMsg.text) {
      chefMsg.error = '私厨没有返回内容，可能是模型或搜索服务异常，请重试'
    }
  } catch (e) {
    chefMsg.streaming = false
    if ((e as Error).name === 'AbortError') {
      if (!chefMsg.text) chefMsg.text = '（已停火）'
    } else {
      chefMsg.error = `出错了：${(e as Error).message}`
      toast('error', chefMsg.error)
    }
  } finally {
    streaming.value = false
    aborter = null
    touchSession(threadId)
    historyCache.set(threadId, messages.value)
  }
}

export function exportConversation() {
  const s = activeSession()
  if (!messages.value.length) {
    toast('info', '本单还没有内容可导出')
    return
  }
  const lines = [`# 私厨订单 · ${s?.title ?? ''}`, `> 导出时间：${new Date().toLocaleString('zh-CN')}`, '']
  for (const m of messages.value) {
    lines.push(m.role === 'user' ? '## 我的食材' : '## 私厨回复')
    for (const url of m.images) lines.push(`![食材照片](${url})`)
    if (m.text) lines.push(m.text)
    lines.push('')
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `私厨订单-${(s?.title ?? '对话').replace(/[\\/:*?"<>|]/g, '_')}.md`
  a.click()
  URL.revokeObjectURL(a.href)
  toast('success', '订单已导出为 Markdown')
}

export const INGREDIENTS = [
  '鸡蛋', '西红柿', '土豆', '鸡胸肉', '豆腐', '青椒',
  '牛肉', '虾仁', '西兰花', '蘑菇', '面条', '米饭',
  '洋葱', '胡萝卜', '菠菜', '茄子', '玉米', '三文鱼',
]

export const SAMPLE_ORDERS = [
  {
    tag: '快手晚餐',
    color: 'tomato',
    title: '冰箱只剩鸡蛋和西红柿',
    prompt: '我冰箱里只有鸡蛋和西红柿，还有一些基础调料，帮我推荐今晚能做的菜，最好 20 分钟内搞定。',
  },
  {
    tag: '健身餐',
    color: 'basil',
    title: '鸡胸肉怎么做不柴',
    prompt: '我在减脂，手头有鸡胸肉、西兰花和糙米饭，想要高蛋白低脂的做法，请推荐几道并说明营养搭配。',
  },
  {
    tag: '宴客硬菜',
    color: 'blueberry',
    title: '周末请朋友来家里吃饭',
    prompt: '周末要请两位朋友来家里吃饭，我有牛肉、土豆、洋葱和青椒，想要一桌有面子但不太复杂的菜，帮我排个菜单。',
  },
]