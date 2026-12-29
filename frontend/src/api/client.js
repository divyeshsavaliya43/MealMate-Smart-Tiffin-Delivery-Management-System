// src/api/client.js
// Centralized Axios-like fetch wrapper for the Django REST API.
// Normalizes VITE_API_URL to ensure /api path is correctly formatted.

function getBaseUrl() {
  const envUrl = import.meta.env.VITE_API_URL
  if (!envUrl) return '/api'
  const clean = envUrl.replace(/\/$/, '')
  return clean.endsWith('/api') ? clean : `${clean}/api`
}

const BASE = getBaseUrl()

function getToken() {
  return localStorage.getItem('access_token')
}

async function request(method, path, body = null, signal = null) {
  const headers = { 'Content-Type': 'application/json' }
  const token = getToken()
  if (token) headers['Authorization'] = `Bearer ${token}`

  const opts = { method, headers, signal }
  if (body) opts.body = JSON.stringify(body)

  let res
  try {
    res = await fetch(`${BASE}${path}`, opts)
  } catch (netErr) {
    const err = new Error('Network error: Unable to connect to backend server. Please verify backend container is running.')
    err.status = 0
    throw err
  }

  // Auto-refresh if 401
  if (res.status === 401 && !path.includes('/auth/login')) {
    const refreshed = await tryRefresh()
    if (refreshed) {
      headers['Authorization'] = `Bearer ${getToken()}`
      try {
        const retry = await fetch(`${BASE}${path}`, { ...opts, headers })
        return handleResponse(retry)
      } catch (netErr) {
        const err = new Error('Network error on retry: Unable to connect to backend.')
        err.status = 0
        throw err
      }
    } else {
      // Force logout
      localStorage.clear()
      window.location.href = '/login'
      throw new Error('Session expired. Please log in again.')
    }
  }

  return handleResponse(res)
}

async function handleResponse(res) {
  let data = null
  try {
    const text = await res.text()
    data = text ? JSON.parse(text) : null
  } catch {
    data = null
  }

  if (!res.ok) {
    let msg = data?.detail || data?.error || data?.message
    if (!msg) {
      if (res.status === 500 || res.status === 502 || res.status === 503 || res.status === 504) {
        msg = 'Backend server is temporarily unreachable or starting up. Please wait a moment and try again.'
      } else {
        msg = `Request failed (HTTP ${res.status})`
      }
    }
    const err = new Error(msg)
    err.data = data
    err.status = res.status
    throw err
  }
  return data
}

export async function tryRefresh() {
  const refresh = localStorage.getItem('refresh_token')
  if (!refresh) return false
  try {
    const res = await fetch(`${BASE}/auth/login/refresh/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh }),
    })
    if (!res.ok) return false
    const data = await res.json()
    localStorage.setItem('access_token', data.access)
    return true
  } catch {
    return false
  }
}

// Public API surface
export const api = {
  get:    (path, signal)        => request('GET',    path, null, signal),
  post:   (path, body, signal)  => request('POST',   path, body, signal),
  patch:  (path, body, signal)  => request('PATCH',  path, body, signal),
  delete: (path, signal)        => request('DELETE', path, null, signal),
}

// Auth helpers
export const authApi = {
  login:    (creds)  => api.post('/auth/login/',    creds),
  register: (data)   => api.post('/auth/register/', data),
  me:       ()       => api.get('/auth/me/'),
}

export const usersApi = {
  getAdmin: () => api.get('/auth/admin/'),
}

export const chatApi = {
  list: () => api.get('/chat/'),
  send: (body) => api.post('/chat/', body),
}

export const ordersApi = {
  list:   ()       => api.get('/orders/'),
  create: (body)   => api.post('/orders/', body),
  cancel: (id)     => api.delete(`/orders/${id}/`),
  markReached: (id) => api.patch(`/orders/${id}/mark-reached/`, {}),
}

export const orderRequestApi = {
  create: (body) => api.post('/order-requests/', body),
  list:   ()     => api.get('/order-requests/'),
  accept: (id)   => api.post(`/order-requests/${id}/accept/`),
  reject: (id)   => api.post(`/order-requests/${id}/reject/`),
}

export const profileApi = {
  me:     ()       => api.get('/profiles/me/'),
  create: (body)   => api.post('/profiles/', body),
  update: (id, b)  => api.patch(`/profiles/${id}/`, b),
}

export const paymentsApi = {
  list: () => api.get('/payments/'),
  sendBulkReminders: () => api.post('/payments/send-bulk-reminders/'),
}

export const menuApi = {
  list:   ()       => api.get('/menu/'),
  today:  ()       => api.get('/menu/today/'),
  create: (body)   => api.post('/menu/', body),
  update: (id, b)  => api.patch(`/menu/${id}/`, b),
  removeMenu: (b)  => api.post('/menu/remove-menu/', b),
}
