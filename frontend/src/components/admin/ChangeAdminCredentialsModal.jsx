// src/components/admin/ChangeAdminCredentialsModal.jsx
import { useEffect, useState } from 'react'
import { api } from '../../api/client'

const IconKey = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="7.5" cy="15.5" r="5.5" />
    <path d="M21 2l-9.6 9.6" />
    <path d="M15.5 7.5l3 3" />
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

const IconMail = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
    <polyline points="22,6 12,13 2,6" />
  </svg>
)

export default function ChangeAdminCredentialsModal({ show, onClose, onCredentialsChanged }) {
  const [form, setForm] = useState({
    old_username: '',
    old_password: '',
    new_username: '',
    new_password: '',
    confirm_new_password: '',
    otp: '',
  })

  const [showOldPwd, setShowOldPwd] = useState(false)
  const [showNewPwd, setShowNewPwd] = useState(false)
  const [showConfirmPwd, setShowConfirmPwd] = useState(false)

  const [sendingOtp, setSendingOtp] = useState(false)
  const [otpSentMsg, setOtpSentMsg] = useState('')
  const [timerSeconds, setTimerSeconds] = useState(0)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [showSuccessModal, setShowSuccessModal] = useState(false)

  // 5-minute countdown timer
  useEffect(() => {
    let timer = null
    if (timerSeconds > 0) {
      timer = setInterval(() => {
        setTimerSeconds((prev) => prev - 1)
      }, 1000)
    }
    return () => { if (timer) clearInterval(timer) }
  }, [timerSeconds])

  useEffect(() => {
    if (show) {
      document.body.style.overflow = 'hidden'
      setForm({ old_username: '', old_password: '', new_username: '', new_password: '', confirm_new_password: '', otp: '' })
      setError('')
      setOtpSentMsg('')
      setShowSuccessModal(false)
      setShowOldPwd(false)
      setShowNewPwd(false)
      setShowConfirmPwd(false)
    } else {
      document.body.style.overflow = ''
    }
    return () => { document.body.style.overflow = '' }
  }, [show])

  if (!show) return null

  const handleChange = (e) =>
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }))

  // Handle Send OTP
  const handleSendOtp = async () => {
    setError('')
    setOtpSentMsg('')

    if (!form.old_username.trim()) {
      setError('Please enter your current admin username first.')
      return
    }
    if (!form.old_password) {
      setError('Please enter your current admin password first.')
      return
    }

    setSendingOtp(true)
    try {
      const res = await api.post('/auth/send-admin-otp/', {
        old_username: form.old_username.trim(),
        old_password: form.old_password,
      })
      setOtpSentMsg(res.message || 'OTP sent successfully to admin Gmail. Valid for 5 minutes.')
      setTimerSeconds(300) // 5 minutes
    } catch (err) {
      console.error('Send OTP Error:', err)
      const detail = err?.data?.error || err?.message || 'Failed to send OTP. Please check your credentials.'
      setError(detail)
    } finally {
      setSendingOtp(false)
    }
  }

  // Handle Submit Change Credentials
  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    // 1. Password mismatch check (highest priority)
    if (form.new_password !== form.confirm_new_password) {
      setError('New password and Confirm new password do not match.')
      return
    }

    // 2. Minimum length check
    if (form.new_password.length < 6) {
      setError('New password must be at least 6 characters long.')
      return
    }

    // 3. Required fields check
    if (!form.old_username.trim() || !form.old_password || !form.new_username.trim() || !form.new_password || !form.confirm_new_password || !form.otp.trim()) {
      setError('All fields (current credentials, new credentials, and OTP) are required.')
      return
    }

    setSubmitting(true)
    try {
      await api.post('/auth/change-admin-credentials/', {
        old_username: form.old_username.trim(),
        old_password: form.old_password,
        new_username: form.new_username.trim(),
        new_password: form.new_password,
        otp: form.otp.trim(),
      })
      setShowSuccessModal(true)
      if (onCredentialsChanged) {
        onCredentialsChanged({ new_username: form.new_username.trim(), new_password: form.new_password })
      }
    } catch (err) {
      console.error('Change Credentials Error:', err)
      const detail = err?.data?.error || err?.message || 'Failed to update credentials. Please check your inputs.'
      setError(detail)
    } finally {
      setSubmitting(false)
    }
  }

  const formatTimer = (secs) => {
    const m = Math.floor(secs / 60)
    const s = secs % 60
    return `${m}:${s < 10 ? '0' : ''}${s}`
  }

  return (
    <>
      {/* ── Main Change Credentials Modal ── */}
      <div
        style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '1rem',
        }}
        onClick={onClose}
      >
        <div
          style={{
            width: '100%', maxWidth: '520px', background: '#ffffff',
            borderRadius: '24px', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            overflow: 'hidden', border: '1px solid #e2e8f0',
            animation: 'popupScaleIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
            maxHeight: '90vh', display: 'flex', flexDirection: 'column'
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div style={{
            padding: '20px 24px',
            background: 'linear-gradient(135deg, #ecfdf5, #d1fae5)',
            borderBottom: '1px solid #a7f3d0',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{
                width: 46, height: 46, borderRadius: '50%',
                background: '#059669', color: '#ffffff',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 4px 12px rgba(5, 150, 105, 0.3)',
              }}>
                <IconKey />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#064e3b' }}>
                  Change Admin Credentials
                </h3>
                <div style={{ fontSize: 13, color: '#047857', fontWeight: 600, marginTop: 2 }}>
                  Protected by Super Admin Email OTP
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              style={{
                background: '#ffffff', border: '1px solid #a7f3d0',
                width: 34, height: 34, borderRadius: '50%', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: '#047857', transition: 'all 0.15s',
              }}
            >
              ✕
            </button>
          </div>

          {/* Body Form */}
          <form onSubmit={handleSubmit} style={{ padding: '24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
            {error && (
              <div style={{
                padding: '10px 14px', borderRadius: 12, background: '#fef2f2',
                border: '1px solid #fecaca', color: '#dc2626', fontSize: 13, fontWeight: 600,
                whiteSpace: 'pre-line',
              }}>
                {error}
              </div>
            )}

            {otpSentMsg && (
              <div style={{
                padding: '10px 14px', borderRadius: 12, background: '#f0fdf4',
                border: '1px solid #bbf7d0', color: '#15803d', fontSize: 13, fontWeight: 600,
                display: 'flex', alignItems: 'center', gap: 8
              }}>
                <span className="msym">check_circle</span>
                <span style={{ flex: 1 }}>{otpSentMsg}</span>
              </div>
            )}

            {/* Old Username & Old Password Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>
                  Current Username
                </label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: 10, top: 11, color: '#94a3b8' }}><IconUser /></span>
                  <input
                    type="text"
                    name="old_username"
                    value={form.old_username}
                    onChange={handleChange}
                    placeholder="Old username"
                    style={{
                      width: '100%', padding: '9px 10px 9px 34px',
                      borderRadius: 10, border: '1px solid #cbd5e1',
                      fontSize: 13, fontWeight: 600, color: '#0f172a',
                      outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box'
                    }}
                    required
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>
                  Current Password
                </label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: 10, top: 11, color: '#94a3b8' }}><IconLock /></span>
                  <input
                    type={showOldPwd ? 'text' : 'password'}
                    name="old_password"
                    value={form.old_password}
                    onChange={handleChange}
                    placeholder="Old password"
                    style={{
                      width: '100%', padding: '9px 32px 9px 34px',
                      borderRadius: 10, border: '1px solid #cbd5e1',
                      fontSize: 13, fontWeight: 600, color: '#0f172a',
                      outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box'
                    }}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowOldPwd(v => !v)}
                    style={{
                      position: 'absolute', right: 8, top: 10, background: 'none',
                      border: 'none', cursor: 'pointer', color: '#64748b', padding: 0
                    }}
                  >
                    {showOldPwd ? <IconEyeOff /> : <IconEye />}
                  </button>
                </div>
              </div>
            </div>

            {/* New Username Field */}
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>
                New Username
              </label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: 10, top: 11, color: '#94a3b8' }}><IconUser /></span>
                <input
                  type="text"
                  name="new_username"
                  value={form.new_username}
                  onChange={handleChange}
                  placeholder="Enter new username"
                  style={{
                    width: '100%', padding: '9px 10px 9px 34px',
                    borderRadius: 10, border: '1px solid #cbd5e1',
                    fontSize: 13, fontWeight: 600, color: '#0f172a',
                    outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box'
                  }}
                  required
                />
              </div>
            </div>

            {/* New Password & Confirm New Password Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>
                  New Password
                </label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: 10, top: 11, color: '#94a3b8' }}><IconLock /></span>
                  <input
                    type={showNewPwd ? 'text' : 'password'}
                    name="new_password"
                    value={form.new_password}
                    onChange={handleChange}
                    placeholder="New password (min 6)"
                    style={{
                      width: '100%', padding: '9px 32px 9px 34px',
                      borderRadius: 10, border: '1px solid #cbd5e1',
                      fontSize: 13, fontWeight: 600, color: '#0f172a',
                      outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box'
                    }}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPwd(v => !v)}
                    style={{
                      position: 'absolute', right: 8, top: 10, background: 'none',
                      border: 'none', cursor: 'pointer', color: '#64748b', padding: 0
                    }}
                  >
                    {showNewPwd ? <IconEyeOff /> : <IconEye />}
                  </button>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>
                  Confirm New Password
                </label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: 10, top: 11, color: '#94a3b8' }}><IconLock /></span>
                  <input
                    type={showConfirmPwd ? 'text' : 'password'}
                    name="confirm_new_password"
                    value={form.confirm_new_password}
                    onChange={handleChange}
                    placeholder="Re-enter new password"
                    style={{
                      width: '100%', padding: '9px 32px 9px 34px',
                      borderRadius: 10, border: '1px solid #cbd5e1',
                      fontSize: 13, fontWeight: 600, color: '#0f172a',
                      outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box'
                    }}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPwd(v => !v)}
                    style={{
                      position: 'absolute', right: 8, top: 10, background: 'none',
                      border: 'none', cursor: 'pointer', color: '#64748b', padding: 0
                    }}
                  >
                    {showConfirmPwd ? <IconEyeOff /> : <IconEye />}
                  </button>
                </div>
                {form.confirm_new_password.length > 0 && (
                  form.new_password !== form.confirm_new_password ? (
                    <div style={{ color: '#dc2626', fontSize: 11, fontWeight: 700, marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span>❌</span> Passwords do not match
                    </div>
                  ) : (
                    <div style={{ color: '#16a34a', fontSize: 11, fontWeight: 700, marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span>✓</span> Passwords match
                    </div>
                  )
                )}
              </div>
            </div>

            {/* OTP Section */}
            <div style={{ background: '#f8fafc', padding: 14, borderRadius: 14, border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <IconMail /> Enter 6-Digit Email OTP
                </label>
                <button
                  type="button"
                  onClick={handleSendOtp}
                  disabled={sendingOtp || timerSeconds > 0}
                  style={{
                    padding: '6px 12px', borderRadius: 8, border: 'none',
                    background: timerSeconds > 0 ? '#e2e8f0' : 'linear-gradient(135deg, #10b981, #059669)',
                    color: timerSeconds > 0 ? '#64748b' : '#ffffff',
                    fontSize: 12, fontWeight: 700, cursor: timerSeconds > 0 ? 'not-allowed' : 'pointer',
                    boxShadow: timerSeconds > 0 ? 'none' : '0 2px 8px rgba(5, 150, 105, 0.25)',
                    display: 'flex', alignItems: 'center', gap: 4
                  }}
                >
                  {sendingOtp ? (
                    <><span className="spinner" style={{ width: 12, height: 12, borderWidth: 2 }} /> Sending...</>
                  ) : timerSeconds > 0 ? (
                    `Resend in ${formatTimer(timerSeconds)}`
                  ) : (
                    'Send OTP to Email'
                  )}
                </button>
              </div>

              <input
                type="text"
                name="otp"
                maxLength={6}
                value={form.otp}
                onChange={handleChange}
                placeholder="Enter 6-digit OTP received in Gmail"
                style={{
                  width: '100%', padding: '10px', borderRadius: 10,
                  border: '1px solid #cbd5e1', fontSize: 16, fontWeight: 800,
                  letterSpacing: 4, textAlign: 'center', color: '#0f172a',
                  outline: 'none', fontFamily: 'monospace', boxSizing: 'border-box'
                }}
                required
              />
              <p style={{ margin: '6px 0 0', fontSize: 11, color: '#64748b', textAlign: 'center' }}>
                OTP will be sent from <strong style={{ color: '#047857' }}>support.mealmate.team@gmail.com</strong> to <strong style={{ color: '#047857' }}>vijapurakasimhussain@gmail.com</strong>
              </p>
            </div>

            {/* Form Actions */}
            <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
              <button
                type="button"
                onClick={onClose}
                style={{
                  flex: 1, padding: '12px', borderRadius: 12,
                  border: '1px solid #cbd5e1', background: '#f8fafc',
                  color: '#475569', fontWeight: 700, fontSize: 14, cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                style={{
                  flex: 1, padding: '12px', borderRadius: 12,
                  border: 'none', background: 'linear-gradient(135deg, #10b981, #059669)',
                  color: '#ffffff', fontWeight: 700, fontSize: 14, cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(5, 150, 105, 0.3)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  opacity: submitting ? 0.7 : 1
                }}
              >
                {submitting ? (
                  <>
                    <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
                    Updating...
                  </>
                ) : (
                  'Change Credentials'
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* ── Success Pop-up Modal ── */}
      {showSuccessModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 99999, padding: '1rem',
        }} onClick={() => { setShowSuccessModal(false); onClose(); }}>
          <div style={{
            width: '100%', maxWidth: '420px', padding: '1.75rem',
            background: '#ffffff', borderRadius: '24px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            textAlign: 'center', color: '#1e293b',
            animation: 'popupScaleIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
          }} onClick={e => e.stopPropagation()}>
            <div style={{
              width: 60, height: 60, borderRadius: '50%',
              background: '#ecfdf5', color: '#10b981',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 1rem auto',
              boxShadow: '0 0 0 8px rgba(16, 185, 129, 0.1)',
            }}>
              <span className="msym filled" style={{ fontSize: 32 }}>check_circle</span>
            </div>

            <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1.3rem', fontWeight: 800, color: '#1e293b' }}>
              Credentials Updated Successfully!
            </h3>

            <p style={{ margin: '0 0 1.5rem 0', fontSize: '0.9rem', color: '#64748b', lineHeight: 1.5 }}>
              Your admin portal username and password have been updated successfully! Please sign in with your new credentials.
            </p>

            <button
              type="button"
              onClick={() => { setShowSuccessModal(false); onClose(); }}
              style={{
                width: '100%', padding: '12px 20px', borderRadius: 12,
                border: 'none', background: 'linear-gradient(135deg, #10b981, #059669)',
                color: '#ffffff', fontWeight: 700, fontSize: 14, cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.25)',
              }}
            >
              Sign In Now
            </button>
          </div>
        </div>
      )}
    </>
  )
}
