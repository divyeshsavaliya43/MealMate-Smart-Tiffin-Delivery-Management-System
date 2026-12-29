// src/pages/RoleSelectPage.jsx
// Landing page: user picks Admin or Customer before logging in.

import { useNavigate } from 'react-router-dom'

export default function RoleSelectPage() {
  const navigate = useNavigate()

  return (
    <div className="rs-page">
      {/* Ambient background orbs */}
      <div className="rs-orb rs-orb-1" />
      <div className="rs-orb rs-orb-2" />

      {/* Branding header — above the card */}
      <header className="rs-header">
        <h1 className="rs-brand">MealMate</h1>
        <p className="rs-slogan">Made with Love, Delivered Fresh</p>
      </header>

      {/* Glass card */}
      <main className="rs-card-wrapper">
        <div className="rs-glass-card">

          {/* Icon + intro */}
          <div className="rs-intro">
            <div className="rs-shield-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
                strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L3 7v5c0 5.25 3.75 10.15 9 11.25C17.25 22.15 21 17.25 21 12V7L12 2z" />
              </svg>
            </div>
            <div className="rs-intro-text">
              <h2 className="rs-intro-title">Welcome Back</h2>
              <p className="rs-intro-desc">Choose your portal to continue</p>
            </div>
          </div>

          {/* Role selection */}
          <div className="rs-roles">
            {/* Admin */}
            <button
              id="role-admin"
              className="rs-role-btn rs-role-admin"
              onClick={() => navigate('/admin-login')}
            >
              <span className="rs-role-icon-wrap rs-role-icon-admin">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                  strokeLinecap="round" strokeLinejoin="round" className="rs-role-svg">
                  <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/>
                </svg>
              </span>
              <div className="rs-role-info">
                <span className="rs-role-title">Admin</span>
                <span className="rs-role-desc">Manage orders, customers &amp; operations</span>
              </div>
              <span className="rs-role-arrow">→</span>
            </button>

            {/* Customer */}
            <button
              id="role-customer"
              className="rs-role-btn rs-role-customer"
              onClick={() => navigate('/login')}
            >
              <span className="rs-role-icon-wrap rs-role-icon-customer">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                  strokeLinecap="round" strokeLinejoin="round" className="rs-role-svg">
                  <path d="M20 7H4a2 2 0 00-2 2v6a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2z"/>
                  <path d="M16 21V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v16"/>
                </svg>
              </span>
              <div className="rs-role-info">
                <span className="rs-role-title">Customer</span>
                <span className="rs-role-desc">View meals, track delivery &amp; chat</span>
              </div>
              <span className="rs-role-arrow">→</span>
            </button>
          </div>

        </div>

        {/* Footer */}
        <footer className="rs-footer">
          <p>© 2026 MealMate · Nourishing Moments</p>
        </footer>
      </main>
    </div>
  )
}
