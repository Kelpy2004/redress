import { useEffect, useState } from 'react'

export default function App() {
  const [health, setHealth] = useState({ state: 'loading' })

  useEffect(() => {
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((body) => setHealth({ state: 'up', database: body.database }))
      .catch(() => setHealth({ state: 'down' }))
  }, [])

  return (
    <main>
      <h1>Redress</h1>
      <p>Track a complaint from the first ticket to the ombudsman.</p>
      <p>
        <output>{describeHealth(health)}</output>
      </p>
    </main>
  )
}

function describeHealth(health) {
  if (health.state === 'loading') return 'Checking the API…'
  if (health.state === 'down') return 'API unreachable. Start it with npm run dev.'
  return `API up, database ${health.database}.`
}
