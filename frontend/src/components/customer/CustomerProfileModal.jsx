// src/components/customer/CustomerProfileModal.jsx
import { useEffect, useState } from 'react'
import { api } from '../../api/client'

export default function CustomerProfileModal({ show, onClose, profile, user, onProfileUpdated, isAdminEdit = false }) {
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [showSuccessPopup, setShowSuccessPopup] = useState(false)

  useEffect(() => {
    if (show) {
      document.body.style.overflow = 'hidden'
      setPhone(profile?.phone || '')
      setAddress(profile?.address || '')
      setError('')
      setSuccessMsg('')
      setShowSuccessPopup(false)
    } else {
      document.body.style.overflow = ''
    }
    return () => { document.body.style.overflow = '' }
  }, [show, profile])

  if (!show) return null

  const handleSave = async (e) => {
    e.preventDefault()
    setError('')
    setSuccessMsg('')

    const cleanPhone = phone.trim()
    if (cleanPhone && !/^\d{10}$/.test(cleanPhone)) {
      setError('Mobile number must be exactly 10 digits.')
      return
    }

    setSaving(true)
    try {
      let res
      if (isAdminEdit && profile?.id) {
        res = await api.patch(`/profiles/${profile.id}/`, { phone: cleanPhone, address: address.trim() })
      } else {
        try {
          res = await api.patch('/profiles/me/', { phone: cleanPhone, address: address.trim() })
        } catch (errMe) {
          if (profile?.id) {
            res = await api.patch(`/profiles/${profile.id}/`, { phone: cleanPhone, address: address.trim() })
          } else {
            throw errMe
          }
        }
      }

      setSuccessMsg('Profile updated successfully!')
      setShowSuccessPopup(true)
      if (onProfileUpdated) {
        onProfileUpdated(res)
      }
    } catch (err) {
      console.error('Failed to update profile:', err)
      let detail = 'Failed to update profile. Please try again.'
      if (err?.data) {
        if (typeof err.data === 'string') detail = err.data
        else if (typeof err.data === 'object') {
          detail = Object.entries(err.data)
            .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
            .join('\n')
        }
      } else if (err?.message) {
        detail = err.message
      }
      setError(detail)
    } finally {
      setSaving(false)
    }
  }

  const displayName = user?.first_name
    ? `${user.first_name} ${user.last_name || ''}`.trim()
    : (user?.username || 'Customer')

  return (
    <>
      <div
        style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(6px)',
          WebkitBackdropFilter: 'blur(6px)',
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
          }}
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div style={{
            padding: '20px 24px',
            background: 'linear-gradient(135deg, #fff7ed, #ffedd5)',
            borderBottom: '1px solid #fed7aa',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{
                width: 48, height: 48, borderRadius: '50%',
                background: '#f97316', color: '#ffffff',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 20, fontWeight: 800,
                boxShadow: '0 4px 12px rgba(249, 115, 22, 0.3)',
              }}>
                {user?.username ? user.username[0].toUpperCase() : 'C'}
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#1e293b' }}>
                  {displayName}
                </h3>
                <div style={{ fontSize: 13, color: '#ea580c', fontWeight: 600, marginTop: 2 }}>
                  Valued Subscriber
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              style={{
                background: '#ffffff', border: '1px solid #fed7aa',
                width: 34, height: 34, borderRadius: '50%', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: '#64748b', transition: 'all 0.15s',
              }}
            >
              <span className="msym">close</span>
            </button>
          </div>

          {/* Content & Form */}
          <form onSubmit={handleSave} style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
            {error && (
              <div style={{
                padding: '10px 14px', borderRadius: 12, background: '#fef2f2',
                border: '1px solid #fecaca', color: '#dc2626', fontSize: 13, fontWeight: 600,
                whiteSpace: 'pre-line',
              }}>
                {error}
              </div>
            )}

            {successMsg && (
              <div style={{
                padding: '10px 14px', borderRadius: 12, background: '#f0fdf4',
                border: '1px solid #bbf7d0', color: '#166534', fontSize: 13, fontWeight: 600,
                display: 'flex', alignItems: 'center', gap: 6,
              }}>
                <span className="msym" style={{ fontSize: 18 }}>check_circle</span>
                {successMsg}
              </div>
            )}

            {/* Read-only User details grid: Username & Email */}
            <div style={{
              display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12,
              background: '#f8fafc', padding: '12px 16px', borderRadius: 14,
              border: '1px solid #e2e8f0',
            }}>
              <div>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                  <span className="msym" style={{ fontSize: 14 }}>account_circle</span> Username
                </span>
                <span style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', display: 'block', marginTop: 2 }}>
                  @{user?.username || 'customer'}
                </span>
              </div>
              <div>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                  <span className="msym" style={{ fontSize: 14 }}>mail</span> Email
                </span>
                <span style={{ fontSize: 14, fontWeight: 600, color: '#0f172a', display: 'block', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={user?.email || 'N/A'}>
                  {user?.email || 'Not provided'}
                </span>
              </div>
            </div>

            {/* Contact Number Field */}
            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                Contact Number (10 Digits)
              </label>
              <div style={{ position: 'relative' }}>
                <span className="msym" style={{ position: 'absolute', left: 12, top: 12, color: '#94a3b8', fontSize: 18 }}>
                  call
                </span>
                <input
                  type="text"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  maxLength={10}
                  placeholder="Enter 10-digit contact number"
                  style={{
                    width: '100%', padding: '10px 12px 10px 38px',
                    borderRadius: 12, border: '1px solid #cbd5e1',
                    fontSize: 14, fontWeight: 600, color: '#0f172a',
                    outline: 'none', fontFamily: 'inherit',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>

            {/* Delivery Address Field */}
            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                Delivery Address
              </label>
              <div style={{ position: 'relative' }}>
                <span className="msym" style={{ position: 'absolute', left: 12, top: 12, color: '#94a3b8', fontSize: 18 }}>
                  location_on
                </span>
                <textarea
                  value={address}
                  onChange={e => setAddress(e.target.value)}
                  rows={3}
                  placeholder="Enter your complete delivery address"
                  style={{
                    width: '100%', padding: '10px 12px 10px 38px',
                    borderRadius: 12, border: '1px solid #cbd5e1',
                    fontSize: 14, fontWeight: 500, color: '#0f172a',
                    outline: 'none', fontFamily: 'inherit',
                    boxSizing: 'border-box', resize: 'vertical',
                  }}
                />
              </div>
            </div>

            {/* Action buttons */}
            <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
              <button
                type="button"
                onClick={onClose}
                style={{
                  flex: 1, padding: '12px', borderRadius: 12,
                  border: '1px solid #cbd5e1', background: '#f8fafc',
                  color: '#475569', fontWeight: 700, fontSize: 14, cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                style={{
                  flex: 1, padding: '12px', borderRadius: 12,
                  border: 'none', background: 'linear-gradient(135deg, #ea580c, #c2410c)',
                  color: '#ffffff', fontWeight: 700, fontSize: 14, cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(234, 88, 12, 0.3)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  opacity: saving ? 0.7 : 1,
                }}
              >
                {saving ? (
                  <>
                    <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
                    Saving...
                  </>
                ) : (
                  'Save Updates'
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Success Pop-up Box Modal */}
      {showSuccessPopup && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 99999, padding: '1rem',
        }} onClick={() => { setShowSuccessPopup(false); onClose(); }}>
          <div style={{
            width: '100%', maxWidth: '400px', padding: '1.75rem',
            background: '#ffffff', borderRadius: '24px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            textAlign: 'center', color: '#1e293b',
            animation: 'popupScaleIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
          }} onClick={e => e.stopPropagation()}>
            <div style={{
              width: 60, height: 60, borderRadius: '50%',
              background: '#f0fdf4', color: '#16a34a',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 1rem auto',
              boxShadow: '0 0 0 8px rgba(22, 163, 74, 0.1)',
            }}>
              <span className="msym filled" style={{ fontSize: 32 }}>check_circle</span>
            </div>

            <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1.3rem', fontWeight: 800, color: '#1e293b' }}>
              Profile Updated Successfully
            </h3>

            <p style={{ margin: '0 0 1.5rem 0', fontSize: '0.95rem', color: '#64748b', lineHeight: 1.5 }}>
              Your profile details (contact number & delivery address) have been updated successfully!
            </p>

            <button
              type="button"
              onClick={() => { setShowSuccessPopup(false); onClose(); }}
              style={{
                width: '100%',
                padding: '12px 20px',
                borderRadius: 12,
                border: 'none',
                background: 'linear-gradient(135deg, #16a34a, #15803d)',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: 14,
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(22, 163, 74, 0.25)',
              }}
            >
              OK, Got It
            </button>
          </div>
        </div>
      )}
    </>
  )
}
