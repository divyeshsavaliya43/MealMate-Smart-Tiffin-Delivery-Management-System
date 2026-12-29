// src/components/Navbar.jsx
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import ConfirmLogoutModal from './ConfirmLogoutModal'

const IconFork = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
    <path d="M7 2v20" />
    <path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
  </svg>
)

export default function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [showLogoutModal, setShowLogoutModal] = useState(false)

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  // Determine accent color based on role
  const accentColor = user?.role === 'ADMIN' ? '#22a050' : '#F97316'

  return (
    <>
      <nav className="navbar">
        <Link to="/" className="navbar-brand">
          <span style={{
            width: 28, height: 28,
            borderRadius: 8,
            background: accentColor,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            flexShrink: 0,
          }}>
            <IconFork />
          </span>
          <span style={{ color: 'var(--text-primary)', fontWeight: 800 }}>MealMate</span>
        </Link>

        <div className="navbar-links">
          {user && (
            <>
              <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginRight: '0.5rem' }}>
                {user.first_name || user.username}
              </span>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowLogoutModal(true)}>
                Sign Out
              </button>
            </>
          )}
        </div>
      </nav>

      <ConfirmLogoutModal
        show={showLogoutModal}
        onConfirm={() => { setShowLogoutModal(false); handleLogout(); }}
        onCancel={() => setShowLogoutModal(false)}
      />
    </>
  )
}
