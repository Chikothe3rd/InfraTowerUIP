import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/auth-store'
import { isDemo } from '../services/api'

const DEMO_PASSWORD = 'infratel2026'

export default function LoginPage() {
  const navigate = useNavigate()
  const { login, isAuthenticated, error, isLoading } = useAuthStore()
  const [username, setUsername] = useState('operator')
  const [password, setPassword] = useState(DEMO_PASSWORD)

  useEffect(() => {
    if (isAuthenticated) navigate('/')
  }, [isAuthenticated, navigate])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    try {
      await login(username, password)
    } catch {
      // The store keeps the message, and it is shown below.
    }
  }

  return (
    <main className="login">
      <form onSubmit={submit}>
        <h1>InfraTower</h1>
        <p>Power, fuel and security for every telecom tower, on one screen.</p>
        <fieldset>
          <legend>Sign in as</legend>
          <label><input type="radio" name="role" checked={username === 'operator'} onChange={() => setUsername('operator')} /> Operator: live sites and alerts</label>
          <label><input type="radio" name="role" checked={username === 'admin'} onChange={() => setUsername('admin')} /> Administrator: reports and audit log</label>
        </fieldset>
        <label className="login-field">Password
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} required />
        </label>
        {error && <p role="alert" className="login-error">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={isLoading}>{isLoading ? 'Signing in…' : 'Sign in'}</button>
        {isDemo && <p>This demo uses made-up data. The password is filled in for you.</p>}
      </form>
    </main>
  )
}
