// src/components/customer/CustomerTrackingTab.jsx
import { useEffect, useState } from 'react'

function StatusBadge({ status }) {
  const map = {
    PENDING:    { label: 'Pending',    cls: 'status-pending'    },
    DISPATCHED: { label: 'Dispatched', cls: 'status-dispatched' },
    REACHED:    { label: 'Delivered',  cls: 'status-reached'    },
    CANCELLED:  { label: 'Cancelled',  cls: 'status-cancelled'  },
  }
  const s = map[status] ?? { label: status, cls: '' }
  return <span className={`status-badge ${s.cls}`}>{s.label}</span>
}

function CancelCountdownBadge({ order, onTimeExpired }) {
  const [secondsLeft, setSecondsLeft] = useState(null)
  const [expired, setExpired] = useState(false)

  useEffect(() => {
    if (!order.cancellation_cut_off_time || order.status !== 'PENDING') {
      return
    }

    const calc = () => {
      const todayStr = new Date().toLocaleDateString('en-CA')
      if (order.date !== todayStr) return

      const parts = order.cancellation_cut_off_time.split(':')
      const target = new Date()
      target.setHours(parseInt(parts[0] || '0', 10))
      target.setMinutes(parseInt(parts[1] || '0', 10))
      target.setSeconds(parseInt(parts[2] || '0', 10))
      target.setMilliseconds(0)

      const diff = Math.floor((target.getTime() - Date.now()) / 1000)
      if (diff <= 0) {
        setSecondsLeft(0)
        setExpired(true)
        if (onTimeExpired) onTimeExpired()
      } else {
        setSecondsLeft(diff)
      }
    }

    calc()
    const timer = setInterval(calc, 1000)
    return () => clearInterval(timer)
  }, [order, onTimeExpired])

  if (!order.cancellation_cut_off_time || order.status !== 'PENDING') return null
  if (expired || (secondsLeft !== null && secondsLeft <= 0)) {
    return (
      <span style={{ fontSize: 11, fontWeight: 700, color: '#dc2626', background: '#fef2f2', padding: '4px 8px', borderRadius: 6, border: '1px solid #fecaca' }}>
        Cancellation Closed
      </span>
    )
  }

  if (secondsLeft === null) return null

  const mins = Math.floor(secondsLeft / 60)
  const secs = secondsLeft % 60
  const timeStr = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`

  return (
    <span style={{ fontSize: 11, fontWeight: 700, color: '#d97706', background: '#fef3c7', padding: '4px 8px', borderRadius: 6, border: '1px solid #fde68a', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
      <span className="msym" style={{ fontSize: 14 }}>timer</span>
      {timeStr} left to cancel
    </span>
  )
}

export default function CustomerTrackingTab({ orders, onCancel, onMarkReached, cancellingIds }) {
  const activeOrders = (orders || []).filter(o => o.status !== 'REACHED' && o.status !== 'CANCELLED')
  const [activeFilter, setActiveFilter] = useState(() => activeOrders.length > 0 ? 'active' : 'all')

  if (!orders || orders.length === 0) {
    return (
      <div className="orders-panel-card" style={{ padding: '48px 24px', textAlign: 'center' }}>
        <span className="msym filled" style={{ fontSize: 56, color: 'var(--on-surface-variant)', opacity: 0.4 }}>local_shipping</span>
        <h3 style={{ margin: '16px 0 8px 0', fontSize: 18, fontWeight: 700, color: 'var(--on-surface)' }}>No Orders Found</h3>
        <p style={{ color: 'var(--on-surface-variant)', fontSize: 14, margin: 0 }}>Place your first meal order from the Order Food tab!</p>
      </div>
    )
  }

  const displayedOrders = activeFilter === 'active' ? activeOrders : orders

  return (
    <div className="orders-panel-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--on-surface)' }}>Order Tracking & History</h3>
          <p style={{ margin: '4px 0 0 0', fontSize: 13, color: 'var(--on-surface-variant)' }}>
            Track live delivery status or confirm meal arrivals.
          </p>
        </div>
        
        {/* Toggle between Active and All orders */}
        <div style={{ display: 'inline-flex', background: 'var(--surface-container-low, #f1f5f9)', padding: 4, borderRadius: 12 }}>
          <button
            onClick={() => setActiveFilter('active')}
            style={{
              padding: '6px 16px',
              fontSize: 13,
              fontWeight: 600,
              fontFamily: 'inherit',
              background: activeFilter === 'active' ? 'var(--primary, #944a00)' : 'transparent',
              color: activeFilter === 'active' ? '#ffffff' : 'var(--on-surface-variant)',
              border: 'none',
              borderRadius: 8,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            Active ({activeOrders.length})
          </button>
          <button
            onClick={() => setActiveFilter('all')}
            style={{
              padding: '6px 16px',
              fontSize: 13,
              fontWeight: 600,
              fontFamily: 'inherit',
              background: activeFilter === 'all' ? 'var(--primary, #944a00)' : 'transparent',
              color: activeFilter === 'all' ? '#ffffff' : 'var(--on-surface-variant)',
              border: 'none',
              borderRadius: 8,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            All History ({orders.length})
          </button>
        </div>
      </div>

      {displayedOrders.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '48px 24px', border: '1px dashed var(--outline-variant, #cbd5e1)', borderRadius: 12, color: 'var(--on-surface-variant)', background: 'var(--surface-container-lowest, #ffffff)' }}>
          <span className="msym" style={{ fontSize: 36, opacity: 0.5, marginBottom: 8, display: 'block' }}>inbox</span>
          No {activeFilter === 'active' ? 'active' : ''} orders found.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {displayedOrders.map((order) => (
            <TrackingRow
              key={order.id}
              order={order}
              onCancel={onCancel}
              isCancelling={cancellingIds?.has ? cancellingIds.has(order.id) : false}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function TrackingRow({ order, onCancel, isCancelling }) {
  const [copied, setCopied] = useState(false)
  const [expiredLocal, setExpiredLocal] = useState(false)

  const isReached = order.status === 'REACHED'
  const isDispatched = order.status === 'DISPATCHED'
  const isPending = order.status === 'PENDING'
  const isCancelled = order.status === 'CANCELLED'

  const canCancel = order.is_cancellable && isPending && !expiredLocal

  const handleCancel = () => {
    onCancel(order.id)
  }

  const handleCopyOtp = () => {
    if (order.delivery_otp) {
      navigator.clipboard.writeText(order.delivery_otp)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  // Tracking Progress Steps
  const getStepState = (stepName) => {
    if (isCancelled) return 'cancelled'
    if (stepName === 'PENDING') return 'completed'
    if (stepName === 'DISPATCHED') {
      if (isDispatched || isReached) return 'completed'
      return 'upcoming'
    }
    if (stepName === 'REACHED') {
      if (isReached) return 'completed'
      return 'upcoming'
    }
    return 'upcoming'
  }

  return (
    <div 
      style={{ 
        padding: '20px', 
        background: isReached ? '#f0fdf4' : isDispatched ? '#fffdfa' : '#ffffff',
        border: `1px solid ${isReached ? '#bbf7d0' : isDispatched ? '#fed7aa' : 'var(--outline-variant, #e2e8f0)'}`,
        borderRadius: 16,
        boxShadow: isDispatched ? '0 4px 16px rgba(234, 88, 12, 0.08)' : '0 2px 8px rgba(0, 0, 0, 0.02)',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span className="msym" style={{ fontSize: 18, color: 'var(--primary)' }}>
              {order.meal_type === 'MORNING' ? 'wb_twilight' : 'nights_stay'}
            </span>
            <strong style={{ fontSize: 15, color: '#1e293b' }}>
              {order.meal_type === 'MORNING' ? 'Morning Meal Slot' : 'Evening Meal Slot'}
            </strong>
            <span style={{ fontSize: 12, padding: '2px 8px', borderRadius: 6, background: '#f1f5f9', color: '#64748b', fontWeight: 600 }}>
              Order #{order.id}
            </span>
          </div>

          <div style={{ display: 'flex', gap: 16, alignItems: 'center', fontSize: 13, color: '#64748b' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span className="msym" style={{ fontSize: 16 }}>calendar_today</span>
              {new Date(order.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
            </span>
            <span>•</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span className="msym" style={{ fontSize: 16 }}>restaurant</span>
              Qty: {order.quantity || 1} {order.extra_roti_qty > 0 ? `(+${order.extra_roti_qty} rotis)` : ''}
            </span>
            <span>•</span>
            <span style={{ fontWeight: 700, color: '#1e293b' }}>₹{(order.total_price || order.price_charged || 0)}</span>
            {(order.is_referral_discount_applied || (order.menu_details && order.menu_details.includes('50% Referral Discount Applied'))) && (
              <>
                <span>•</span>
                <span style={{ fontSize: 11, background: '#dcfce7', color: '#15803d', padding: '2px 8px', borderRadius: 6, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <span className="msym" style={{ fontSize: 13 }}>local_offer</span> 50% OFF Applied
                </span>
              </>
            )}
          </div>

          {order.menu_details && (
            <div style={{ marginTop: 8, fontSize: 12, color: '#475569', background: 'rgba(241,245,249,0.7)', padding: '6px 12px', borderRadius: 8, borderLeft: '3px solid var(--primary)' }}>
              {order.menu_details}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <StatusBadge status={order.status} />

          {/* Cancel button & Countdown if pending */}
          {isPending && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CancelCountdownBadge order={order} onTimeExpired={() => setExpiredLocal(true)} />

              {canCancel && (
                <button
                  onClick={handleCancel}
                  disabled={isCancelling}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '8px 14px',
                    fontSize: 12,
                    fontWeight: 600,
                    color: '#ef4444',
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    borderRadius: 10,
                    cursor: 'pointer',
                  }}
                >
                  {isCancelling ? <span className="spinner" style={{ width: 12, height: 12 }} /> : 'Cancel Order'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* OTP Display Card — Shown ONLY when order is DISPATCHED by admin */}
      {isDispatched && order.delivery_otp && (
        <div style={{
          background: 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)',
          border: '1px solid #fdba74',
          borderRadius: 12,
          padding: '14px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 42,
              height: 42,
              borderRadius: 10,
              background: '#ea580c',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 10px rgba(234, 88, 12, 0.3)'
            }}>
              <span className="msym" style={{ fontSize: 24 }}>verified_user</span>
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#9a3412', display: 'flex', alignItems: 'center', gap: 6 }}>
                Delivery Security OTP
                <span style={{ fontSize: 10, padding: '2px 6px', borderRadius: 4, background: '#ea580c', color: '#fff', fontWeight: 800 }}>
                  DISPATCHED LIVE
                </span>
              </div>
              <div style={{ fontSize: 12, color: '#c2410c', marginTop: 2 }}>
                Give this OTP to your delivery person when meal arrives
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              background: '#ffffff',
              border: '2px solid #f97316',
              borderRadius: 10,
              padding: '6px 14px',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              boxShadow: '0 2px 6px rgba(0,0,0,0.05)'
            }}>
              <span style={{
                fontFamily: 'monospace, sans-serif',
                fontSize: 20,
                fontWeight: 800,
                letterSpacing: 4,
                color: '#ea580c'
              }}>
                {order.delivery_otp}
              </span>
            </div>
            <button
              onClick={handleCopyOtp}
              style={{
                padding: '8px 12px',
                fontSize: 12,
                fontWeight: 600,
                borderRadius: 8,
                border: 'none',
                background: copied ? '#16a34a' : 'var(--primary, #944a00)',
                color: '#ffffff',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                transition: 'all 0.2s ease'
              }}
              title="Copy OTP"
            >
              <span className="msym" style={{ fontSize: 16 }}>{copied ? 'check' : 'content_copy'}</span>
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
        </div>
      )}

      {/* Delivery Progress Bar */}
      {!isCancelled && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingTop: 12, borderTop: '1px dashed var(--outline-variant, #e2e8f0)' }}>
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 28, height: 28, borderRadius: '50%', background: getStepState('PENDING') === 'completed' ? '#16a34a' : '#cbd5e1', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span className="msym" style={{ fontSize: 16 }}>inventory_2</span>
            </div>
            <span style={{ fontSize: 12, fontWeight: 600, color: getStepState('PENDING') === 'completed' ? '#16a34a' : '#64748b' }}>Order Received</span>
          </div>

          <div style={{ flex: 1, height: 2, background: getStepState('DISPATCHED') === 'completed' ? '#16a34a' : '#e2e8f0' }} />

          <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center' }}>
            <div style={{ width: 28, height: 28, borderRadius: '50%', background: getStepState('DISPATCHED') === 'completed' ? '#16a34a' : '#cbd5e1', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span className="msym" style={{ fontSize: 16 }}>local_shipping</span>
            </div>
            <span style={{ fontSize: 12, fontWeight: 600, color: getStepState('DISPATCHED') === 'completed' ? '#16a34a' : '#64748b' }}>Out for Delivery</span>
          </div>

          <div style={{ flex: 1, height: 2, background: getStepState('REACHED') === 'completed' ? '#16a34a' : '#e2e8f0' }} />

          <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'flex-end' }}>
            <div style={{ width: 28, height: 28, borderRadius: '50%', background: getStepState('REACHED') === 'completed' ? '#16a34a' : '#cbd5e1', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span className="msym" style={{ fontSize: 16 }}>check_circle</span>
            </div>
            <span style={{ fontSize: 12, fontWeight: 600, color: getStepState('REACHED') === 'completed' ? '#16a34a' : '#64748b' }}>Delivered</span>
          </div>
        </div>
      )}
    </div>
  )
}
