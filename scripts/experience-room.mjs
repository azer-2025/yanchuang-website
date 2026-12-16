import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { presets, keys, min, max, actual } from '../src/experiences/habitat/controls.ts'
const phone = readFileSync(new URL('./home-phone.html', import.meta.url), 'utf8')
  .replace('CONFIG', JSON.stringify({ presets, keys, min, max }))
  .replace('ACTUAL', actual.toString())
function valid(v) {
  return (
    Array.isArray(v) &&
    v.length === keys.length &&
    v.every((n, i) => Number.isInteger(n) && n >= min[i] && n <= max[i])
  )
}
export function experienceRoom() {
  const rooms = new Map()
  return {
    name: 'local-home-control',
    configureServer(vite) {
      vite.httpServer?.once('close', () => rooms.forEach((r) => r.stop()))
      vite.middlewares.use('/experience-room', async (req, res) => {
        const fail = () => {
          res.statusCode = 400
          res.end()
        }
        if (
          !/^127\.0\.0\.1:|^localhost:/.test(req.headers.host || '') ||
          (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host)
        )
          return fail()
        const key = req.url.slice(1)
        if (key) {
          const room = rooms.get(key)
          if (!room) return fail()
          if (req.method === 'DELETE' && req.headers['x-experience'] === 'home') {
            room.stop()
            return res.end()
          }
          return room.handle(req, res)
        }
        if (req.method !== 'POST' || req.headers['x-experience'] !== 'home' || rooms.size >= 12) return fail()
        const ip = Object.entries(networkInterfaces())
          .filter(([name]) => !/virtual|vmware|vethernet|docker|vbox|tailscale|utun/i.test(name))
          .sort(([a], [b]) => Number(/wlan|wi-fi|无线|^wl/i.test(b)) - Number(/wlan|wi-fi|无线|^wl/i.test(a)))
          .flatMap(([, items]) => items || [])
          .find(
            (n) =>
              !n.internal &&
              n.family === 'IPv4' &&
              /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address),
          )?.address
        if (!ip) return fail()
        let state
        try {
          state = await read(req)
          if (!valid(state)) return fail()
        } catch {
          return fail()
        }
        const token = randomUUID(),
          clients = new Set()
        const phones = new Set()
        let revision = 0
        const snapshot = () => JSON.stringify({ v: state, phones: phones.size, revision })
        function broadcast() {
          const data = 'data: ' + snapshot() + '\n\n'
          clients.forEach((c) => c.write(data))
        }
        function handle(request, response) {
          response.setHeader('Cache-Control', 'no-store')
          if (request.method === 'GET' && clients.size < 6) {
            response.writeHead(200, { 'Content-Type': 'text/event-stream' })
            clients.add(response)
            if (request.url.endsWith('/state')) phones.add(response)
            broadcast()
            response.once('close', () => {
              clients.delete(response)
              phones.delete(response)
              broadcast()
            })
            return
          }
          if (request.method === 'POST' && request.headers['x-experience'] === 'home') {
            read(request)
              .then((v) => {
                if (
                  !v ||
                  Array.isArray(v) ||
                  typeof v !== 'object' ||
                  Object.keys(v).some((k) => !/^\d$/.test(k))
                )
                  throw Error()
                const next = Object.assign([...state], v)
                if (!valid(next)) throw Error()
                state = next
                revision++
                broadcast()
                response.end(snapshot())
              })
              .catch(() => {
                response.statusCode = 400
                response.end()
              })
            return
          }
          response.statusCode = 403
          response.end()
        }
        const server = createServer((req, res) => {
          const host = ip + ':' + server.address()?.port
          if (req.headers.host === host && (!req.headers.origin || req.headers.origin === 'http://' + host)) {
            if (req.url === '/' + token && req.method === 'GET') {
              res.writeHead(200, {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'no-store',
                'Referrer-Policy': 'no-referrer',
              })
              return res.end(phone)
            }
            if (req.url === '/' + token + '/state' || (req.url === '/' + token && req.method === 'POST'))
              return handle(req, res)
          }
          res.statusCode = 404
          res.end()
        })
        function stop() {
          clearTimeout(timer)
          clearInterval(pulse)
          clients.forEach((c) => c.end('event: end\ndata: {}\n\n'))
          rooms.delete(token)
          server.close()
        }
        const pulse = setInterval(() => clients.forEach((c) => c.write(': keepalive\n\n')), 12000)
        const timer = setTimeout(stop, 30 * 60 * 1000)
        server.on('error', () => {
          stop()
          if (!res.headersSent) fail()
        })
        server.listen(0, ip, () => {
          rooms.set(token, { handle, stop })
          res.end('http://' + ip + ':' + server.address().port + '/' + token)
        })
      })
    },
  }
}
async function read(req) {
  let data = ''
  for await (const part of req) {
    data += part
    if (data.length > 128) throw Error()
  }
  const v = JSON.parse(data)

  return v
}
