import { useState } from 'react'
import StatusBadge from '../StatusBadge'

export default function CustomerHistoryTab({ orders, onCancel, onMarkReached, cancellingIds }) {
  if (!orders || orders.length === 0) {
    return (
      <div className="card" style={{ padding: '3rem 1rem', textAlign: 'center' }}>
        <span className="icon" style={{ fontSize: '3rem', marginBottom: '1rem', display: 'block' }}>📦</span>
        <h3 style={{ margin: '0 0 0.5rem 0' }}>No Orders Yet</h3>
        <p style={{ color: 'var(--text-muted)' }}>Place your first meal order from the Menu tab!</p>
      </div>
    )
  }

  return (
    <div className="card" style={{ padding: '1.25rem' }}>
      <div className="flex items-center justify-between" style={{ marginBottom: '1rem' }}>
        <h3 style={{ margin: 0 }}>Payment History</h3>
        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          {orders.length} order{orders.length !== 1 ? 's' : ''}
        </span>
      </div>

      <div className="orders-list">
        {orders.map((order) => (
          <OrderRow
            key={order.id}
            order={order}
            onCancel={onCancel}
            onMarkReached={onMarkReached}
            isCancelling={cancellingIds?.has ? cancellingIds.has(order.id) : false}
          />
        ))}
      </div>
    </div>
  )
}

function OrderRow({ order, onCancel, onMarkReached, isCancelling }) {
  const [marking, setMarking] = useState(false)
  const isReached = order.status === 'REACHED'

  const handleCancel = () => {
    onCancel(order.id)
  }

  const handleMarkReached = async () => {
    setMarking(true)
    await onMarkReached(order.id)
    setMarking(false)
  }

  return (
    <div className={`order-card ${isReached ? 'reached' : ''}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1rem', borderBottom: '1px solid var(--border)', marginBottom: '0.5rem' }}>
      <div className="order-info">
        <p style={{ fontWeight: 600, fontSize: '1.15rem', margin: '0 0 0.25rem 0', color: 'var(--text-primary)' }}>
          ₹{order.total_price || order.price_charged}
        </p>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: '0 0 0.25rem 0' }}>
          {order.meal_type === 'MORNING' ? '🌅 Morning' : '🌙 Evening'} &bull; Qty: {order.quantity || 1} {order.extra_roti_qty > 0 ? `&bull; Extra Rotis: ${order.extra_roti_qty}` : ''}
        </p>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', margin: 0 }}>
          📅 {new Date(order.date).toLocaleDateString('en-IN', {
            day: 'numeric', month: 'short', year: 'numeric',
          })}
        </p>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
        <StatusBadge status={order.status} />

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          {/* Order Reached Button (Customer action) */}
          {!isReached && (
            <button
              className="btn btn-primary btn-sm"
              onClick={handleMarkReached}
              disabled={marking}
              title="Mark order as reached when you receive your meal"
              style={{ backgroundColor: 'var(--success)' }}
            >
              {marking ? <span className="spinner" style={{ width: 14, height: 14 }} /> : '✓ Reached'}
            </button>
          )}

          {/* Cancel Button */}
          {order.is_cancellable && !isReached && (
            <button
              className="btn btn-danger btn-sm"
              onClick={handleCancel}
              disabled={isCancelling}
              aria-label={`Cancel order #${order.id}`}
            >
              {isCancelling
                ? <span className="spinner" style={{ width: 14, height: 14 }} />
                : '✕ Cancel'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
