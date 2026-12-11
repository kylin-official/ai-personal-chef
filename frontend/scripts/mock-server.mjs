// 开发/验收用模拟后端：严格复刻 app/api/v1 的真实契约
// - /chat/stream 返回原始文本块（media_type=text/event-stream，但非标准 SSE data: 帧）
// - /chat/messages 历史中图片消息为 [{type:'image',data:url},{type:'text',data:text}] 列表形态
// - /oss/presign 返回 uploadUrl/contentType/accessUrl，前端 PUT 上传
// 仅用于前端联调验收，不属于业务后端。启动：node scripts/mock-server.mjs
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const STATIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../app/static')
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json',
}

const PORT = 8000
const threads = new Map()
const uploads = new Map()

function report(message, imageUrl) {
  const intro = imageUrl
    ? `从照片里我认出了这些食材：**${message || '鸡蛋、西红柿、青椒'}**，新鲜度不错，今天就用它们开火。\n\n`
    : `收到订单：「${message.slice(0, 40)}」。可用食材清单确认完毕，基础调味品默认已有。我先去检索了真实食谱，以下是打分结果。\n\n`
  return (
    intro +
    `### 🍽️ 今日推荐食谱（TOP 3）

**第 1 名：西红柿炒鸡蛋盖饭**
- 综合得分：9.2/10
- 推荐理由：十分钟出锅，蛋白质和维生素一次到位，米饭吸满汤汁。
- 所需食材：鸡蛋（已有）、西红柿（已有）、米饭（已有）、盐糖（已有）
- 制作步骤：
  1. 鸡蛋加少许盐打散，热油滑炒至刚凝固盛出
  2. 西红柿切块下锅炒出沙，加半勺糖
  3. 倒回鸡蛋翻匀，盖在热米饭上
- 参考来源：[下厨房 · 家常菜经典](https://www.xiachufang.com/)

**第 2 名：青椒鸡蛋炒面**
- 综合得分：8.6/10
- 推荐理由：一锅出，碳水蛋白均衡，适合赶时间的晚餐。
- 所需食材：面条（已有）、鸡蛋（已有）、青椒（已有）、生抽（已有）
- 制作步骤：
  1. 面条煮至八成熟过凉水
  2. 炒蛋盛出，青椒丝断生
  3. 下面条加生抽大火翻匀，倒回鸡蛋
- 参考来源：[美食杰 · 快手炒面](https://www.meishij.net/)

**第 3 名：番茄蛋花汤**
- 综合得分：8.1/10
- 推荐理由：低负担暖胃汤，配干粮就是一顿。
- 所需食材：西红柿（已有）、鸡蛋（已有）、香油（已有）
- 制作步骤：
  1. 西红柿炒软加水煮沸
  2. 淋入蛋液静置 5 秒再推散
  3. 点香油出锅
- 参考来源：[豆果美食 · 蛋花汤](https://www.douguo.com/)

### 💡 小贴士
- 西红柿顶部划十字烫 10 秒去皮，口感更滑。
- 鸡蛋液里加一勺温水，炒出来更嫩。

> 以上食谱均来自实时网络检索，点击来源链接可查看原做法。`
  )
}

function send(res, code, body, type = 'application/json') {
  const data = typeof body === 'string' ? body : JSON.stringify(body)
  res.writeHead(code, {
    'Content-Type': type,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  })
  res.end(data)
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`)
  const pathname = url.pathname
  if (req.method === 'OPTIONS') return send(res, 204, '')

  if (pathname === '/api/v1/chat/messages') {
    const tid = url.searchParams.get('thread_id') ?? ''
    if (req.method === 'GET') return send(res, 200, { messages: threads.get(tid) ?? [] })
    if (req.method === 'DELETE') {
      threads.delete(tid)
      return send(res, 200, { success: true })
    }
  }

  if (pathname === '/api/v1/chat/stream' && req.method === 'POST') {
    let raw = ''
    for await (const c of req) raw += c
    const { message = '', image_url = null, thread_id = 't' } = JSON.parse(raw || '{}')
    const list = threads.get(thread_id) ?? []
    list.push(
      image_url
        ? { role: 'user', content: [{ type: 'image', data: image_url }, { type: 'text', data: message }] }
        : { role: 'user', content: message },
    )
    threads.set(thread_id, list)
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Access-Control-Allow-Origin': '*',
    })
    const full = report(message, image_url)
    await new Promise((r) => setTimeout(r, 700))
    let i = 0
    const timer = setInterval(() => {
      const step = 6 + Math.floor(Math.random() * 10)
      const chunk = full.slice(i, i + step)
      i += step
      if (chunk) res.write(chunk)
      if (i >= full.length) {
        clearInterval(timer)
        list.push({ role: 'assistant', content: full })
        res.end()
      }
    }, 24)
    req.on('close', () => clearInterval(timer))
    return
  }

  if (pathname === '/api/v1/oss/presign' && req.method === 'GET') {
    const filename = url.searchParams.get('filename') ?? 'x.jpg'
    const ext = filename.split('.').pop().toLowerCase()
    const types = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp' }
    return send(res, 200, {
      uploadUrl: `/__mock_upload/${filename}`,
      contentType: types[ext] ?? 'application/octet-stream',
      accessUrl: `/__mock_img/${filename}`,
    })
  }

  if (pathname.startsWith('/__mock_upload/') && req.method === 'PUT') {
    const name = pathname.slice('/__mock_upload/'.length)
    const chunks = []
    for await (const c of req) chunks.push(c)
    uploads.set(name, { buf: Buffer.concat(chunks), type: req.headers['content-type'] ?? 'image/jpeg' })
    return send(res, 200, '')
  }

  if (pathname.startsWith('/__mock_img/')) {
    const item = uploads.get(pathname.slice('/__mock_img/'.length))
    if (!item) return send(res, 404, 'not found', 'text/plain')
    res.writeHead(200, { 'Content-Type': item.type, 'Access-Control-Allow-Origin': '*' })
    return res.end(item.buf)
  }

  // 复刻 FastAPI 的静态挂载 + SPA fallback，用于验收生产构建产物
  if (req.method === 'GET' && !pathname.startsWith('/api')) {
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '')
    const file = path.join(STATIC_DIR, rel)
    if (file.startsWith(STATIC_DIR) && fs.existsSync(file) && fs.statSync(file).isFile()) {
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' })
      return res.end(fs.readFileSync(file))
    }
    const index = path.join(STATIC_DIR, 'index.html')
    if (fs.existsSync(index)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      return res.end(fs.readFileSync(index))
    }
  }

  send(res, 404, { error: 'Not Found' })
})

server.listen(PORT, '127.0.0.1', () => console.log(`mock chief api on http://127.0.0.1:${PORT}`))