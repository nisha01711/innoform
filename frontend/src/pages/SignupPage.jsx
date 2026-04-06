import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import Card from '../components/Card'
import Input from '../components/Input'
import { saveUser } from '../utils/storage'
import { signupUser } from '../utils/authService'

function SignupPage() {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSignup = async (event) => {
    event.preventDefault()
    setIsSubmitting(true)

    try {
      const data = await signupUser({ name, email, password })
      saveUser(data.user)
      navigate('/home')
    } catch (error) {
      const message = error?.response?.data?.message || 'Signup failed. Please try again.'
      window.alert(message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="app-shell page-enter">
      <Card className="relative overflow-hidden">
        <div className="absolute -left-10 top-4 h-24 w-24 rounded-full bg-amber-200/60 blur-xl" />
        <h1 className="font-display text-3xl font-semibold text-slate-900">Create Account</h1>
        <p className="mt-1 text-sm text-slate-500">Start creating personalized interior concepts.</p>

        <form onSubmit={handleSignup} className="mt-6 space-y-4">
          <Input
            id="name"
            label="Name"
            placeholder="Your full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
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
            placeholder="Create password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Creating account...' : 'Sign Up'}
          </Button>
        </form>
      </Card>
    </main>
  )
}

export default SignupPage