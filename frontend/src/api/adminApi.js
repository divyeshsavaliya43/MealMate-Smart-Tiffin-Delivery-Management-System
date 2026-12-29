// src/api/adminApi.js
// Admin-specific API calls for analytics, orders management, and chat.

import { api } from './client'

export const adminApi = {
  // Analytics
  allOrders:   () => api.get('/orders/'),
  allProfiles: () => api.get('/profiles/'),
  allGroups:   () => api.get('/groups/'),

  // Order management
  updateOrderStatus: (id, status) =>
    api.patch(`/orders/${id}/update-status/`, { status }),
  verifyOrderOtp: (id, otp) =>
    api.post(`/orders/${id}/verify-otp/`, { otp }),

  // Chat — admin sees all messages
  allMessages: () => api.get('/chat/'),
}



// ── Date helpers ──────────────────────────────────────────────────────────────

export function isSameDay(dateStr) {
  const today = new Date()
  const d     = new Date(dateStr)
  return d.getFullYear() === today.getFullYear() &&
         d.getMonth()    === today.getMonth()    &&
         d.getDate()     === today.getDate()
}

export function isThisWeek(dateStr) {
  const now   = new Date()
  const d     = new Date(dateStr)
  const start = new Date(now)
  start.setDate(now.getDate() - now.getDay())   // Sunday
  start.setHours(0,0,0,0)
  return d >= start
}

export function isThisMonth(dateStr) {
  const now = new Date()
  const d   = new Date(dateStr)
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
}

// ── Analytics calculator ──────────────────────────────────────────────────────

export function calcIncome(orders, filterFn) {
  return orders
    .filter(o => filterFn(o.date))
    .reduce((sum, o) => sum + parseFloat(o.price_charged || 0), 0)
}

export function calcGroupBreakdown(orders, groups, filterFn) {
  // Map group id → group info
  const groupMap = {}
  groups.forEach(g => { groupMap[g.id] = g })

  // Build per-group stats
  const stats = {}
  orders.filter(o => filterFn(o.date)).forEach(o => {
    // Find group via customer profile (group_id embedded in price_charged ≈ base_price)
    // We use order.price_charged as the unit price for the breakdown
    const key = o.price_charged   // group by price (best we can without join on client)
    if (!stats[key]) {
      stats[key] = { price: parseFloat(o.price_charged), count: 0, total: 0 }
    }
    stats[key].count++
    stats[key].total += parseFloat(o.price_charged)
  })

  return Object.values(stats)
}
