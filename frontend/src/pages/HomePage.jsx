import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import BottomNav from '../components/BottomNav'
import Button from '../components/Button'
import Card from '../components/Card'
import { getRecentProjects, getUser } from '../utils/storage'

function formatUpdatedAt(timestamp) {
  const time = Number(timestamp || 0)
  if (!time) {
    return 'just now'
  }

  const deltaMs = Date.now() - time
  const minutes = Math.floor(deltaMs / 60000)
  const hours = Math.floor(deltaMs / 3600000)
  const days = Math.floor(deltaMs / 86400000)

  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  if (hours < 24) return `${hours}h ago`
  if (days < 7) return `${days}d ago`

  return new Date(time).toLocaleDateString()
}

function HomePage() {
  const navigate = useNavigate()
  const [name] = useState(() => getUser()?.name || 'Designer')
  const [recentProjects] = useState(() => getRecentProjects())

  const greeting = useMemo(() => {
    const hour = new Date().getHours()
    if (hour < 12) return 'Good Morning'
    if (hour < 18) return 'Good Afternoon'
    return 'Good Evening'
  }, [])

  return (
    <main className="app-shell page-enter">
      <header className="mb-4">
        <p className="font-display text-2xl font-semibold text-slate-900">
          {greeting}, <span className="text-teal-600">{name}</span>
        </p>
        <p className="mt-1 text-sm text-slate-500">Let&apos;s build your dream interior today.</p>
      </header>

      <section className="mb-4">
        <input
          type="search"
          placeholder="Search styles, colors, ideas..."
          className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm placeholder:text-slate-400 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-200"
        />
      </section>

      <section className="space-y-4">
        <Card className="bg-gradient-to-br from-teal-500 to-cyan-500 text-white">
          <p className="font-display text-xl font-semibold">Start an AI-guided transformation</p>
          <p className="mt-2 text-sm text-white/90">Tell us your space details and get concept-ready visuals.</p>
          <Button
            className="mt-4 bg-white text-teal-700 hover:bg-teal-50 focus:ring-white"
            onClick={() => navigate('/ai-input')}
          >
            Start with AI Assistant
          </Button>
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">Manual Project</h2>
              <p className="text-sm text-slate-500">Create your project manually with custom controls.</p>
            </div>
            <button
              type="button"
              onClick={() => window.alert('Manual project flow coming soon.')}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Open
            </button>
          </div>
        </Card>
      </section>

      <section className="mt-6 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold text-slate-900">Recent Projects</h3>
          <button
            type="button"
            className="text-xs font-semibold text-teal-600 transition hover:text-teal-700"
            onClick={() => window.alert('Project history is shown below.')}
          >
            View all
          </button>
        </div>
        {recentProjects.length === 0 ? (
          <Card>
            <p className="text-sm text-slate-600">No generated projects yet. Create one with AI Assistant to see it here.</p>
          </Card>
        ) : (
          recentProjects.map((project, index) => (
            <Card
              key={project.id}
              className="animate-floatIn"
              style={{ animationDelay: `${index * 80}ms`, animationFillMode: 'backwards' }}
            >
              <p className="font-medium text-slate-800">{project.title}</p>
              <p className="mt-1 text-xs text-slate-500">
                {project.roomLengthFt}ft x {project.roomBreadthFt}ft • {project.aesthetic || 'style'}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Est. Cost: ${project.budgetEstimate || project.targetBudget || 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">Updated {formatUpdatedAt(project.updatedAt)}</p>
            </Card>
          ))
        )}
      </section>

      <BottomNav active="home" />
    </main>
  )
}

export default HomePage