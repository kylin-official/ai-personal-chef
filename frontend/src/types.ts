export interface Session {
  id: string
  title: string
  createdAt: number
  updatedAt: number
}

export interface UIMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  images: string[]
  ts: number
  streaming?: boolean
  error?: string
}

export interface PresignResult {
  uploadUrl: string
  contentType: string
  accessUrl: string
}

export interface Toast {
  id: number
  kind: 'success' | 'error' | 'info'
  text: string
  action?: { label: string; run: () => void }
}

export type BackendStatus = 'checking' | 'online' | 'offline'