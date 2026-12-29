import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import ChangeAdminCredentialsModal from '../components/admin/ChangeAdminCredentialsModal'

/* ── SVG Icons ──────────────────────────────────────────────── */
const IconShield = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <path d="M9 12l2 2 4-4" />
  </svg>
)

const IconUser = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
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

const IconShieldBtn = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <path d="M9 12l2 2 4-4" />
  </svg>
)

export default function AdminLoginPage() {
  const navigate = useNavigate()
  const { login } = useAuth()

  const [form, setForm]                 = useState({ username: '', password: '' })
  const [error, setError]               = useState('')
  const [loading, setLoading]           = useState(false)
  const [showPwd, setShowPwd]           = useState(false)
  const [showChangeCredsModal, setShowChangeCredsModal] = useState(false)

  const handleChange = (e) =>
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const user = await login(form.username.trim(), form.password)
      if (user.role === 'ADMIN') {
        navigate('/admin')
      } else {
        setError('Access denied. Account is not registered as an Admin.')
      }
    } catch (err) {
      console.error('Admin Login Error:', err)
      setError('Invalid admin username or password.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page-light auth-bg-mint">
      {/* ── Brand header above card ── */}
      <header className="auth-brand-header">
        <h1 className="auth-brand-title">MealMate</h1>
        <p className="auth-brand-tagline">Made with Love, Delivered Fresh</p>
      </header>

      {/* ── White card ── */}
      <div className="auth-card-light">
        {/* Shield icon badge */}
        <div className="auth-icon-badge badge-green">
          <IconShield />
        </div>

        <h2 className="auth-card-title">Admin Portal</h2>
        <p className="auth-card-subtitle">
          Restricted access — authorised personnel only
        </p>

        {error && <div className="auth-alert-error">{error}</div>}

        <form className="auth-form-light" onSubmit={handleSubmit}>
          {/* Username */}
          <div>
            <label className="auth-field-label" htmlFor="admin-username">
              Username
            </label>
            <div className="auth-input-wrap">
              <span className="auth-input-icon"><IconUser /></span>
              <input
                id="admin-username"
                name="username"
                type="text"
                autoComplete="username"
                className="auth-input-light focus-green"
                placeholder="Enter admin username"
                value={form.username}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          {/* Password */}
          <div>
            <label className="auth-field-label" htmlFor="admin-password">
              Password
            </label>
            <div className="auth-input-wrap">
              <span className="auth-input-icon"><IconLock /></span>
              <input
                id="admin-password"
                name="password"
                type={showPwd ? 'text' : 'password'}
                autoComplete="current-password"
                className="auth-input-light focus-green has-right-icon"
                placeholder="Enter admin password"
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
            id="admin-login-submit"
            type="submit"
            className="auth-btn-pill btn-green"
            disabled={loading}
          >
            {loading
              ? <span className="auth-spinner" />
              : <><IconShieldBtn /> Sign In as Admin</>
            }
          </button>

          {/* Change Credentials option */}
          <div style={{ textAlign: 'center', marginTop: '1rem' }}>
            <button
              type="button"
              onClick={() => setShowChangeCredsModal(true)}
              style={{
                background: 'none', border: 'none', color: '#059669',
                fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer',
                display: 'inline-flex', alignItems: 'center', gap: 6,
                textDecoration: 'underline'
              }}
            >
              🔑 Change Admin Credentials
            </button>
          </div>
        </form>

        {/* Back link */}
        <p className="auth-link-text link-green" style={{ marginTop: '1.25rem' }}>
          <Link to="/">← Back to role selection</Link>
        </p>
      </div>

      {/* Change Credentials Modal */}
      {showChangeCredsModal && (
        <ChangeAdminCredentialsModal
          show={showChangeCredsModal}
          onClose={() => setShowChangeCredsModal(false)}
          onCredentialsChanged={({ new_username, new_password }) => {
            setForm({ username: new_username, password: new_password })
          }}
        />
      )}

      {/* Footer */}
      <p className="auth-page-footer">
        © 2026 MealMate Nourishing Moments. All Rights Reserved.
      </p>
    </div>
  )
}
