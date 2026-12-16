import './skeleton.css'

function Rows({ count }: { count: number }) {
  return (
    <div className="sk-rows">
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <i />
          <div>
            <i />
            <i />
          </div>
          <i />
        </div>
      ))}
    </div>
  )
}

function Header() {
  return (
    <div className="sk-head">
      <i />
      <i />
      <i />
    </div>
  )
}

function Cards({ count }: { count: number }) {
  return (
    <div className="sk-cards">
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <i />
          <i />
        </div>
      ))}
    </div>
  )
}

function MapLayout() {
  return (
    <div className="sk-map">
      <div className="sk-orders">
        <Header />
        <i />
        <i />
        <Rows count={10} />
        <i />
      </div>
      <Cards count={4} />
      <div className="sk-trip">
        <Header />
        <i />
        <Header />
      </div>
    </div>
  )
}

export function SceneSkeleton() {
  return (
    <div className="sk-scene" role="status" aria-label="正在加载三维住宅">
      <i />
    </div>
  )
}

export function SystemSkeleton({ id }: { id: string }) {
  return (
    <div className="system-skeleton" data-app={id} role="status" aria-label="正在加载项目">
      <div aria-hidden="true">
        {id === 'jobs' && (
          <div className="sk-rail">
            <i />
            <Rows count={9} />
          </div>
        )}
        <Header />
        {id === 'route' ? (
          <MapLayout />
        ) : id === 'show' ? (
          <>
            <div className="sk-hero">
              <i />
              <i />
              <i />
              <i />
            </div>
            <div className="sk-content">
              <i />
              <Cards count={5} />
            </div>
          </>
        ) : id === 'jobs' ? (
          <div className="sk-content">
            <i />
            <Cards count={4} />
            <div className="sk-charts">
              <i />
              <i />
            </div>
            <Rows count={4} />
          </div>
        ) : (
          <div className="sk-work">
            <div className="sk-view">
              {id !== 'arm' && <Header />}
              <i />
              {id === 'plc' ? <Cards count={4} /> : <Header />}
            </div>
            <div className="sk-controls">
              <Header />
              {(id === 'home' || id === 'plc') && <Cards count={id === 'home' ? 4 : 3} />}
              {id === 'park' && <i />}
              <Rows count={id === 'park' ? 3 : 6} />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
