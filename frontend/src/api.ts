import type { PresignResult, UIMessage } from './types'

const BASE = '/api/v1'

async function jsonOrThrow(res: Response): Promise<any> {
  if (!res.ok) {
    let detail = `HTTP ${res.status}`
    try {
      const body = await res.json()
      if (body?.detail) detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail)
    } catch {
      /* 非 JSON 错误体 */
    }
    throw new Error(detail)
  }
  return res.json()
}

/** 后端 /chat/stream 以 text/event-stream 返回原始文本块（非标准 SSE data: 帧），按纯文本流读取 */
export async function streamChat(
  message: string,
  imageUrl: string | null,
  threadId: string,
  onChunk: (text: string) => void,
  signal: AbortSignal,
): Promise<void> {
  const res = await fetch(`${BASE}/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, image_url: imageUrl, thread_id: threadId }),
    signal,
  })
  if (!res.ok || !res.body) {
    await jsonOrThrow(res).catch(() => undefined)
    throw new Error(`对话服务返回 HTTP ${res.status}`)
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder('utf-8')
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    const text = decoder.decode(value, { stream: true })
    if (text) onChunk(text)
  }
  const tail = decoder.decode()
  if (tail) onChunk(tail)
}

interface RawBlock {
  type?: string
  data?: string
  text?: string
  url?: string
  image_url?: { url?: string }
}

function normalizeContent(content: unknown): { text: string; images: string[] } {
  if (typeof content === 'string') return { text: content, images: [] }
  if (Array.isArray(content)) {
    const texts: string[] = []
    const images: string[] = []
    for (const block of content as RawBlock[]) {
      if (block?.type === 'image') {
        const url = block.data ?? block.url
        if (url) images.push(url)
      } else if (block?.type === 'image_url') {
        const url = block.image_url?.url ?? block.url
        if (url) images.push(url)
      } else if (block?.type === 'text') {
        const t = block.data ?? block.text
        if (t) texts.push(t)
      }
    }
    return { text: texts.join('\n'), images }
  }
  return { text: '', images: [] }
}

export async function fetchHistory(threadId: string): Promise<UIMessage[]> {
  const res = await fetch(`${BASE}/chat/messages?thread_id=${encodeURIComponent(threadId)}`)
  const body = await jsonOrThrow(res)
  const list: any[] = Array.isArray(body?.messages) ? body.messages : []
  const mapped = list
    .filter((m) => m?.role === 'user' || m?.role === 'assistant')
    .map((m, i) => {
      const { text, images } = normalizeContent(m.content)
      return {
        id: `${threadId}-h${i}`,
        role: m.role,
        text,
        images,
        ts: 0,
      } as UIMessage
    })
    .filter((m) => m.text || m.images.length)
  // checkpoint 含工具调用的中间 AIMessage，流式视图将其连成一条回复；历史还原时合并同角色连续消息保持一致
  const merged: UIMessage[] = []
  for (const m of mapped) {
    const prev = merged[merged.length - 1]
    if (prev && prev.role === m.role) {
      prev.text = [prev.text, m.text].filter(Boolean).join('\n\n')
      prev.images = [...prev.images, ...m.images]
    } else {
      merged.push({ ...m })
    }
  }
  return merged
}

export async function clearHistory(threadId: string): Promise<void> {
  const res = await fetch(`${BASE}/chat/messages?thread_id=${encodeURIComponent(threadId)}`, { method: 'DELETE' })
  await jsonOrThrow(res)
}

export async function presign(filename: string): Promise<PresignResult> {
  const res = await fetch(`${BASE}/oss/presign?filename=${encodeURIComponent(filename)}`)
  return jsonOrThrow(res)
}

export async function uploadImage(file: File): Promise<string> {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
  const filename = `chef-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
  const { uploadUrl, contentType, accessUrl } = await presign(filename)
  const put = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType || file.type || 'application/octet-stream' },
    body: file,
  })
  if (!put.ok) throw new Error(`图片上传失败（HTTP ${put.status}），请检查 OSS 配置`)
  return accessUrl
}

export async function pingBackend(): Promise<boolean> {
  try {
    const res = await fetch(`${BASE}/chat/messages?thread_id=__ping__`, { signal: AbortSignal.timeout(5000) })
    return res.ok
  } catch {
    return false
  }
}