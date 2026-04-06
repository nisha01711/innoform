import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import Card from '../components/Card'
import Input from '../components/Input'
import { saveUser } from '../utils/storage'
import { loginUser } from '../utils/authService'

function LoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showWelcome, setShowWelcome] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const onSubmit = async (event) => {
    event.preventDefault()

    const normalizedEmail = email.trim().toLowerCase()
    const normalizedPassword = password.trim()

    setIsSubmitting(true)
    try {
      // Retry logic: try up to 3 times with delays for backend startup
      let lastError = null
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const data = await loginUser({ email: normalizedEmail, password: normalizedPassword })
          saveUser(data.user)
          setShowWelcome(true)
          setTimeout(() => {
            navigate('/home')
          }, 1300)
          return
        } catch (error) {
          lastError = error
          const hasServerResponse = Boolean(error?.response)
          if (!hasServerResponse && attempt < 3) {
            // Backend not responding, wait before retry
            await new Promise(resolve => setTimeout(resolve, 2000))
          } else {
            throw error
          }
        }
      }
      throw lastError
    } catch (error) {
      const hasServerResponse = Boolean(error?.response)
      const message = hasServerResponse
        ? (error?.response?.data?.message || 'Login failed. Please try again.')
        : 'Backend is not responding. Please make sure all services are started and try again.'
      window.alert(message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="app-shell page-enter">
      <Card className="relative overflow-hidden">
        <div className="absolute -right-12 -top-12 h-36 w-36 rounded-full bg-teal-200/50 blur-2xl" />
        <h1 className="font-display text-3xl font-semibold text-slate-900">Welcome Back</h1>
        <p className="mt-1 text-sm text-slate-500">Login to continue your AI interior journey.</p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <Input
            id="email"
            label="Email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            id="password"
            label="Password"
            type="password"
            placeholder="Enter password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Logging in...' : 'Login'}
          </Button>
        </form>

        <p className="mt-5 text-center text-sm text-slate-500">
          Don&apos;t have an account?{' '}
          <Link to="/signup" className="font-semibold text-teal-600 hover:text-teal-700">
            Sign up
          </Link>
        </p>
      </Card>

      {showWelcome && (
        <div className="welcome-burst fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
          <div className="rounded-3xl bg-white px-7 py-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 h-12 w-12 animate-pulse rounded-full bg-gradient-to-tr from-teal-400 to-cyan-500" />
            <h2 className="font-display text-xl font-semibold text-slate-900">Login Successful</h2>
            <p className="mt-1 text-sm text-slate-500">Preparing your design dashboard...</p>
          </div>
        </div>
      )}
    </main>
  )
}

export default LoginPage