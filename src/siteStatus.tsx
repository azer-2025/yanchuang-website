import {Component, type ReactNode} from 'react'
import {Button, EmptyState, Skeleton, Toast} from './components/ui/primitives'
import './site-status.css'

type Scope = 'page' | 'section'

export function SiteLoading({scope = 'page', label = '正在加载…'}: {scope?: Scope; label?: string}) {
  return <div className="site-status" data-scope={scope} role="status">
    <Skeleton/>
    <span>{label}</span>
  </div>
}

const messages = {
  'not-found': ['404', '找不到这个页面', '链接可能有误，或页面已移除。'],
  error: ['500', '页面暂时无法显示', '请稍后重试。'],
  empty: ['', '暂无内容', '请稍后再来看看。'],
}

type StatusProps = {
  kind: keyof typeof messages
  scope?: Scope
  title?: string
  description?: string
  onRetry?: () => void
  retryLabel?: string
  homeHref?: string
}

export function SiteStatus({kind, scope = 'page', title, description, onRetry, retryLabel = '重试', homeHref}: StatusProps) {
  const [code, defaultTitle, defaultDescription] = messages[kind]
  const page = scope === 'page'
  const showLink = page || Boolean(homeHref) || kind === 'not-found'
  const Heading = page ? 'h1' : 'h2'
  const retry = onRetry ?? (kind === 'error' ? () => window.location.reload() : undefined)
  return <EmptyState className="site-status" data-scope={scope} code={code} error={kind === 'error'} heading={Heading}
    title={title ?? (!page && kind === 'error' ? '这部分内容暂时无法显示' : defaultTitle)}
    description={description ?? defaultDescription}>
    {(retry || showLink) && <div className="site-status-actions">
      {retry && <Button onClick={retry}>{retryLabel}</Button>}
      {showLink && <a href={homeHref ?? '/'}>{homeHref === '/cases' ? '浏览项目案例' : '返回首页'}</a>}
    </div>}
  </EmptyState>
}

export function SiteFallbackNotice({onRetry, busy = false, message = '正在显示缓存内容，部分信息可能不是最新的。'}: {
  onRetry: () => void; busy?: boolean; message?: string
}) {
  return <Toast className="site-fallback-notice" action={<Button busy={busy} onClick={onRetry}>重试</Button>}>
    {busy ? '正在更新内容…' : message}
  </Toast>
}

type BoundaryProps = {
  children: ReactNode
  fallback?: (retry: () => void) => ReactNode
  resetKey?: string | number
}

export class SiteBoundary extends Component<BoundaryProps, {failed: boolean}> {
  state = {failed: false}
  static getDerivedStateFromError() { return {failed: true} }
  private retry = () => this.setState({failed: false})

  componentDidUpdate(previous: BoundaryProps) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.retry()
  }

  render() {
    if (!this.state.failed) return this.props.children
    return this.props.fallback ? this.props.fallback(this.retry) : <SiteStatus kind="error" onRetry={this.retry}/>
  }
}
