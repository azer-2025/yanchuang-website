import {useEffect, useId, useRef, type ComponentProps, type ReactNode} from 'react'
import './ui.css'

export function Button({type = 'button', className = '', busy, disabled, ...props}: ComponentProps<'button'> & {busy?: boolean}) {
  return <button {...props} className={'ui-button ' + className} type={type} disabled={disabled || busy} aria-busy={busy}/>
}

export function Input({className = '', ...props}: ComponentProps<'input'>) {
  return <input {...props} className={'ui-input ' + className}/>
}

type FieldProps = Omit<ComponentProps<'input'>, 'type'>
export function Search(props: FieldProps) {
  return <Input aria-label="搜索" {...props} type="search"/>
}

export function Checkbox({className = '', ...props}: FieldProps) {
  return <input {...props} type="checkbox" className={'ui-checkbox ' + className}/>
}

export function Switch(props: FieldProps) {
  return <Checkbox {...props} role="switch"/>
}

export function Upload({className = '', ...props}: Omit<FieldProps, 'value' | 'defaultValue'>) {
  return <input {...props} className={'ui-upload ' + className} type="file"/>
}

// Mount to open. Native modal focus containment and Escape handling are preserved.
export function Dialog({className = '', ...props}: Omit<ComponentProps<'dialog'>, 'open' | 'ref'>) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return <dialog {...props} ref={ref} className={'ui-dialog ' + className}/>
}

export function Pagination({page, pages, onChange, label = '分页'}: {
  page: number; pages: number; onChange: (page: number) => void; label?: string
}) {
  if (pages < 2) return null
  return <nav aria-label={label} className="ui-pagination">
    <Button disabled={page <= 1} onClick={() => onChange(page - 1)}>上一页</Button>
    <span aria-live="polite">{page} / {pages}</span>
    <Button disabled={page >= pages} onClick={() => onChange(page + 1)}>下一页</Button>
  </nav>
}

export function Toast({children, action, onDismiss, error = false, className = ''}: {
  children: ReactNode; action?: ReactNode; onDismiss?: () => void; error?: boolean; className?: string
}) {
  return <aside className={'ui-toast ' + className}>
    <span role={error ? 'alert' : 'status'}>{children}</span>
    {action}{onDismiss && <Button aria-label="关闭提示" onClick={onDismiss}>×</Button>}
  </aside>
}

export function EmptyState({title, description, children, heading = 'h2', className = '', code, error, ...props}: {
  code?: string; error?: boolean; title: ReactNode; description?: ReactNode; children?: ReactNode; heading?: 'h1' | 'h2' | 'h3'; className?: string
} & Omit<ComponentProps<'section'>, 'title'>) {
  const Heading = heading
  return <section {...props} className={'ui-empty ' + className}>
    <div role={error ? 'alert' : 'status'}>{code && <strong>{code}</strong>}<Heading>{title}</Heading>{description && <p>{description}</p>}</div>
    {children}
  </section>
}

export function Skeleton({lines = 3}: {lines?: number}) {
  return <div aria-hidden="true" className="ui-skeleton">
    {Array.from({length: lines}, (_, i) => <span key={i}/>)}
  </div>
}

// For short non-interactive labels, not a wrapper around another focusable control.
export function Tooltip({children, text}: {children: ReactNode; text: string}) {
  const id = useId()
  return <span className="ui-tooltip" tabIndex={0} aria-describedby={id}
    onKeyDown={event => { if (event.key === 'Escape') event.currentTarget.dataset.dismissed = 'true' }}
    onFocus={event => delete event.currentTarget.dataset.dismissed}
    onPointerEnter={event => delete event.currentTarget.dataset.dismissed}>
    {children}<span role="tooltip" id={id}>{text}</span>
  </span>
}

export function Tabs({items, value, onChange, label}: {
  items: readonly {id: string; label: string; panel: ReactNode}[]
  value: string; onChange: (id: string) => void; label: string
}) {
  const id = useId()
  const selected = Math.max(0, items.findIndex(item => item.id === value))
  return <>
    <div className="ui-tabs" role="tablist" aria-label={label}>
      {items.map((item, i) => <Button key={item.id} role="tab" id={id + '-tab-' + i}
        aria-selected={i === selected} tabIndex={i === selected ? 0 : -1} aria-controls={id + '-panel-' + i}
        onClick={() => onChange(item.id)}
        onKeyDown={event => {
          const count = items.length
          const next = new Map([['Home', 0], ['End', count - 1], ['ArrowRight', (i + 1) % count], ['ArrowLeft', (i + count - 1) % count]]).get(event.key)
          if (next === undefined) return
          event.preventDefault()
          document.getElementById(id + '-tab-' + next)?.focus()
          onChange(items[next].id)
        }}>{item.label}</Button>)}
    </div>
    {items.map((item, i) => <div role="tabpanel" id={id + '-panel-' + i} key={item.id}
      aria-labelledby={id + '-tab-' + i} hidden={i !== selected} tabIndex={0}>{item.panel}</div>)}
  </>
}
