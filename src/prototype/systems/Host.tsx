import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cover, systems, type System } from './catalog'
import './host.css'
import { Launcher } from './Launcher'
type Launch = { app: System; source?: Element; dark: boolean }
export function systemFromURL() {
  if (location.pathname !== '/cases') return
  const id = new URLSearchParams(location.search).get('system')
  return systems.find((x) => x.id === id)
}
function fromURL() {
  const app = systemFromURL()
  return app ? { app, dark: false } : null
}
export function SystemHost({ onLeave }: { onLeave?: () => void }) {
  const [launch, set] = useState<Launch | null>(fromURL)
  const dialog = useRef<HTMLDialogElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const last = useRef<Launch | null>(null)
  useLayoutEffect(() => {
    function click(e: MouseEvent) {
      if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
      const a = e.target instanceof Element ? e.target.closest('a') : null
      if (!a || a.origin !== location.origin || a.pathname !== '/cases' || a.target) return
      const app = systems.find((x) => x.id === new URL(a.href).searchParams.get('system'))
      if (!app || dialog.current?.open) return
      e.preventDefault()
      const section = a.closest('.blc-section')
      const cards = a.closest('.case-archive-layer')?.querySelectorAll('figure')
      const nearest = Array.from(cards || [])
        .filter((f) => f.querySelector('img')?.src.endsWith(cover(app.id)))
        .sort((x, y) => distance(x) - distance(y))[0]
      function distance(el: Element) {
        const r = el.getBoundingClientRect()
        return Math.abs(r.top + r.height / 2 - innerHeight / 2)
      }
      const source =
        a.querySelector('figure') ||
        nearest ||
        section?.querySelector('[data-pose=center] .mf-deployment-shell') ||
        a
      last.current = { app, source, dark: !!a.closest('[data-case-theme=dark],[data-dark=true]') }
      history.pushState({ ...history.state, experience: app.id }, '', a.href)
      set(last.current)
    }
    function pop() {
      const target = fromURL()
      if (!target) return close()
      const previous = last.current
      last.current = previous?.app.id === target.app.id && previous.source?.isConnected ? previous : target
      set(last.current)
    }
    document.addEventListener('click', click)
    window.addEventListener('popstate', pop)
    return () => {
      document.removeEventListener('click', click)
      window.removeEventListener('popstate', pop)
    }
  }, [])
  function close() {
    const d = dialog.current
    if (!d?.open || d.dataset.closing) return
    d.dataset.closing = 'true'
    const transition = last.current?.source ? animate(true) : Promise.resolve()
    transition.then(() => {
      d.close()
      delete d.dataset.closing
      set(null)
      onLeave?.()
    })
  }
  function exit() {
    if (dialog.current?.dataset.closing) return
    if (history.state?.experience) history.back()
    else {
      const u = new URL(location.href)
      u.searchParams.delete('system')
      u.searchParams.delete('module')
      history.replaceState(history.state, '', u)
      close()
    }
  }
  function animate(reverse: boolean) {
    const el = panel.current!,
      r = last.current?.source?.getBoundingClientRect()
    const start = r?.width
      ? 'translate(' +
        r.x +
        'px,' +
        r.y +
        'px) scale(' +
        r.width / innerWidth +
        ',' +
        r.height / innerHeight +
        ')'
      : 'scale(.96)'
    const opts: KeyframeAnimationOptions = {
      duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : reverse ? 530 : 780,
      easing: 'linear',
      direction: reverse ? 'reverse' : 'normal',
      fill: 'both',
    }
    const preview = el.querySelector<HTMLImageElement>('.sys-cover')!
    for (const node of [el, dialog.current!, preview])
      node.getAnimations().forEach((a) => a.cancel())
    preview.animate([{ opacity: 1 }, { opacity: 1, offset: 0.76 }, { opacity: 0 }], opts)
    dialog.current!.animate([{ backgroundColor: 'transparent' }, { backgroundColor: '#06142495' }], opts)
    return el
      .animate(
        [
          { transform: start, borderRadius: '38px', easing: 'cubic-bezier(.32,.02,.16,1)' },
          { transform: 'none', borderRadius: '0', offset: 0.76 },
          { transform: 'none', borderRadius: '0' },
        ],
        opts,
      )
      .finished.catch(() => {})
  }
  useLayoutEffect(() => {
    if (!launch) return
    const d = dialog.current!
    d.showModal()
    d.focus({ preventScroll: true })
    // Only a card click has a thumbnail to animate. A reload mounts the live layout directly.
    if (launch.source) animate(false)
    return () => d.close()
  }, [launch])
  return createPortal(
    <dialog
      className="sys-dialog"
      ref={dialog}
      aria-label={launch?.app.title}
      onCancel={(e) => {
        e.preventDefault()
        exit()
      }}
    >
      {launch && (
        <div ref={panel} className="sys-frame" data-dark={launch.dark}>
          {launch.source && <img className="sys-cover" src={cover(launch.app.id)} alt="" />}
          <Launcher app={launch.app} exit={exit} />
        </div>
      )}
    </dialog>,
    document.body,
  )
}
