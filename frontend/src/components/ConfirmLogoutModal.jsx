// src/components/ConfirmLogoutModal.jsx
import { useEffect } from 'react'

export default function ConfirmLogoutModal({ show, onConfirm, onCancel }) {
  useEffect(() => {
    if (show) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => { document.body.style.overflow = '' }
  }, [show])

  if (!show) return null

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 99999,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '1rem',
      }}
      onClick={onCancel}
    >
      <div
        style={{
          width: '100%', maxWidth: '400px', padding: '1.75rem',
          background: '#ffffff', borderRadius: '24px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          textAlign: 'center', color: '#1e293b',
          animation: 'popupScaleIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{
          width: 60, height: 60, borderRadius: '50%',
          background: '#fef2f2', color: '#dc2626',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 1rem auto',
        }}>
          <span className="msym filled" style={{ fontSize: 32 }}>logout</span>
        </div>

        <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1.3rem', fontWeight: 800, color: '#1e293b' }}>
          Log Out Account
        </h3>

        <p style={{ margin: '0 0 1.5rem 0', fontSize: '0.95rem', color: '#64748b', lineHeight: 1.5 }}>
          Are you sure you want to log out of your account?
        </p>

        <div style={{ display: 'flex', gap: 12 }}>
          <button
            type="button"
            onClick={onCancel}
            style={{
              flex: 1, padding: '12px', borderRadius: 12,
              border: '1px solid #cbd5e1', background: '#f8fafc',
              color: '#475569', fontWeight: 700, fontSize: 14, cursor: 'pointer',
              transition: 'background 0.15s',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            style={{
              flex: 1, padding: '12px', borderRadius: 12,
              border: 'none', background: '#dc2626',
              color: '#ffffff', fontWeight: 700, fontSize: 14, cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(220, 38, 38, 0.3)',
              transition: 'opacity 0.15s',
            }}
          >
            Yes, Log Out
          </button>
        </div>
      </div>
    </div>
  )
}
