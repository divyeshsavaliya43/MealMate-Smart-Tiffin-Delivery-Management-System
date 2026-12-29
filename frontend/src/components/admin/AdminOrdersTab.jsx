// src/components/admin/AdminOrdersTab.jsx
// Orders Management — MealMate themed
// All logic preserved: fetch, dispatch, WebSocket live updates

import { useCallback, useEffect, useState } from 'react'
import { adminApi } from '../../api/adminApi'
import { useWebSocket } from '../../hooks/useWebSocket'

// Status badge renderer
function OrderStatusBadge({ status }) {
  const map = {
    PENDING:    { label: 'Pending',    cls: 'status-pending'    },
    DISPATCHED: { label: 'Dispatched', cls: 'status-dispatched' },
    REACHED:    { label: 'Delivered',  cls: 'status-reached'    },
    CANCELLED:  { label: 'Cancelled',  cls: 'status-cancelled'  },
  }
  const s = map[status] ?? { label: status, cls: '' }
  return <span className={`status-badge ${s.cls}`}>{s.label}</span>
}

export default function AdminOrdersTab({ searchTerm = '' }) {
  const [orders,        setOrders]        = useState([])
  const [loading,       setLoading]       = useState(true)
  const [dispatching,   setDispatching]   = useState(new Set())
  const [statusFilter,  setStatusFilter]  = useState('ALL') // 'ALL' | 'PENDING' | 'DELIVERED' | 'CANCELLED'
  const [isRefreshingBtn, setIsRefreshingBtn] = useState(false)
  
  // OTP Verification Modal state
  const [otpModalOrder, setOtpModalOrder] = useState(null)
  const [otpValue, setOtpValue]           = useState('')
  const [verifyingOtp, setVerifyingOtp]   = useState(false)
  const [otpError, setOtpError]           = useState('')

  // ── Fetch all orders ─────────────────────────────────────────────────────
  const fetchOrders = useCallback(async () => {
    try {
      const data = await adminApi.allOrders()
      setOrders(Array.isArray(data) ? data : (data.results ?? []))
    } catch (err) {
      console.error('Failed to fetch orders', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchOrders() }, [fetchOrders])

  const handleRefreshBtnClick = async () => {
    setIsRefreshingBtn(true)
    await fetchOrders()
    setTimeout(() => {
      setIsRefreshingBtn(false)
    }, 800)
  }

  // ── Live WebSocket updates ───────────────────────────────────────────────
  const handleWsMessage = useCallback((msg) => {
    if (msg.type === 'order_status_update') {
      fetchOrders()
    } else if (msg.type === 'order_deleted') {
      setOrders(prev => prev.filter(o => o.id !== msg.order_id))
    }
  }, [fetchOrders])

  useWebSocket('/ws/dashboard/', { onMessage: handleWsMessage })

  // ── Dispatch order ───────────────────────────────────────────────────────
  const dispatchOrder = async (id) => {
    if (dispatching.has(id)) return
    setDispatching(prev => new Set(prev).add(id))
    try {
      await adminApi.updateOrderStatus(id, 'DISPATCHED')
      setOrders(prev => prev.map(o =>
        o.id === id ? { ...o, status: 'DISPATCHED', is_cancellable: false } : o
      ))
    } catch (err) {
      console.error('Failed to dispatch order', err)
      alert(err.message || 'Failed to dispatch order')
    } finally {
      setDispatching(prev => { const n = new Set(prev); n.delete(id); return n })
    }
  }

  // ── Open / Close OTP Modal ────────────────────────────────────────────────
  const openOtpModal = (order) => {
    setOtpModalOrder(order)
    setOtpValue('')
    setOtpError('')
  }

  const closeOtpModal = () => {
    setOtpModalOrder(null)
    setOtpValue('')
    setOtpError('')
  }

  // ── Submit OTP Verification ───────────────────────────────────────────────
  const handleVerifyOtp = async (e) => {
    if (e) e.preventDefault()
    if (!otpModalOrder) return

    const trimmedOtp = otpValue.trim()
    if (!trimmedOtp) {
      setOtpError('Please enter the 6-digit OTP provided by customer.')
      return
    }

    setVerifyingOtp(true)
    setOtpError('')

    try {
      const res = await adminApi.verifyOrderOtp(otpModalOrder.id, trimmedOtp)
      const updatedOrder = res.order || { ...otpModalOrder, status: 'REACHED', is_cancellable: false }
      
      setOrders(prev => prev.map(o => o.id === otpModalOrder.id ? updatedOrder : o))
      closeOtpModal()
    } catch (err) {
      setOtpError(err.message || 'Invalid OTP. Verification failed.')
    } finally {
      setVerifyingOtp(false)
    }
  }

  const q = (searchTerm || '').trim().toLowerCase()
  const filteredOrders = orders.filter(order => {
    // 1. Status Filter
    if (statusFilter === 'PENDING' && order.status !== 'PENDING') return false
    if (statusFilter === 'DELIVERED' && order.status !== 'REACHED' && order.status !== 'DISPATCHED') return false
    if (statusFilter === 'CANCELLED' && order.status !== 'CANCELLED') return false

    // 2. Search Query Filter
    if (!q) return true
    const custName = (
      (order.customer_detail?.first_name || '') + ' ' +
      (order.customer_detail?.last_name || '') + ' ' +
      (order.customer_detail?.username || '') + ' ' +
      `user #${order.customer}`
    ).toLowerCase()

    const status = (order.status || '').toLowerCase()
    const mealType = (order.meal_type || '').toLowerCase()
    const dateStr = (order.date || '').toLowerCase()
    const priceStr = String(order.total_price || '')
    const idStr = String(order.id || '')

    return (
      custName.includes(q) ||
      status.includes(q) ||
      mealType.includes(q) ||
      dateStr.includes(q) ||
      priceStr.includes(q) ||
      idStr.includes(q)
    )
  })

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '80px 24px' }}>
        <span className="spinner" style={{ width: 40, height: 40 }} />
        <p style={{ marginTop: 16, color: 'var(--on-surface-variant)', fontSize: 14 }}>Loading orders…</p>
      </div>
    )
  }

  return (
    <div>
      {/* Page header */}
      <div className="admin-page-header">
        <h2 className="admin-page-title">Order Management</h2>
        <p className="admin-page-subtitle">Manage incoming orders and dispatch them to customers.</p>
      </div>

      <div className="orders-panel-card">
        <div className="orders-panel-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <h3>All Orders</h3>
            {/* Status Filter Pills */}
            <div style={{ display: 'flex', gap: 6, background: '#f1f5f9', padding: '4px', borderRadius: '20px' }}>
              {[
                { key: 'ALL', label: 'All' },
                { key: 'PENDING', label: 'Pending' },
                { key: 'DELIVERED', label: 'Delivered' },
                { key: 'CANCELLED', label: 'Cancelled' },
              ].map(f => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setStatusFilter(f.key)}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '16px',
                    border: 'none',
                    background: statusFilter === f.key ? '#ffffff' : 'transparent',
                    color: statusFilter === f.key ? '#0f172a' : '#64748b',
                    fontWeight: statusFilter === f.key ? 700 : 600,
                    fontSize: 12,
                    cursor: 'pointer',
                    boxShadow: statusFilter === f.key ? '0 2px 6px rgba(0,0,0,0.08)' : 'none',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          <button
            className={`btn-refresh ${isRefreshingBtn || loading ? 'is-refreshing' : ''}`}
            onClick={handleRefreshBtnClick}
            disabled={isRefreshingBtn || loading}
            title="Refresh orders data"
          >
            <span className={`msym ${(isRefreshingBtn || loading) ? 'spin-icon' : ''}`}>
              {(isRefreshingBtn || loading) ? 'sync' : 'refresh'}
            </span>
            <span>{(isRefreshingBtn || loading) ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="empty-state">
            <span className="msym">local_shipping</span>
            <p>{searchTerm ? `No orders matching "${searchTerm}".` : 'No orders found.'}</p>
          </div>
        ) : (
          filteredOrders.map(order => (
            <div key={order.id} className="order-row">
              <div className="order-row-info">
                <div className="order-row-name">
                  {order.customer_detail?.first_name || order.customer_detail?.username || `User #${order.customer}`}
                  <span className="order-meal-badge">
                    {order.meal_type === 'MORNING' ? '🌅 Morning' : '🌙 Evening'}
                  </span>
                </div>
                <div className="order-row-meta">
                  <span>
                    <span className="msym" style={{ fontSize: 16, verticalAlign: 'middle', marginRight: 4 }}>payments</span>
                    ₹{order.total_price}
                    <span style={{ color: 'var(--on-surface-variant)', marginLeft: 6, fontSize: 12 }}>
                      (Qty: {order.quantity || 1} meal{order.quantity > 1 ? 's' : ''}
                      {order.extra_roti_qty > 0 ? ` + ${order.extra_roti_qty} extra rotis` : ''})
                    </span>
                  </span>
                  <span>
                    <span className="msym" style={{ fontSize: 16, verticalAlign: 'middle', marginRight: 4 }}>calendar_today</span>
                    {new Date(order.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </span>
                </div>
              </div>

              <div className="order-row-actions" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <OrderStatusBadge status={order.status} />

                {order.status === 'PENDING' && (
                  <button
                    className="btn-dispatch"
                    onClick={() => dispatchOrder(order.id)}
                    disabled={dispatching.has(order.id)}
                  >
                    {dispatching.has(order.id) ? (
                      <span className="spinner" style={{ width: 14, height: 14 }} />
                    ) : (
                      <>
                        <span className="msym">local_shipping</span>
                        Dispatch
                      </>
                    )}
                  </button>
                )}

                {order.status === 'DISPATCHED' && (
                  <button
                    onClick={() => openOtpModal(order)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '8px 14px',
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#ffffff',
                      background: 'linear-gradient(135deg, #16a34a, #15803d)',
                      border: 'none',
                      borderRadius: 10,
                      cursor: 'pointer',
                      boxShadow: '0 4px 12px rgba(22, 163, 74, 0.25)',
                      transition: 'all 0.2s ease'
                    }}
                    title="Verify OTP to mark order delivered"
                  >
                    <span className="msym" style={{ fontSize: 16 }}>verified_user</span>
                    Verify OTP & Deliver
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* OTP Verification Modal */}
      {otpModalOrder && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1100,
          padding: 20
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: 20,
            width: '100%',
            maxWidth: 440,
            padding: 28,
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
            animation: 'fadeInScale 0.2s ease-out'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  background: '#f0fdf4',
                  color: '#16a34a',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1px solid #bbf7d0'
                }}>
                  <span className="msym" style={{ fontSize: 26 }}>verified_user</span>
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#0f172a' }}>
                    Verify Delivery OTP
                  </h3>
                  <span style={{ fontSize: 12, color: '#64748b' }}>
                    Order #{otpModalOrder.id} • {otpModalOrder.customer_detail?.first_name || otpModalOrder.customer_detail?.username || `User #${otpModalOrder.customer}`}
                  </span>
                </div>
              </div>
              <button
                onClick={closeOtpModal}
                style={{
                  background: '#f1f5f9',
                  border: 'none',
                  borderRadius: 8,
                  width: 32,
                  height: 32,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#64748b'
                }}
              >
                <span className="msym" style={{ fontSize: 18 }}>close</span>
              </button>
            </div>

            <p style={{ fontSize: 13, color: '#475569', margin: '0 0 20px 0', lineHeight: 1.5 }}>
              Ask the customer for their 6-digit delivery OTP shown on their tracking panel, then enter it below:
            </p>

            <form onSubmit={handleVerifyOtp}>
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  Customer 6-Digit OTP
                </label>
                <input
                  type="text"
                  maxLength={6}
                  autoFocus
                  placeholder="e.g. 583912"
                  value={otpValue}
                  onChange={(e) => setOtpValue(e.target.value.replace(/\D/g, ''))}
                  style={{
                    width: '100%',
                    padding: '14px 16px',
                    fontSize: 24,
                    fontWeight: 800,
                    letterSpacing: 8,
                    textAlign: 'center',
                    fontFamily: 'monospace, sans-serif',
                    borderRadius: 12,
                    border: `2px solid ${otpError ? '#ef4444' : '#cbd5e1'}`,
                    outline: 'none',
                    boxSizing: 'border-box',
                    background: '#f8fafc',
                    color: '#0f172a',
                    transition: 'all 0.15s ease'
                  }}
                />
                {otpError && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#dc2626', fontSize: 12, fontWeight: 600, marginTop: 8 }}>
                    <span className="msym" style={{ fontSize: 16 }}>error</span>
                    {otpError}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={closeOtpModal}
                  style={{
                    padding: '10px 18px',
                    fontSize: 13,
                    fontWeight: 600,
                    color: '#475569',
                    background: '#f1f5f9',
                    border: 'none',
                    borderRadius: 10,
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={verifyingOtp || otpValue.length !== 6}
                  style={{
                    padding: '10px 22px',
                    fontSize: 13,
                    fontWeight: 700,
                    color: '#ffffff',
                    background: otpValue.length === 6 ? '#16a34a' : '#94a3b8',
                    border: 'none',
                    borderRadius: 10,
                    cursor: otpValue.length === 6 && !verifyingOtp ? 'pointer' : 'not-allowed',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    boxShadow: otpValue.length === 6 ? '0 4px 12px rgba(22, 163, 74, 0.3)' : 'none',
                    transition: 'all 0.2s ease'
                  }}
                >
                  {verifyingOtp ? <span className="spinner" style={{ width: 14, height: 14 }} /> : (
                    <>
                      <span className="msym" style={{ fontSize: 16 }}>check_circle</span>
                      Confirm & Deliver
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
