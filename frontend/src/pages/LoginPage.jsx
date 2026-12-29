// src/pages/LoginPage.jsx  (Customer login)
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

/* ── SVG Icons ──────────────────────────────────────────────── */
const IconFork = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
    <path d="M7 2v20" />
    <path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
  </svg>
)

const IconAt = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="4" />
    <path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94" />
  </svg>
)

const IconLock = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="11" width="18" height="11" rx="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
)

const IconEye = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
)

const IconEyeOff = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
)

const IconStar = () => (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  </svg>
)

export default function LoginPage() {
  const { login }  = useAuth()
  const navigate   = useNavigate()
  const [form, setForm]     = useState({ username: '', password: '' })
  const [error, setError]   = useState('')
  const [loading, setLoading] = useState(false)
  const [showPwd, setShowPwd] = useState(false)

  const handleChange = (e) =>
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const user = await login(form.username, form.password)

      // ── Block admins from the customer portal ────────────────
      if (user.role === 'ADMIN') {
        // Clear the just-issued tokens — admin must use the admin portal
        localStorage.clear()
        setError('Admin accounts must sign in via the Admin Portal. Please go back and select "Admin".')
        setLoading(false)
        return
      }

      navigate('/dashboard')
    } catch (err) {
      setError(err.message || 'Invalid credentials')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page-light auth-bg-warm" style={{ justifyContent: 'center', padding: '2rem 1rem' }}>
      {/* ── Split card ── */}
      <div className="auth-split-container">

        {/* Left — food image panel */}
        <div className="auth-split-image">
          <img src="/food-hero.png" alt="Delicious home-cooked tiffin meal" />
          <div className="auth-split-overlay">
            <span className="auth-split-badge">
              <IconStar /> MealMate Premium
            </span>
            <h2 className="auth-split-headline">
              Made with Love,<br />Delivered Fresh
            </h2>
            <p className="auth-split-desc">
              Experience the warmth of a kitchen-fresh MealMate, curated with love
              and delivered to your doorstep every single day.
            </p>
          </div>
        </div>

        {/* Right — form panel */}
        <div className="auth-split-form-panel">
          {/* Brand row */}
          <div className="auth-brand-row">
            <div className="auth-brand-icon"><IconFork /></div>
            <span className="auth-brand-name">MealMate</span>
          </div>

          <h2 style={{ fontSize: '1.8rem', fontWeight: 800, color: '#111827', margin: '0 0 0.3rem 0', letterSpacing: '-0.5px' }}>
            Welcome Back
          </h2>
          <p style={{ fontSize: '0.9rem', color: '#6b7280', margin: '0 0 1.75rem 0' }}>
            Sign in to manage your MealMate schedule.
          </p>

          {error && <div className="auth-alert-error">{error}</div>}

          <form className="auth-form-light" onSubmit={handleSubmit}>
            {/* Username / Email */}
            <div>
              <label className="auth-field-label" style={{ textTransform: 'none', letterSpacing: 0, fontSize: '0.875rem', fontWeight: 500, color: '#374151' }}>
                Username or Email
              </label>
              <div className="auth-input-wrap">
                <span className="auth-input-icon"><IconAt /></span>
                <input
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  className="auth-input-light"
                  placeholder="Enter your email"
                  value={form.username}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="auth-field-label" style={{ textTransform: 'none', letterSpacing: 0, fontSize: '0.875rem', fontWeight: 500, color: '#374151' }}>
                Password
              </label>
              <div className="auth-input-wrap">
                <span className="auth-input-icon"><IconLock /></span>
                <input
                  id="password"
                  name="password"
                  type={showPwd ? 'text' : 'password'}
                  autoComplete="current-password"
                  className="auth-input-light has-right-icon"
                  placeholder="••••••••"
                  value={form.password}
                  onChange={handleChange}
                  required
                />
                <button
                  type="button"
                  className="auth-input-icon-right"
                  aria-label={showPwd ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPwd((v) => !v)}
                >
                  {showPwd ? <IconEyeOff /> : <IconEye />}
                </button>
              </div>
            </div>

            {/* Submit */}
            <button
              id="login-submit"
              type="submit"
              className="auth-btn-pill btn-orange"
              disabled={loading}
            >
              {loading ? <span className="auth-spinner" /> : 'Sign In →'}
            </button>
          </form>

          <p className="auth-link-text" style={{ marginTop: '1.5rem' }}>
            Don't have an account? <Link to="/register">Create one</Link>
          </p>
          <p className="auth-link-text" style={{ marginTop: '0.75rem' }}>
            <Link to="/">← Back to role selection</Link>
          </p>
        </div>
      </div>

      {/* Footer */}
      <p className="auth-page-footer" style={{ marginTop: '1.5rem', textTransform: 'none', fontSize: '0.78rem' }}>
        © 2026 MealMate Nourishing Moments. All rights reserved.
      </p>
    </div>
  )
}
