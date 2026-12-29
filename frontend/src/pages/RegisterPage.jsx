// src/pages/RegisterPage.jsx
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { authApi } from '../api/client'
import LegalDocModal from '../components/LegalDocModal'

/* ── SVG Icons ──────────────────────────────────────────────── */
const IconFork = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
    <path d="M7 2v20" />
    <path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
  </svg>
)

const IconUser = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
  </svg>
)

const IconAt = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
  </svg>
)

const IconLock = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="11" width="18" height="11" rx="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
)

const IconPhone = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 13a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.56 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 9.91a16 16 0 0 0 6.18 6.18l.91-.91a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
  </svg>
)

const IconPin = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
    <circle cx="12" cy="10" r="3" />
  </svg>
)

const IconEye = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
)

const IconEyeOff = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
)

/* ── Reusable field components ──────────────────────────────── */
function Field({ label, icon, rightIcon, onRightIconClick, inputProps }) {
  return (
    <div>
      <label className="auth-field-label" style={{ textTransform: 'none', letterSpacing: 0, fontSize: '0.875rem', fontWeight: 500, color: '#374151' }}>
        {label}
      </label>
      <div className="auth-input-wrap">
        {icon && <span className="auth-input-icon">{icon}</span>}
        <input
          {...inputProps}
          className={`auth-input-light${icon ? '' : ' no-icon'}${rightIcon ? ' has-right-icon' : ''}`}
        />
        {rightIcon && (
          <button type="button" className="auth-input-icon-right" onClick={onRightIconClick}>
            {rightIcon}
          </button>
        )}
      </div>
    </div>
  )
}

export default function RegisterPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const refCodeFromUrl = searchParams.get('ref') || ''

  const [form, setForm] = useState({
    username: '', email: '', first_name: '', last_name: '',
    password: '', password2: '', phone: '', address: '',
    referral_code: refCodeFromUrl
  })
  const [error, setError]   = useState('')
  const [loading, setLoading] = useState(false)
  const [showPwd, setShowPwd]   = useState(false)
  const [showPwd2, setShowPwd2] = useState(false)
  const [legalDoc, setLegalDoc] = useState(null)

  useEffect(() => {
    if (refCodeFromUrl) {
      setForm(f => ({ ...f, referral_code: refCodeFromUrl }))
    }
  }, [refCodeFromUrl])

  const handleChange = (e) =>
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    const cleanPhone = (form.phone || '').trim()
    if (!/^\d{10}$/.test(cleanPhone)) {
      setError('Mobile number must be exactly 10 digits.')
      return
    }
    if (form.password !== form.password2) {
      setError('Passwords do not match')
      return
    }
    setLoading(true)
    try {
      await authApi.register(form)
      navigate('/login', { state: { registered: true } })
    } catch (err) {
      const detail = err.data
        ? Object.entries(err.data).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join('\n')
        : err.message
      setError(detail)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page-light auth-bg-warm" style={{ padding: '2.5rem 1rem' }}>
      <div className="auth-card-light" style={{ maxWidth: 520 }}>
        {/* Brand icon */}
        <div className="auth-icon-badge badge-orange">
          <IconFork />
        </div>

        <h2 className="auth-card-title">Create Account</h2>
        <p className="auth-card-subtitle">Made with Love, Delivered Fresh</p>

        {error && (
          <div className="auth-alert-error" style={{ whiteSpace: 'pre-line' }}>{error}</div>
        )}

        <form className="auth-form-light" onSubmit={handleSubmit}>
          {/* Row 1: First Name / Last Name */}
          <div className="auth-form-grid">
            <Field
              label="First Name"
              inputProps={{ name: 'first_name', type: 'text', placeholder: 'John', value: form.first_name, onChange: handleChange }}
            />
            <Field
              label="Last Name"
              inputProps={{ name: 'last_name', type: 'text', placeholder: 'Doe', value: form.last_name, onChange: handleChange }}
            />
          </div>

          {/* Row 2: Username / Email */}
          <div className="auth-form-grid">
            <Field
              label="Username"
              icon={<IconAt />}
              inputProps={{ id: 'reg-username', name: 'username', type: 'text', placeholder: 'johndoe88', value: form.username, onChange: handleChange, required: true }}
            />
            <Field
              label="Email"
              icon={<IconAt />}
              inputProps={{ name: 'email', type: 'email', placeholder: 'john@example.com', value: form.email, onChange: handleChange }}
            />
          </div>

          {/* Row 3: Password / Confirm Password */}
          <div className="auth-form-grid">
            <Field
              label="Password"
              icon={<IconLock />}
              rightIcon={showPwd ? <IconEyeOff /> : <IconEye />}
              onRightIconClick={() => setShowPwd(v => !v)}
              inputProps={{ id: 'reg-password', name: 'password', type: showPwd ? 'text' : 'password', placeholder: '••••••••', value: form.password, onChange: handleChange, required: true }}
            />
            <Field
              label="Confirm Password"
              icon={<IconLock />}
              rightIcon={showPwd2 ? <IconEyeOff /> : <IconEye />}
              onRightIconClick={() => setShowPwd2(v => !v)}
              inputProps={{ name: 'password2', type: showPwd2 ? 'text' : 'password', placeholder: '••••••••', value: form.password2, onChange: handleChange, required: true }}
            />
          </div>

          {/* Contact Number & Referral Code */}
          <div className="auth-form-grid">
            <Field
              label="Contact Number"
              icon={<IconPhone />}
              inputProps={{ name: 'phone', type: 'text', placeholder: '+1 (555) 000-0000', value: form.phone, onChange: handleChange, required: true }}
            />
            <Field
              label="Referral Code (Optional)"
              icon={<IconUser />}
              inputProps={{ name: 'referral_code', type: 'text', placeholder: 'e.g. MM7X9K2W', value: form.referral_code, onChange: handleChange }}
            />
          </div>

          {/* Delivery Address */}
          <div>
            <label className="auth-field-label" style={{ textTransform: 'none', letterSpacing: 0, fontSize: '0.875rem', fontWeight: 500, color: '#374151' }}>
              Delivery Address
            </label>
            <div className="auth-input-wrap" style={{ alignItems: 'flex-start' }}>
              <span className="auth-input-icon" style={{ top: '0.85rem' }}><IconPin /></span>
              <textarea
                name="address"
                className="auth-input-light textarea-field"
                placeholder="Street name, Apartment, City, Postal Code"
                value={form.address}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          {/* Submit */}
          <button
            id="register-submit"
            type="submit"
            className="auth-btn-pill btn-orange"
            disabled={loading}
          >
            {loading ? <span className="auth-spinner" /> : 'Create Account →'}
          </button>
        </form>

        <p className="auth-link-text" style={{ marginTop: '1.25rem' }}>
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </div>

    </div>
  )
}
