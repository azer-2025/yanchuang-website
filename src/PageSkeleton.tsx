import { publicRoute } from './publicHead'
import './page-skeleton.css'

function Intro() {
  return (
    <div className="ps-intro">
      <i />
      <i />
      <i />
      <i />
      <i />
      <i />
    </div>
  )
}

function Archive() {
  return (
    <>
      <div className="ps-top">
        <i />
        <i />
      </div>
      <Intro />
      <div className="ps-reel">
        {Array.from({ length: 5 }, (_, i) => (
          <i key={i} />
        ))}
      </div>
      <div className="ps-index">
        {Array.from({ length: 7 }, (_, i) => (
          <i key={i} />
        ))}
        <i />
      </div>
      <div className="ps-foot">
        <i />
        <i />
      </div>
    </>
  )
}

export function PageSkeleton({ pathname = location.pathname }: { pathname?: string }) {
  const { admin, path, zone, detail } = publicRoute(pathname)
  const kind = admin
    ? 'studio'
    : zone
      ? 'guide'
      : detail || path === '/cases' || path === '/other'
        ? 'archive'
        : 'home'
  const labels = { studio: '管理中心', guide: '专业专区', archive: '项目案例', home: '首页' }
  return (
    <div className="page-skeleton" data-page={kind} role="status" aria-label={'正在加载' + labels[kind]}>
      <div aria-hidden="true">
        {kind === 'archive' ? (
          <Archive />
        ) : kind === 'studio' ? (
          <div className="ps-form">
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
        ) : (
          <>
            <div className="ps-nav">
              <i />
              <i />
              <i />
            </div>
            {kind === 'home' ? (
              <>
                <Intro />
                <div className="ps-foot">
                  <i />
                  <i />
                </div>
              </>
            ) : (
              <>
                <i className="ps-tabs" />
                <div className="ps-hero">
                  <Intro />
                  <i />
                </div>
                <i className="ps-title" />
                <div className="ps-panels">
                  <i />
                  <i />
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export function ListSkeleton({ rows }: { rows: number }) {
  return (
    <div className="ps-list" role="status" aria-label="正在加载项目">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      ))}
    </div>
  )
}
