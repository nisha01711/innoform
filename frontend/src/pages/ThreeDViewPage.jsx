import { useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import Card from '../components/Card'

function ThreeDViewPage() {
  const navigate = useNavigate()

  return (
    <main className="app-shell page-enter">
      <Card>
        <h1 className="font-display text-2xl font-semibold text-slate-900">3D View</h1>
        <p className="mt-1 text-sm text-slate-500">3D immersive experience coming soon</p>

        <div className="mt-5 rounded-3xl border border-dashed border-slate-300 bg-gradient-to-br from-slate-100 to-slate-200 p-8 text-center">
          {/* Future Three.js canvas mount point */}
          <div className="mx-auto h-44 rounded-2xl bg-white/70 p-6 shadow-inner">
            <div className="h-full rounded-xl border border-slate-200 bg-slate-50" />
          </div>
          <p className="mt-4 text-sm text-slate-500">3D canvas placeholder ready for integration.</p>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <Button onClick={() => window.alert('Camera support will be enabled in future updates.')}>Enable Camera</Button>
          <Button variant="secondary" onClick={() => navigate('/home')}>
            Back to Home
          </Button>
        </div>
      </Card>
    </main>
  )
}

export default ThreeDViewPage