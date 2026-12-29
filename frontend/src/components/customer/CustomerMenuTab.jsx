import { useCallback, useEffect, useRef, useState } from 'react'
import { api, menuApi, ordersApi, usersApi, chatApi } from '../../api/client'
import { useWebSocket } from '../../hooks/useWebSocket'

// ── Countdown hook ────────────────────────────────────────────────────────────
// Returns { expired, timeLeftStr } based on the menu's cut_off_time (HH:MM:SS)
function useCutoffCountdown(cutOffTimeStr, mealType, hasOrdered) {
  const [state, setState] = useState({ expired: false, timeLeftStr: '' })
  const alertedRef = useRef({ '5m': false, '3m': false, '1m': false })

  useEffect(() => {
    if (!cutOffTimeStr) {
      setState({ expired: false, timeLeftStr: '' })
      return
    }

    const tick = () => {
      const now = new Date()
      // Build cutoff datetime for today
      const [hh, mm, ss = '00'] = cutOffTimeStr.split(':')
      const cutoff = new Date(now)
      cutoff.setHours(parseInt(hh, 10), parseInt(mm, 10), parseInt(ss, 10), 0)

      const diffMs = cutoff - now
      if (diffMs <= 0) {
        setState({ expired: true, timeLeftStr: '' })
        return
      }

      const totalSec = Math.floor(diffMs / 1000)
      const h = Math.floor(totalSec / 3600)
      const m = Math.floor((totalSec % 3600) / 60)
      const s = totalSec % 60
      const parts = []
      if (h > 0) parts.push(`${h}h`)
      if (m > 0 || h > 0) parts.push(`${m}m`)
      parts.push(`${s}s`)
      setState({ expired: false, timeLeftStr: parts.join(' ') })

      // Trigger 5m, 3m, 1m cutoff notifications if not ordered yet
      if (!hasOrdered) {
        const mealLabel = mealType === 'MORNING' ? 'Morning' : 'Evening'
        if (totalSec <= 300 && totalSec > 290 && !alertedRef.current['5m']) {
          alertedRef.current['5m'] = true
          api.post('/notifications/create-alert/', {
            title: `⏰ 5 Minutes Left to Order!`,
            message: `Only 5 minutes remaining to place your ${mealLabel} tiffin order before cut-off time.`,
            link_tab: 'menu'
          }).catch(() => {})
        } else if (totalSec <= 180 && totalSec > 170 && !alertedRef.current['3m']) {
          alertedRef.current['3m'] = true
          api.post('/notifications/create-alert/', {
            title: `⚡ 3 Minutes Left to Order!`,
            message: `Only 3 minutes remaining to place your ${mealLabel} tiffin order!`,
            link_tab: 'menu'
          }).catch(() => {})
        } else if (totalSec <= 60 && totalSec > 50 && !alertedRef.current['1m']) {
          alertedRef.current['1m'] = true
          api.post('/notifications/create-alert/', {
            title: `🚨 1 Minute Left - Final Call!`,
            message: `Final 1 minute remaining before ${mealLabel} tiffin ordering closes!`,
            link_tab: 'menu'
          }).catch(() => {})
        }
      }
    }

    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [cutOffTimeStr, mealType, hasOrdered])

  return state
}

// ── Sub-component: CountdownBadge ─────────────────────────────────────────────
function CountdownBadge({ cutOffTimeStr, mealType, hasOrdered }) {
  const { expired, timeLeftStr } = useCutoffCountdown(cutOffTimeStr, mealType, hasOrdered)

  if (!cutOffTimeStr) return null

  // Format display time as 12-hour
  const [hh, mm] = cutOffTimeStr.split(':')
  const h = parseInt(hh, 10)
  const displayTime = `${h > 12 ? h - 12 : h || 12}:${mm} ${h >= 12 ? 'PM' : 'AM'}`

  if (expired) {
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '10px 16px',
        borderRadius: 12,
        background: '#fef2f2',
        border: '1px solid #fecaca',
        color: '#dc2626',
        fontWeight: 600,
        fontSize: 13,
      }}>
        <span className="msym">hourglass_bottom</span>
        Order Time Expired — cut-off was {displayTime}. You can send a request to admin through Chat Hub.
      </div>
    )
  }

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      padding: '10px 16px',
      borderRadius: 12,
      background: '#fffbebfb',
      border: '1px solid #fde68a',
      color: '#d97706',
      fontWeight: 600,
      fontSize: 13,
    }}>
      <span className="msym">alarm</span>
      Order by {displayTime} — closes in <span style={{ fontFamily: 'monospace', fontWeight: 700, marginLeft: 4 }}>{timeLeftStr}</span>
    </div>
  )
}

// ── Special Request Order Modal ───────────────────────────────────────────────
function LateOrderModal({ menu, profile, adminId, onClose }) {
  const [tiffins, setTiffins] = useState(1)
  const [rotis, setRotis] = useState(0)
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const wsRef = useRef(null)

  const customerName = profile?.user_detail
    ? (`${profile.user_detail.first_name} ${profile.user_detail.last_name}`.trim() || profile.user_detail.username)
    : 'Customer'

  const mealLabel = menu.meal_type === 'MORNING' ? 'Morning Meal' : 'Evening Meal'

  const mealPrice = parseFloat(menu?.price || 0)
  const rotiPrice = parseFloat(menu?.extra_roti_price || 0)
  const tiffinTotal = tiffins * mealPrice
  const rotiTotal = rotis * rotiPrice
  const grandTotal = tiffinTotal + rotiTotal

  const handleSend = async () => {
    if (!adminId) return
    setSending(true)

    const now = new Date()
    const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    const dateStr = now.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

    const message = [
      '⭐ SPECIAL REQUEST ORDER',
      `Customer   : ${customerName}`,
      `Menu       : ${mealLabel} — ${dateStr}`,
      `Tiffins    : ${tiffins} (@ ₹${mealPrice.toFixed(2)} = ₹${tiffinTotal.toFixed(2)})`,
      rotis > 0 ? `Extra Rotis: ${rotis} (@ ₹${rotiPrice.toFixed(2)} = ₹${rotiTotal.toFixed(2)})` : null,
      `Est. Total : ₹${grandTotal.toFixed(2)}`,
      note.trim() ? `Note       : ${note.trim()}` : null,
      `Requested  : ${timeStr}`,
    ].filter(Boolean).join('\n')

    try {
      await chatApi.send(adminId, message)
      setSent(true)
    } catch (restErr) {
      console.warn('Failed to send special request order via REST API, attempting WS fallback...', restErr)
      try {
        const token = localStorage.getItem('access_token')
        const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
        const wsUrl = `${wsProtocol}//${window.location.host}/ws/chat/${adminId}/?token=${encodeURIComponent(token)}`
        const ws = new WebSocket(wsUrl)
        wsRef.current = ws

        await new Promise((resolve, reject) => {
          ws.onopen = () => resolve()
          ws.onerror = (e) => reject(new Error('WebSocket connection failed'))
          ws.onclose = (e) => {
            if (e.code !== 1000) reject(new Error(`WS closed: ${e.code}`))
          }
          setTimeout(() => reject(new Error('WebSocket timeout after 8s')), 8000)
        })

        ws.send(JSON.stringify({ action: 'send_message', message }))
        await new Promise(r => setTimeout(r, 800))
        ws.close(1000)
        setSent(true)
      } catch (wsErr) {
        console.error('All methods failed to send special request order:', wsErr)
        alert('Failed to send request. Please try using the Chat Hub directly.')
      }
    } finally {
      if (wsRef.current && wsRef.current.readyState !== WebSocket.CLOSED) {
        wsRef.current.close()
      }
      setSending(false)
    }
  }

  if (sent) {
    return (
      <ModalWrapper onClose={onClose}>
        <div style={{ textAlign: 'center', padding: '16px 8px' }}>
          <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#f0fdf4', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <span className="msym" style={{ fontSize: 36 }}>check_circle</span>
          </div>
          <h3 style={{ color: '#1e293b', fontSize: 18, fontWeight: 800, margin: '0 0 8px' }}>Special Request Submitted!</h3>
          <p style={{ color: '#64748b', fontSize: 13, margin: '0 0 24px', lineHeight: 1.5 }}>
            Your special request order has been sent to MealMate support via Chat Hub. They will review and respond shortly.
          </p>
          <button
            onClick={onClose}
            style={{
              width: '100%', padding: '12px', fontSize: 14, fontWeight: 700,
              color: '#ffffff', background: 'linear-gradient(135deg, var(--primary, #944a00), #7a3d00)',
              border: 'none', borderRadius: 12, cursor: 'pointer',
            }}
          >
            Done
          </button>
        </div>
      </ModalWrapper>
    )
  }

  return (
    <ModalWrapper onClose={!sending ? onClose : undefined}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
        <div style={{ width: 36, height: 36, borderRadius: 10, background: '#fff7ed', color: '#ea580c', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span className="msym">stars</span>
        </div>
        <div>
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#1e293b' }}>
            Special Request Order
          </h3>
          <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
            Order window closed or custom order required. Submit for support approval.
          </p>
        </div>
      </div>

      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: '12px 16px', margin: '16px 0', fontSize: 13, color: '#334155', display: 'flex', alignItems: 'center', gap: 8 }}>
        <span className="msym" style={{ color: 'var(--primary)' }}>
          {menu.meal_type === 'MORNING' ? 'wb_twilight' : 'nights_stay'}
        </span>
        <div>
          <strong style={{ color: '#1e293b' }}>{mealLabel}</strong> &nbsp;•&nbsp; {menu.date}
        </div>
      </div>

      {/* Tiffins Stepper */}
      <div style={{ marginBottom: 16 }}>
        <label style={{ fontWeight: 700, fontSize: 13, color: '#1e293b', display: 'block', marginBottom: 6 }}>
          Number of Tiffins
        </label>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: '#f1f5f9', padding: '6px 12px', borderRadius: 12 }}>
          <button
            style={{ width: 32, height: 32, borderRadius: 8, border: 'none', background: '#ffffff', color: '#1e293b', cursor: 'pointer', fontWeight: 800, fontSize: 16 }}
            onClick={() => setTiffins(t => Math.max(1, t - 1))} disabled={sending}
          >
            -
          </button>
          <span style={{ fontWeight: 800, fontSize: 15, flex: 1, textAlign: 'center', color: '#1e293b' }}>{tiffins}</span>
          <button
            style={{ width: 32, height: 32, borderRadius: 8, border: 'none', background: '#ffffff', color: '#1e293b', cursor: 'pointer', fontWeight: 800, fontSize: 16 }}
            onClick={() => setTiffins(t => t + 1)} disabled={sending}
          >
            +
          </button>
        </div>
      </div>

      {/* Extra Rotis Stepper */}
      <div style={{ marginBottom: 16 }}>
        <label style={{ fontWeight: 700, fontSize: 13, color: '#1e293b', display: 'block', marginBottom: 6 }}>
          Extra Rotis <span style={{ fontWeight: 400, color: '#64748b' }}>(Optional)</span>
        </label>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: '#f1f5f9', padding: '6px 12px', borderRadius: 12 }}>
          <button
            style={{ width: 32, height: 32, borderRadius: 8, border: 'none', background: '#ffffff', color: '#1e293b', cursor: 'pointer', fontWeight: 800, fontSize: 16 }}
            onClick={() => setRotis(r => Math.max(0, r - 1))} disabled={sending}
          >
            -
          </button>
          <span style={{ fontWeight: 800, fontSize: 15, flex: 1, textAlign: 'center', color: '#1e293b' }}>{rotis}</span>
          <button
            style={{ width: 32, height: 32, borderRadius: 8, border: 'none', background: '#ffffff', color: '#1e293b', cursor: 'pointer', fontWeight: 800, fontSize: 16 }}
            onClick={() => setRotis(r => r + 1)} disabled={sending}
          >
            +
          </button>
        </div>
      </div>

      {/* Price Details Summary */}
      <div style={{ background: '#fff7ed', border: '1px solid #ffedd5', borderRadius: 12, padding: '12px 16px', marginBottom: 16 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: '#9a3412', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>
          Price Details
        </div>
        <div style={{ display: 'grid', gap: 6, fontSize: 13, color: '#475569' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>{tiffins}× Meal Service (@ ₹{mealPrice.toFixed(2)})</span>
            <strong style={{ color: '#1e293b' }}>₹{tiffinTotal.toFixed(2)}</strong>
          </div>
          {rotis > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{rotis}× Extra Rotis (@ ₹{rotiPrice.toFixed(2)})</span>
              <strong style={{ color: '#1e293b' }}>₹{rotiTotal.toFixed(2)}</strong>
            </div>
          )}
          <div style={{ height: 1, background: '#fed7aa', margin: '2px 0' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 800, color: '#9a3412' }}>
            <span>Total Estimated Price:</span>
            <span>₹{grandTotal.toFixed(2)}</span>
          </div>
        </div>
      </div>

      {/* Note */}
      <div style={{ marginBottom: 24 }}>
        <label style={{ fontWeight: 700, fontSize: 13, color: '#1e293b', display: 'block', marginBottom: 6 }}>
          Special Note <span style={{ fontWeight: 400, color: '#64748b' }}>(Optional)</span>
        </label>
        <textarea
          rows={3}
          style={{ width: '100%', padding: '10px 14px', borderRadius: 12, border: '1px solid #cbd5e1', fontSize: 13, fontFamily: 'inherit', resize: 'none' }}
          placeholder="State special instructions or reasons for your request…"
          value={note}
          onChange={e => setNote(e.target.value)}
          disabled={sending}
        />
      </div>

      <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
        <button
          onClick={onClose} disabled={sending}
          style={{ padding: '10px 18px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#ffffff', color: '#64748b', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
        >
          Cancel
        </button>
        <button
          onClick={handleSend} disabled={sending}
          style={{
            display: 'flex', alignItems: 'center', gap: 6,
            padding: '10px 24px', borderRadius: 10, border: 'none',
            background: 'linear-gradient(135deg, var(--primary, #944a00), #7a3d00)',
            color: '#ffffff', fontSize: 13, fontWeight: 700, cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(148, 74, 0, 0.25)'
          }}
        >
          {sending ? <span className="spinner" style={{ width: 14, height: 14 }} /> : (
            <>
              <span className="msym">send</span>
              Send Request
            </>
          )}
        </button>
      </div>
    </ModalWrapper>
  )
}

// ── Shared modal wrapper ───────────────────────────────────────────────────────
function ModalWrapper({ children, onClose }) {
  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.45)',
      backdropFilter: 'blur(8px)',
      WebkitBackdropFilter: 'blur(8px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 9999, padding: '1rem',
    }} onClick={onClose}>
      <div style={{
        width: '100%', maxWidth: '450px', padding: '1.75rem',
        background: '#ffffff',
        boxShadow: '0 20px 40px -10px rgba(0, 0, 0, 0.15), 0 0 0 1px rgba(0, 0, 0, 0.05)',
        borderRadius: '20px',
        color: '#1e293b',
      }} onClick={e => e.stopPropagation()}>
        {children}
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────
export default function CustomerMenuTab({ profile, hasRoom, orders = [], onMarkReached, onOrderCreated }) {
  const [menus, setMenus] = useState([])
  const [loading, setLoading] = useState(true)
  const [placing, setPlacing] = useState(null)
  const [toast, setToast] = useState(null)
  const [extraRotis, setExtraRotis] = useState({ MORNING: 0, EVENING: 0 })
  const [quantities, setQuantities] = useState({ MORNING: 1, EVENING: 1 })
  const [activeModal, setActiveModal] = useState(null)   // { type: 'confirm'|'late', meal_type, menu }
  const [receipt, setReceipt] = useState(null)
  const [adminId, setAdminId] = useState(null)

  const showToast = useCallback((type, msg) => {
    setToast({ type, msg })
    setTimeout(() => setToast(null), 4000)
  }, [])

  const fetchMenu = useCallback(async () => {
    try {
      const data = await menuApi.today()
      setMenus(Array.isArray(data) ? data : (data.results ?? []))
    } catch (err) {
      console.error('Failed to fetch today menu', err)
    } finally {
      setLoading(false)
    }
  }, [])

  // Pre-fetch admin ID for late order WS routing
  useEffect(() => {
    usersApi.getAdmin()
      .then(a => setAdminId(a?.id ?? null))
      .catch((err) => {
        console.warn('Failed to fetch admin in CustomerMenuTab. Trying history lookup...', err)
        api.get('/chat/')
          .then((data) => {
            const msgs = Array.isArray(data) ? data : (data.results ?? [])
            const adminMsg = msgs.find(
              m => m.sender_detail?.role === 'ADMIN' || m.receiver_detail?.role === 'ADMIN'
            )
            if (adminMsg) {
              const isAdminSender = adminMsg.sender_detail?.role === 'ADMIN'
              const foundAdminId = isAdminSender ? adminMsg.sender : adminMsg.receiver
              setAdminId(foundAdminId)
              console.log('Resolved admin ID in CustomerMenuTab from history:', foundAdminId)
            } else {
              console.warn('Could not resolve admin ID from history. Falling back to ID 2.')
              setAdminId(2)
            }
          })
          .catch(() => {
            setAdminId(2)
          })
      })
  }, [])

  useEffect(() => {
    fetchMenu()
    const intervalId = setInterval(fetchMenu, 8000)
    return () => clearInterval(intervalId)
  }, [fetchMenu])

  useWebSocket('/ws/dashboard/', {
    onMessage: () => fetchMenu(),
  })

  const updateQuantity = (meal_type, delta) =>
    setQuantities(prev => ({ ...prev, [meal_type]: Math.max(1, prev[meal_type] + delta) }))

  const updateExtraRoti = (meal_type, delta) =>
    setExtraRotis(prev => ({ ...prev, [meal_type]: Math.max(0, prev[meal_type] + delta) }))

  // ── Determine if cut-off has passed for a menu ────────────────────────────
  const isCutoffExpired = (menu) => {
    if (!menu?.cut_off_time) return false
    const now = new Date()
    const [hh, mm, ss = '00'] = menu.cut_off_time.split(':')
    const cutoff = new Date(now)
    cutoff.setHours(parseInt(hh, 10), parseInt(mm, 10), parseInt(ss, 10), 0)
    return now > cutoff
  }

  // ── Handle Order button click ─────────────────────────────────────────────
  const handleOrderClick = (meal_type, menu) => {
    setActiveModal({ type: 'confirm', meal_type, menu,
      quantity: quantities[meal_type],
      extra_roti_qty: extraRotis[meal_type],
    })
    setReceipt(null)
  }

  // ── Confirm normal order ──────────────────────────────────────────────────
  const handleConfirmOrder = async () => {
    if (!activeModal || activeModal.type !== 'confirm') return
    const { meal_type, quantity, extra_roti_qty, menu } = activeModal
    setPlacing(meal_type)
    try {
      const res = await ordersApi.create({ date: menu.date, meal_type, quantity, extra_roti_qty })
      setReceipt(res)
      if (onOrderCreated) await onOrderCreated()
    } catch (err) {
      showToast('error', err.message || 'Failed to place order')
      setActiveModal(null)
    } finally {
      setPlacing(null)
    }
  }

  const handleDownloadReceipt = () => {
    if (!receipt) return
    const customerName = profile?.user_detail
      ? `${profile.user_detail.first_name} ${profile.user_detail.last_name}`.trim() || profile.user_detail.username
      : 'Customer'
    const roomName = profile?.room_detail
      ? `${profile.room_detail.name} (${profile.room_detail.group_name})`
      : 'No room assigned'
    const tiffinCost = receipt.quantity * parseFloat(receipt.price_charged)
    const rotiCost = receipt.extra_roti_qty * parseFloat(receipt.extra_roti_price)
    const hasDiscount = receipt.is_referral_discount_applied || (receipt.menu_details && receipt.menu_details.includes('50% Referral Discount Applied'))
    const discountNote = hasDiscount ? `\nDISCOUNT:    🎉 50% Referral Discount Applied (-50% OFF)` : ''
    const receiptText = `==================================\n        MEALMATE RECEIPT      \n==================================\nOrder ID:    #${receipt.id}\nDate:        ${receipt.date}\nMeal Type:   ${receipt.meal_type === 'MORNING' ? 'Morning Meal' : 'Evening Meal'}\nStatus:      ${receipt.status}\n----------------------------------\nCustomer:    ${customerName}\nDelivery:    ${roomName}\nPhone:       ${profile?.phone || 'N/A'}\n----------------------------------\nITEMS & CHARGES:\nMeals:       ${receipt.quantity} x ₹${receipt.price_charged} = ₹${tiffinCost.toFixed(2)}\nExtra Rotis: ${receipt.extra_roti_qty} x ₹${receipt.extra_roti_price} = ₹${rotiCost.toFixed(2)}${discountNote}\n----------------------------------\nGRAND TOTAL: ₹${parseFloat(receipt.total_price).toFixed(2)}\n==================================\n   Thank you for your order!      \n==================================`
    const blob = new Blob([receiptText], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `MealMate_Receipt_Order_${receipt.id}.txt`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  if (loading) {
    return (
      <div style={{ padding: '3rem', textAlign: 'center' }}>
        <span className="spinner" style={{ width: 36, height: 36 }} />
        <p style={{ marginTop: '1rem', color: 'var(--text-muted)' }}>Loading today's menu…</p>
      </div>
    )
  }

  const morningMenu = menus.find(m => m.meal_type === 'MORNING')
  const eveningMenu = menus.find(m => m.meal_type === 'EVENING')
  const todayStr = new Date().toLocaleDateString('en-CA')

  // ── Render a single menu card ─────────────────────────────────────────────
  const renderMenuCard = (menu, title, iconName) => {
    if (!menu) {
      return (
        <div className="orders-panel-card" style={{ padding: '32px 24px', textAlign: 'center', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 16 }}>
          <span className="msym" style={{ fontSize: 44, color: '#94a3b8', marginBottom: 8, display: 'block' }}>schedule</span>
          <h3 style={{ margin: '0 0 6px 0', fontSize: 18, fontWeight: 700, color: '#334155' }}>{title} Menu Not Published Yet</h3>
          <p style={{ margin: 0, fontSize: 14, color: '#64748b', fontWeight: 500 }}>The admin has not published the {title.toLowerCase()} menu for today.</p>
        </div>
      )
    }

    if (!menu.is_active) {
      return (
        <div className="orders-panel-card" style={{ padding: '32px 24px', textAlign: 'center', background: '#fff1f2', border: '1px solid #fecdd3', borderRadius: 16 }}>
          <span className="msym" style={{ fontSize: 44, color: '#e11d48', marginBottom: 8, display: 'block' }}>cancel</span>
          <h3 style={{ margin: '0 0 6px 0', fontSize: 18, fontWeight: 800, color: '#9f1239' }}>{title} Menu Cancelled for Today</h3>
          {menu.cancellation_reason ? (
            <div style={{ margin: '12px auto 0', maxWidth: 480, padding: '12px 16px', background: '#ffffff', border: '1px solid #fda4af', borderRadius: 12, color: '#881337', fontSize: 14, fontWeight: 600, textAlign: 'center' }}>
              💬 <strong>Reason:</strong> {menu.cancellation_reason}
            </div>
          ) : (
            <p style={{ margin: '4px 0 0', fontSize: 14, color: '#be123c', fontWeight: 500 }}>The admin has cancelled the {title.toLowerCase()} menu slot for today.</p>
          )}
        </div>
      )
    }

    const { meal_type, main_course_display, bread_display, rice_display, dal_display,
      starter = [], beverage = [], dessert = [], price, extra_roti_price, cut_off_time } = menu

    const hasRoti = bread_display && (bread_display.includes('Roti') || bread_display.includes('Thepala'))
    const activeOrder = orders.find(o => o.date === todayStr && o.meal_type === meal_type && o.status !== 'CANCELLED')
    const expired = isCutoffExpired(menu)

    return (
      <div className="orders-panel-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Header row */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--primary-fixed, #ffdcc9)', color: 'var(--primary, #944a00)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span className="msym" style={{ fontSize: 24 }}>{iconName}</span>
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--on-surface)' }}>{title} Menu</h3>
              <span style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>{meal_type === 'MORNING' ? 'Lunch Slot' : 'Dinner Slot'}</span>
            </div>
          </div>
          <div style={{ fontWeight: 800, color: 'var(--primary, #944a00)', fontSize: 22 }}>₹{price}</div>
        </div>

        {/* Countdown / expired badge */}
        {cut_off_time && (
          <div>
            <CountdownBadge cutOffTimeStr={cut_off_time} mealType={meal_type} hasOrdered={Boolean(activeOrder)} />
          </div>
        )}

        {/* Menu items grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '20px' }}>
          <div style={{ background: '#f8fafc', padding: 14, borderRadius: 12, border: '1px solid #e2e8f0' }}>
            <p style={{ fontWeight: 700, color: '#64748b', fontSize: 11, textTransform: 'uppercase', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
              <span className="msym" style={{ fontSize: 16 }}>restaurant</span>
              Main Course
            </p>
            <p style={{ margin: 0, fontWeight: 600, color: '#1e293b', fontSize: 14 }}>{main_course_display || '-'}</p>
          </div>

          <div style={{ background: '#f8fafc', padding: 14, borderRadius: 12, border: '1px solid #e2e8f0' }}>
            <p style={{ fontWeight: 700, color: '#64748b', fontSize: 11, textTransform: 'uppercase', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
              <span className="msym" style={{ fontSize: 16 }}>bakery_dining</span>
              Bread &amp; Rice
            </p>
            <p style={{ margin: 0, fontWeight: 600, color: '#1e293b', fontSize: 14 }}>{bread_display || '-'} • {rice_display || '-'}</p>
          </div>

          <div style={{ background: '#f8fafc', padding: 14, borderRadius: 12, border: '1px solid #e2e8f0' }}>
            <p style={{ fontWeight: 700, color: '#64748b', fontSize: 11, textTransform: 'uppercase', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
              <span className="msym" style={{ fontSize: 16 }}>soup_kitchen</span>
              Dal
            </p>
            <p style={{ margin: 0, fontWeight: 600, color: '#1e293b', fontSize: 14 }}>{dal_display || '-'}</p>
          </div>
        </div>

        {(starter.length > 0 || beverage.length > 0 || dessert.length > 0) && (
          <div style={{ paddingTop: 16, borderTop: '1px solid var(--outline-variant, #e2e8f0)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '16px' }}>
            {starter.length > 0 && (
              <div>
                <p style={{ fontWeight: 700, color: '#64748b', fontSize: 11, textTransform: 'uppercase', marginBottom: 4 }}>Starter</p>
                <p style={{ margin: 0, fontSize: 13, color: '#334155', fontWeight: 500 }}>{starter.join(', ')}</p>
              </div>
            )}
            {beverage.length > 0 && (
              <div>
                <p style={{ fontWeight: 700, color: '#64748b', fontSize: 11, textTransform: 'uppercase', marginBottom: 4 }}>Beverage</p>
                <p style={{ margin: 0, fontSize: 13, color: '#334155', fontWeight: 500 }}>{beverage.join(', ')}</p>
              </div>
            )}
            {dessert.length > 0 && (
              <div>
                <p style={{ fontWeight: 700, color: '#64748b', fontSize: 11, textTransform: 'uppercase', marginBottom: 4 }}>Dessert</p>
                <p style={{ margin: 0, fontSize: 13, color: '#334155', fontWeight: 500 }}>{dessert.join(', ')}</p>
              </div>
            )}
          </div>
        )}

        {/* Action footer */}
        <div style={{ paddingTop: 16, borderTop: '1px solid var(--outline-variant, #e2e8f0)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>
          {activeOrder ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', padding: '12px 16px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 12 }}>
              <div>
                <p style={{ margin: 0, fontWeight: 700, color: '#16a34a', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className="msym">check_circle</span>
                  Order Placed
                </p>
                <p style={{ margin: '2px 0 0', fontSize: 13, color: '#475569' }}>
                  Status: {activeOrder.status} {activeOrder.quantity > 1 ? `| Qty: ${activeOrder.quantity}` : ''}
                </p>
              </div>
              {activeOrder.status === 'DISPATCHED' && (
                <button
                  onClick={() => onMarkReached(activeOrder.id)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    padding: '8px 16px', fontSize: 13, fontWeight: 700,
                    color: '#ffffff', background: '#16a34a', border: 'none',
                    borderRadius: 10, cursor: 'pointer',
                  }}
                >
                  <span className="msym">check_circle</span>
                  Mark Reached
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Quantity + extra roti controls */}
              {!expired && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px', alignItems: 'center' }}>
                  {/* Quantity */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontWeight: 700, fontSize: 13, color: '#1e293b' }}>Quantity</span>
                      <span style={{ fontSize: 11, color: '#64748b' }}>Meals to order</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#f1f5f9', padding: '4px 8px', borderRadius: 10 }}>
                      <button style={{ padding: '2px 8px', border: 'none', background: 'none', cursor: 'pointer', fontWeight: 800, fontSize: 16 }} onClick={() => updateQuantity(meal_type, -1)}>-</button>
                      <span style={{ fontWeight: 700, width: 20, textAlign: 'center', fontSize: 14 }}>{quantities[meal_type]}</span>
                      <button style={{ padding: '2px 8px', border: 'none', background: 'none', cursor: 'pointer', fontWeight: 800, fontSize: 16 }} onClick={() => updateQuantity(meal_type, 1)}>+</button>
                    </div>
                  </div>

                  {hasRoti && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <span style={{ fontWeight: 700, fontSize: 13, color: '#1e293b' }}>Extra Rotis?</span>
                        <span style={{ fontSize: 11, color: '#64748b' }}>+₹{extra_roti_price} each</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#f1f5f9', padding: '4px 8px', borderRadius: 10 }}>
                        <button style={{ padding: '2px 8px', border: 'none', background: 'none', cursor: 'pointer', fontWeight: 800, fontSize: 16 }} onClick={() => updateExtraRoti(meal_type, -1)}>-</button>
                        <span style={{ fontWeight: 700, width: 20, textAlign: 'center', fontSize: 14 }}>{extraRotis[meal_type]}</span>
                        <button style={{ padding: '2px 8px', border: 'none', background: 'none', cursor: 'pointer', fontWeight: 800, fontSize: 16 }} onClick={() => updateExtraRoti(meal_type, 1)}>+</button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Order button */}
              {!expired && (
                <button
                  onClick={() => handleOrderClick(meal_type, menu)}
                  disabled={placing === meal_type}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '10px 24px',
                    fontSize: 14,
                    fontWeight: 700,
                    color: '#ffffff',
                    background: 'linear-gradient(135deg, var(--primary, #944a00), #7a3d00)',
                    border: 'none',
                    borderRadius: 12,
                    cursor: 'pointer',
                    marginLeft: 'auto',
                    boxShadow: '0 4px 14px rgba(148, 74, 0, 0.25)',
                  }}
                >
                  {placing === meal_type ? (
                    <span className="spinner" style={{ width: 16, height: 16 }} />
                  ) : (
                    <>
                      <span className="msym">add_circle</span>
                      Order Meal
                    </>
                  )}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    )
  }

  return (
    <div style={{ paddingBottom: '2rem' }}>
      {toast && (
        <div className={`alert alert-${toast.type === 'success' ? 'success' : 'error'}`} style={{ marginBottom: '1rem' }}>
          {toast.msg}
        </div>
      )}

      <div style={{ display: 'grid', gap: '1.5rem' }}>
        {renderMenuCard(morningMenu, 'Morning', 'wb_twilight')}
        {renderMenuCard(eveningMenu, 'Evening', 'nights_stay')}
      </div>

      {/* ── Late Order Request Modal ───────────────────────────────────────── */}
      {activeModal?.type === 'late' && (
        <LateOrderModal
          menu={activeModal.menu}
          profile={profile}
          adminId={adminId}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* ── Normal Order Confirmation Modal ───────────────────────────────── */}
      {activeModal?.type === 'confirm' && (
        <ModalWrapper onClose={() => { if (!placing) { setActiveModal(null); setReceipt(null) } }}>
          {!receipt ? (
            <div style={{ padding: '0.5rem 0.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--surface-container-high, #e2e8f0)' }}>
                <div style={{ width: 42, height: 42, borderRadius: 12, background: 'linear-gradient(135deg, var(--primary, #944a00), #7a3d00)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
                  <span className="msym filled">restaurant_menu</span>
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: 'var(--on-surface, #1e293b)' }}>
                    Confirm Meal Order
                  </h3>
                  <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
                    Review your order summary before placing
                  </p>
                </div>
              </div>

              <div style={{ display: 'grid', gap: '0.85rem', marginBottom: '1.5rem', background: '#f8fafc', padding: '1.25rem', borderRadius: 16, border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#64748b', fontSize: '0.85rem', fontWeight: 600 }}>Meal Slot</span>
                  <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#1e293b', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span className="msym" style={{ fontSize: 16, color: 'var(--primary)' }}>
                      {activeModal.meal_type === 'MORNING' ? 'wb_twilight' : 'nights_stay'}
                    </span>
                    {activeModal.meal_type === 'MORNING' ? 'Morning Meal' : 'Evening Meal'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#64748b', fontSize: '0.85rem', fontWeight: 600 }}>Date</span>
                  <strong style={{ fontSize: '0.85rem', color: '#1e293b' }}>{new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#64748b', fontSize: '0.85rem', fontWeight: 600 }}>Quantity</span>
                  <strong style={{ fontSize: '0.85rem', color: '#1e293b' }}>{activeModal.quantity} Meal{activeModal.quantity > 1 ? 's' : ''}</strong>
                </div>
                {activeModal.extra_roti_qty > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: '#64748b', fontSize: '0.85rem', fontWeight: 600 }}>Extra Rotis</span>
                    <strong style={{ fontSize: '0.85rem', color: '#1e293b' }}>{activeModal.extra_roti_qty} Roti{activeModal.extra_roti_qty > 1 ? 's' : ''}</strong>
                  </div>
                )}

                <div style={{ height: 1, background: '#cbd5e1', margin: '0.25rem 0' }} />

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem' }}>
                  <span style={{ color: '#64748b' }}>Meal Cost ({activeModal.quantity} × ₹{activeModal.menu.price})</span>
                  <span style={{ fontWeight: 700, color: '#1e293b' }}>₹{(activeModal.quantity * activeModal.menu.price).toFixed(2)}</span>
                </div>
                {activeModal.extra_roti_qty > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem' }}>
                    <span style={{ color: '#64748b' }}>Extra Rotis ({activeModal.extra_roti_qty} × ₹{activeModal.menu.extra_roti_price})</span>
                    <span style={{ fontWeight: 700, color: '#1e293b' }}>₹{(activeModal.extra_roti_qty * activeModal.menu.extra_roti_price).toFixed(2)}</span>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: '#fff', borderRadius: 12, border: '1px solid #cbd5e1', marginTop: '0.25rem' }}>
                  <span style={{ fontSize: '0.95rem', fontWeight: 800, color: '#1e293b' }}>Grand Total</span>
                  <span style={{ fontSize: '1.3rem', fontWeight: 900, color: 'var(--primary, #944a00)' }}>
                    ₹{((activeModal.quantity * activeModal.menu.price) + (activeModal.extra_roti_qty * activeModal.menu.extra_roti_price)).toFixed(2)}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                <button
                  className="btn btn-ghost"
                  onClick={() => setActiveModal(null)}
                  disabled={placing}
                  style={{ borderRadius: 12, padding: '10px 20px', fontWeight: 600 }}
                >
                  Cancel
                </button>
                <button
                  className="btn btn-primary"
                  onClick={handleConfirmOrder}
                  disabled={placing}
                  style={{
                    borderRadius: 12,
                    padding: '10px 24px',
                    fontWeight: 700,
                    background: 'linear-gradient(135deg, var(--primary, #944a00), #7a3d00)',
                    minWidth: '130px',
                    boxShadow: '0 4px 14px rgba(148, 74, 0, 0.25)',
                  }}
                >
                  {placing ? <span className="spinner" style={{ width: 16, height: 16 }} /> : 'Confirm Order'}
                </button>
              </div>
            </div>
          ) : (
            // Modern Receipt view
            <div style={{ padding: '0.25rem' }}>
              <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
                <div style={{ width: 54, height: 54, borderRadius: '50%', background: '#dcfce7', color: '#15803d', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 0.75rem auto' }}>
                  <span className="msym filled" style={{ fontSize: 32 }}>check_circle</span>
                </div>
                <h3 style={{ margin: '0 0 0.25rem 0', fontSize: '1.35rem', fontWeight: 800, color: '#166534' }}>Order Placed Successfully!</h3>
                <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>Receipt & Invoice details below</p>
              </div>

              {/* Glassmorphism Receipt Card */}
              <div style={{
                background: 'linear-gradient(180deg, #ffffff, #f8fafc)',
                borderRadius: '16px',
                padding: '1.25rem',
                border: '1px solid #e2e8f0',
                boxShadow: '0 8px 24px rgba(0,0,0,0.06)',
                marginBottom: '1.25rem',
                position: 'relative',
                overflow: 'hidden',
              }}>
                <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4, background: 'linear-gradient(90deg, var(--primary, #944a00), #d97706)' }} />

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px dashed #cbd5e1' }}>
                  <div>
                    <span style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--primary)', background: '#fff7ed', padding: '3px 8px', borderRadius: 6 }}>
                      MealMate Receipt
                    </span>
                    <h4 style={{ margin: '0.35rem 0 0 0', fontSize: '1.1rem', fontWeight: 800, color: '#1e293b' }}>Order #{receipt.id}</h4>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ fontSize: '0.8rem', color: '#64748b' }}>{receipt.date}</span>
                  </div>
                </div>

                <div style={{ display: 'grid', gap: '0.5rem', fontSize: '0.85rem', color: '#334155', marginBottom: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748b' }}>Customer:</span>
                    <strong style={{ color: '#1e293b' }}>{profile?.user_detail ? `${profile.user_detail.first_name} ${profile.user_detail.last_name}`.trim() || profile.user_detail.username : 'Customer'}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748b' }}>Delivery Room:</span>
                    <strong style={{ color: '#1e293b' }}>{profile?.room_detail ? `${profile.room_detail.name} (${profile.room_detail.group_name})` : 'Assigned Room'}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748b' }}>Meal Slot:</span>
                    <strong style={{ color: '#1e293b' }}>{receipt.meal_type === 'MORNING' ? 'Morning Meal' : 'Evening Meal'}</strong>
                  </div>
                </div>

                <div style={{ height: 1, background: '#e2e8f0', marginBottom: '0.75rem' }} />

                {(receipt.is_referral_discount_applied || (receipt.menu_details && receipt.menu_details.includes('50% Referral Discount Applied'))) && (
                  <div style={{ background: '#dcfce7', border: '1px solid #86efac', borderRadius: 10, padding: '8px 12px', fontSize: '0.825rem', color: '#15803d', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, marginBottom: '0.85rem' }}>
                    <span className="msym">local_offer</span>
                    🎉 50% Referral Discount Applied to this order!
                  </div>
                )}

                <div style={{ display: 'grid', gap: '0.4rem', fontSize: '0.85rem', marginBottom: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{receipt.quantity}× Meal Service (@ ₹{receipt.price_charged})</span>
                    <strong style={{ color: '#1e293b' }}>₹{(receipt.quantity * receipt.price_charged).toFixed(2)}</strong>
                  </div>
                  {receipt.extra_roti_qty > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>{receipt.extra_roti_qty}× Extra Rotis (@ ₹{receipt.extra_roti_price})</span>
                      <strong style={{ color: '#1e293b' }}>₹{(receipt.extra_roti_qty * receipt.extra_roti_price).toFixed(2)}</strong>
                    </div>
                  )}
                  {(receipt.is_referral_discount_applied || (receipt.menu_details && receipt.menu_details.includes('50% Referral Discount Applied'))) && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16a34a', fontWeight: 700 }}>
                      <span>Referral Reward Savings:</span>
                      <span>50% OFF Applied</span>
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: '#fff7ed', borderRadius: 12, border: '1px solid #ffedd5' }}>
                  <span style={{ fontSize: '0.95rem', fontWeight: 800, color: '#9a3412' }}>Total Paid</span>
                  <span style={{ fontSize: '1.35rem', fontWeight: 900, color: 'var(--primary, #944a00)' }}>
                    ₹{((receipt.total_price != null && !isNaN(parseFloat(receipt.total_price)))
                      ? parseFloat(receipt.total_price)
                      : ((receipt.quantity || 1) * (receipt.price_charged || 0)) + ((receipt.extra_roti_qty || 0) * (receipt.extra_roti_price || 0))
                    ).toFixed(2)}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'space-between' }}>
                <button
                  className="btn btn-ghost"
                  onClick={handleDownloadReceipt}
                  style={{ borderRadius: 12, padding: '10px 16px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <span className="msym">download</span>
                  Download Receipt
                </button>
                <button
                  className="btn btn-primary"
                  onClick={() => { setActiveModal(null); setReceipt(null) }}
                  style={{ borderRadius: 12, padding: '10px 24px', fontWeight: 700, background: 'linear-gradient(135deg, var(--primary, #944a00), #7a3d00)' }}
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </ModalWrapper>
      )}
    </div>
  )
}
