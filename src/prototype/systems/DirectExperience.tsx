import { useLayoutEffect } from 'react'
import { systemFromURL, SystemHost } from './Host'
import '../prototype.css'

export default function DirectExperience({ leave }: { leave: () => void }) {
  const app = systemFromURL()
  useLayoutEffect(() => {
    if (!app) return leave()
    const previous = document.title
    document.title = app.title
    return () => { document.title = previous }
  }, [app, leave])
  return app ? <SystemHost onLeave={leave} /> : null
}
