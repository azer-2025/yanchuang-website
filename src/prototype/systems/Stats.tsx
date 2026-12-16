export function Stats({ items }: { items: [string, string | number][] }) {
  return (
    <div className="stats">
      {items.map(([k, v], i) => (
        <div className={'tile ' + (!i ? 'stat-hero' : '')} key={k}>
          <small>{k}</small>
          <b>{v}</b>
        </div>
      ))}
    </div>
  )
}
