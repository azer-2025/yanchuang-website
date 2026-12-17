import { useEffect, useRef, useState } from 'react'
import { presets } from './controls'
const headers = { 'X-Experience': 'home' }
const endpoint = (address: string) => '/experience-room/' + address.split('/').pop()
const stop = (address: string) =>
  fetch(endpoint(address), { method: 'DELETE', headers, keepalive: true }).catch(() => {})
type State = { v: number[]; revision: number; phones: number }
export function useRoom() {
  const [v, set] = useState(presets.自然光),
    [room, join] = useState(''),
    [phones, count] = useState(0),
    [error, note] = useState(''),
    [busy, wait] = useState(false)
  const generation = useRef(0),
    send = useRef<(p: Record<number, number>) => void>(() => {})
  useEffect(
    () => () => {
      generation.current++
    },
    [],
  )
  useEffect(() => {
    if (!room) return
    const url = endpoint(room),
      stream = new EventSource(url)
    let active = true,
      pending = {},
      writing = false,
      latest: State = { v, revision: -1, phones: 0 }
    function sync(d: State) {
      if (d.revision >= latest.revision) latest = d
    }
    stream.onmessage = (e) => {
      const d = JSON.parse(e.data)
      sync(d)
      count(d.phones)
      note('')
      if (!writing) set(latest.v)
    }
    stream.onerror = () => {
      if (stream.readyState === 2) {
        join('')
        note('连接失效，请重新配对')
      } else note('正在重连…')
    }
    stream.addEventListener('end', () => {
      join('')
      note('本次配对已结束')
    })
    send.current = async (p) => {
      Object.assign(pending, p)
      if (writing) return
      writing = true
      while (active && Object.keys(pending).length) {
        const body = JSON.stringify(pending)
        pending = {}
        try {
          const r = await fetch(url, { method: 'POST', headers, body })
          if (!r.ok) throw Error()
          sync(await r.json())
        } catch {
          if (active) note('同步失败，请检查连接')
        }
      }
      if (active) set(latest.v)
      writing = false
    }
    function end() {
      active = false
      stream.close()
      void stop(room)
    }
    window.addEventListener('pagehide', end)
    return () => {
      window.removeEventListener('pagehide', end)
      send.current = () => {}
      end()
      count(0)
    }
  }, [room])
  async function connect() {
    note('')
    if (room) {
      join('')
      return
    }
    wait(true)
    const id = ++generation.current
    try {
      const res = await fetch('/experience-room', { method: 'POST', headers, body: JSON.stringify(v) })
      const addr = await res.text()
      if (!res.ok || !/^http:\/\/[\d.]+:\d+\/[a-f0-9-]+$/.test(addr)) throw Error()
      if (id === generation.current) join(addr)
      else void stop(addr)
    } catch {
      note('请确认电脑已连接局域网并运行本地开发服务。')
    } finally {
      wait(false)
    }
  }
  function edit(p: Record<number, number>) {
    if (busy) return
    set((old) => Object.assign([...old], p))
    send.current(p)
  }
  return { v, edit, room, phones, connect, busy, error }
}
