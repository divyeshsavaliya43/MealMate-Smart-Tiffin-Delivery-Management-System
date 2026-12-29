import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import LoginPage         from './pages/LoginPage'
import RegisterPage      from './pages/RegisterPage'
import CustomerDashboard from './pages/CustomerDashboard'
import AdminDashboard    from './pages/AdminDashboard'
import RoleSelectPage    from './pages/RoleSelectPage'
import AdminLoginPage    from './pages/AdminLoginPage'

// ── Protected route: redirects to /login if not authenticated ────────
function ProtectedRoute({ children, allowedRole }) {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="loading-page">
        <span className="spinner" style={{ width: 36, height: 36 }} />
        <p>Loading…</p>
      </div>
    )
  }

  if (!user) return <Navigate to="/login" replace />
  if (allowedRole && user.role !== allowedRole) return <Navigate to="/" replace />
  return children
}

// ── Root redirect based on role ───────────────────────────────────────
function RootRedirect() {
  const { user, loading } = useAuth()
  if (loading) return null
  if (!user)              return <Navigate to="/login"     replace />
  if (user.role === 'ADMIN') return <Navigate to="/admin" replace />
  return <Navigate to="/dashboard" replace />
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public */}
          <Route path="/"           element={<RoleSelectPage />}   />
          <Route path="/login"      element={<LoginPage />}        />
          <Route path="/admin-login" element={<AdminLoginPage />}  />
          <Route path="/register"   element={<RegisterPage />}     />

          {/* Customer */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute allowedRole="CUSTOMER">
                <CustomerDashboard />
              </ProtectedRoute>
            }
          />

          {/* Admin */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRole="ADMIN">
                <AdminDashboard />
              </ProtectedRoute>
            }
          />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
