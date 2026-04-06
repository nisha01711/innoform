import { useNavigate } from 'react-router-dom'

function BottomNav({ active = 'home' }) {
  const navigate = useNavigate()

  const items = [
    { key: 'home', label: 'Home', action: () => navigate('/home') },
    { key: 'explore', label: 'Explore', action: () => window.alert('Explore is coming soon.') },
    { key: 'projects', label: 'Projects', action: () => window.alert('Projects screen is coming soon.') },
    { key: 'profile', label: 'Profile', action: () => window.alert('Profile screen is coming soon.') },
  ]

  return (
    <nav className="fixed bottom-4 left-1/2 z-40 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-2xl border border-white/70 bg-white/90 px-2 py-2 shadow-lg shadow-slate-300/60 backdrop-blur">
      <ul className="grid grid-cols-4 gap-1">
        {items.map((item) => {
          const isActive = active === item.key
          return (
            <li key={item.key}>
              <button
                type="button"
                onClick={item.action}
                className={`w-full rounded-xl px-2 py-2 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-teal-500 text-white shadow shadow-teal-200'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

export default BottomNav