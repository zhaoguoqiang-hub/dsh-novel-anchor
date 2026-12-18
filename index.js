/**
 * 锚点 · DSH 宿主插件。
 *
 * 只做同源代理：
 *   /anchor-panel/api/*  -> 站点 /api/*
 *   /anchor-panel/library -> 站点 /library?embed=1
 *
 * 业务逻辑、数据、审校都在站点；插件不缓存、不持久化、不碰正文。
 */
import http from 'node:http'

const PREFIX = '/anchor-panel'
const SITE_ORIGIN = (process.env.ANCHOR_SITE_ORIGIN || process.env.AEOCC_ORIGIN || 'http://127.0.0.1:3000').replace(/\/+$/, '')
const LIBRARY_URL = `${SITE_ORIGIN}/library?embed=1`
const METHODS = new Set(['GET', 'HEAD', 'POST', 'PATCH', 'DELETE'])

function sendJSON(res, status, payload) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(payload))
}

function proxyApi(req, res) {
  const path = req.url.replace(new RegExp(`^${PREFIX}/api`), '/api')
  const headers = { accept: req.headers.accept || 'application/json' }
  if (req.headers.cookie) headers.cookie = req.headers.cookie
  if (req.headers['x-aeocc-session']) headers['x-aeocc-session'] = req.headers['x-aeocc-session']
  if (req.headers['x-aeocc-plugin']) headers['x-aeocc-plugin'] = req.headers['x-aeocc-plugin']
  if (req.headers['content-type']) headers['content-type'] = req.headers['content-type']
  if (req.headers['content-length']) headers['content-length'] = req.headers['content-length']

  const upstream = http.request(`${SITE_ORIGIN}${path}`, { method: req.method, headers, timeout: 8000 }, (up) => {
    const responseHeaders = {
      'content-type': up.headers['content-type'] || 'application/json',
      'cache-control': 'no-store',
    }
    if (up.headers['set-cookie']) responseHeaders['set-cookie'] = up.headers['set-cookie']
    res.writeHead(up.statusCode || 502, responseHeaders)
    up.pipe(res)
  })
  upstream.on('timeout', () => upstream.destroy(new Error('锚点站点接口超时')))
  upstream.on('error', (error) => {
    if (res.headersSent) return
    sendJSON(res, 502, { error: 'upstream_unreachable', message: error.message })
  })
  req.pipe(upstream)
}

async function proxyLibrary(req, res) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5000)
  try {
    const upstream = await fetch(LIBRARY_URL, { signal: controller.signal, headers: { accept: 'text/html' } })
    if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`)
    const html = await upstream.text()
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    res.end(req.method === 'HEAD' ? undefined : html)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    res.writeHead(502, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    res.end(
      `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><body style="font:14px/1.7 system-ui,-apple-system,sans-serif;padding:24px;color:#444">
<h2 style="font-size:16px">锚点站点没有响应</h2>
<p>${message}</p>
<p>请确认站点已启动：<code>${SITE_ORIGIN}</code></p>
</body></html>`,
    )
  } finally {
    clearTimeout(timer)
  }
}

export const inject = ['webServer']

export function apply(ctx) {
  const server = ctx.webServer
  if (!server || typeof server.register !== 'function') {
    ctx.logger?.('anchor-panel')?.warn('webServer 不可用，/anchor-panel 未注册')
    return
  }

  const handler = async (req, res) => {
    if (req.url.startsWith(`${PREFIX}/api/`)) {
      if (!METHODS.has(req.method)) {
        res.writeHead(405, { allow: [...METHODS].join(', ') })
        res.end()
        return
      }
      return proxyApi(req, res)
    }
    if (req.method === 'GET' || req.method === 'HEAD') return proxyLibrary(req, res)
    res.writeHead(405, { allow: 'GET, HEAD' })
    res.end()
  }

  const dispose = server.register({ kind: 'prefix', path: PREFIX, handler })
  if (typeof dispose === 'function') ctx.effect(() => dispose)
}
