// src/components/ChatPanel.jsx
// Customer Chat Panel connecting to MealMate Support
// Supports WebSocket real-time + REST fallback messaging with modern UI & date dividers.

import { useEffect, useRef, useState, useCallback } from 'react'
import { useAuth }     from '../context/AuthContext'
import { useWebSocket } from '../hooks/useWebSocket'
import { api, usersApi, orderRequestApi, menuApi, ordersApi } from '../api/client'

// Dynamic gradient palette for support avatar
const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #944a00, #d97706)',
  'linear-gradient(135deg, #0284c7, #0369a1)',
  'linear-gradient(135deg, #059669, #047857)',
  'linear-gradient(135deg, #7c3aed, #6d28d9)',
]

function getAvatarGradient(name = '') {
  let charCodeSum = 0
  for (let i = 0; i < name.length; i++) {
    charCodeSum += name.charCodeAt(i)
  }
  return AVATAR_GRADIENTS[charCodeSum % AVATAR_GRADIENTS.length]
}

function formatDateHeader(timestamp) {
  if (!timestamp) return ''
  const d = new Date(timestamp)
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)

  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function ChatPanel({ fullHeight }) {
  const { user } = useAuth()

  const [adminId,   setAdminId]   = useState(null)
  const [messages,  setMessages]  = useState([])
  const [input,     setInput]     = useState('')
  const [sending,   setSending]   = useState(false)
  const [adminName, setAdminName] = useState('Support')

  // Late Order Request form state
  const [showOrderForm,    setShowOrderForm]    = useState(false)
  const [orderFormData,    setOrderFormData]    = useState({ meal_type: 'MORNING', quantity: 1, extra_roti_qty: 0, note: '' })
  const [orderFormSending, setOrderFormSending] = useState(false)
  const [orderFormError,   setOrderFormError]   = useState('')
  const [todayMenus,       setTodayMenus]       = useState([])
  const [todayOrders,      setTodayOrders]      = useState([])

  const bottomRef     = useRef(null)
  const inputRef      = useRef(null)
  const messagesRef   = useRef(null)
  const markedReadRef = useRef(new Set())
  const isAtBottomRef = useRef(true)

  // ── Fetch today's menus and orders ──────────────────────────────────────────
  useEffect(() => {
    Promise.all([
      menuApi.today().catch(() => []),
      ordersApi.list().catch(() => [])
    ]).then(([menusData, ordersData]) => {
      const menus = Array.isArray(menusData) ? menusData : []
      setTodayMenus(menus)
      
      const allOrders = Array.isArray(ordersData) ? ordersData : (ordersData.results ?? [])
      const todayStr = new Date().toLocaleDateString('en-CA')
      const tOrders = allOrders.filter(o => o.date === todayStr && o.status !== 'CANCELLED')
      setTodayOrders(tOrders)
    })
  }, [])

  const isCutoffExpired = (menu) => {
    if (!menu || !menu.cut_off_time) return false
    const now = new Date()
    const [hh, mm, ss = '00'] = menu.cut_off_time.split(':')
    const cutoff = new Date(now)
    cutoff.setHours(parseInt(hh, 10), parseInt(mm, 10), parseInt(ss, 10), 0)
    return now > cutoff
  }

  const morningMenu = todayMenus.find(m => m.meal_type === 'MORNING')
  const eveningMenu = todayMenus.find(m => m.meal_type === 'EVENING')
  
  const hasMorningOrder = todayOrders.some(o => o.meal_type === 'MORNING')
  const hasEveningOrder = todayOrders.some(o => o.meal_type === 'EVENING')

  const canRequestMorningLate = morningMenu && (isCutoffExpired(morningMenu) || hasMorningOrder)
  const canRequestEveningLate = eveningMenu && (isCutoffExpired(eveningMenu) || hasEveningOrder)
  const canRequestLateOrder = canRequestMorningLate || canRequestEveningLate

  useEffect(() => {
    if (!canRequestMorningLate && canRequestEveningLate) {
      setOrderFormData(p => ({ ...p, meal_type: 'EVENING' }))
    } else if (canRequestMorningLate && !canRequestEveningLate) {
      setOrderFormData(p => ({ ...p, meal_type: 'MORNING' }))
    }
  }, [canRequestMorningLate, canRequestEveningLate])

  // ── Fetch admin user ID on mount ──────────────────────────────────────────
  useEffect(() => {
    usersApi.getAdmin()
      .then((admin) => {
        setAdminId(admin.id)
        setAdminName(admin.first_name || admin.username || 'Support')
      })
      .catch((err) => {
        console.warn('Failed to fetch admin via getAdmin endpoint. Trying history lookup...', err)
        api.get('/chat/')
          .then((data) => {
            const msgs = Array.isArray(data) ? data : (data.results ?? [])
            const adminMsg = msgs.find(
              m => m.sender_detail?.role === 'ADMIN' || m.receiver_detail?.role === 'ADMIN'
            )
            if (adminMsg) {
              const isAdminSender = adminMsg.sender_detail?.role === 'ADMIN'
              const foundAdminId = isAdminSender ? adminMsg.sender : adminMsg.receiver
              const name = isAdminSender
                ? (adminMsg.sender_detail?.first_name || adminMsg.sender_detail?.username)
                : (adminMsg.receiver_detail?.first_name || adminMsg.receiver_detail?.username)
              setAdminId(foundAdminId)
              setAdminName(name || 'Support')
            } else {
              setAdminId(2)
            }
          })
          .catch(() => {
            setAdminId(2)
          })
      })
  }, [])

  // ── Load message history once admin ID is known ───────────────────────────
  useEffect(() => {
    if (!user) return
    api.get('/chat/')
      .then((data) => {
        const msgs = Array.isArray(data) ? data : (data.results ?? [])
        const conv = msgs.filter(
          (m) => m.sender === user.id || m.receiver === user.id
        )
        setMessages(conv)
      })
      .catch(() => {})
  }, [adminId, user])

  const handleScroll = useCallback(() => {
    const el = messagesRef.current
    if (!el) return
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    isAtBottomRef.current = distFromBottom < 60
  }, [])

  useEffect(() => {
    if (isAtBottomRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages])

  // ── Handle incoming WebSocket messages ────────────────────────────────────
  const handleWsMessage = useCallback((msg) => {
    if (msg.type === 'error') {
      console.error('[Chat] Backend error:', msg.detail)
      return
    }
    if (msg.type === 'chat_message') {
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev
        isAtBottomRef.current = true
        return [...prev, {
          id:           msg.id,
          sender:       msg.sender_id,
          receiver:     msg.sender_id === user?.id ? (adminId || 2) : user?.id,
          message_text: msg.message,
          timestamp:    msg.timestamp,
          is_read:      msg.is_read,
        }]
      })
    } else if (msg.type === 'message_read') {
      setMessages((prev) =>
        prev.map((m) =>
          msg.message_ids.includes(m.id) ? { ...m, is_read: true } : m
        )
      )
    }
  }, [user, adminId])

  const { send, status } = useWebSocket(
    adminId ? `/ws/chat/${adminId}/` : null,
    { onMessage: handleWsMessage, enabled: Boolean(adminId) }
  )

  useEffect(() => {
    if (status !== 'connected' || !user) return

    const unreadIds = messages
      .filter((m) => m.sender !== user.id && !m.is_read && !markedReadRef.current.has(m.id))
      .map((m) => m.id)

    if (unreadIds.length === 0) return

    unreadIds.forEach((id) => markedReadRef.current.add(id))
    send({ action: 'mark_read', message_ids: unreadIds })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, messages.length])

  // ── Always-enabled Send Message Handler ────────────────────────────────────
  const sendMessage = useCallback(async () => {
    const text = input.trim()
    if (!text || sending) return
    setSending(true)

    if (status === 'connected') {
      send({ action: 'send_message', message: text })
      setInput('')
      setSending(false)
      isAtBottomRef.current = true
      inputRef.current?.focus()
    } else {
      try {
        const targetReceiver = adminId || 2
        const res = await api.post('/chat/', { receiver: targetReceiver, message_text: text })
        setMessages(prev => {
          if (prev.some(m => m.id === res.id)) return prev
          return [...prev, res]
        })
        setInput('')
        isAtBottomRef.current = true
      } catch (err) {
        console.error('Failed to send message via REST fallback:', err)
      } finally {
        setSending(false)
        inputRef.current?.focus()
      }
    }
  }, [input, status, send, adminId, sending])

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage() }
  }

  // ── Submit late order request ──────────────────────────────────────────────
  const submitOrderRequest = useCallback(async () => {
    setOrderFormError('')
    setOrderFormSending(true)
    try {
      await orderRequestApi.create({
        meal_type:      orderFormData.meal_type,
        quantity:       orderFormData.quantity,
        extra_roti_qty: orderFormData.extra_roti_qty,
        note:           orderFormData.note,
      })
      setShowOrderForm(false)
      setOrderFormData({ meal_type: 'MORNING', quantity: 1, extra_roti_qty: 0, note: '' })
      const data = await api.get('/chat/')
      const msgs = Array.isArray(data) ? data : (data.results ?? [])
      const conv = msgs.filter((m) => m.sender === user.id || m.receiver === user.id)
      setMessages(conv)
      isAtBottomRef.current = true
    } catch (err) {
      const detail = err?.response?.data?.detail || err?.message || 'Failed to submit request.'
      setOrderFormError(detail)
    } finally {
      setOrderFormSending(false)
    }
  }, [orderFormData, user])

  return (
    <div className="admin-chat-hub" style={fullHeight ? { height: '100%', flex: 1, display: 'flex', flexDirection: 'column', borderRadius: 0, border: 'none' } : {}}>

      {/* ── Chat Header ──────────────────────────────────────────────── */}
      <div className="admin-chat-header" style={{ padding: '16px 24px', background: '#ffffff', borderBottom: '1px solid var(--outline-variant, #e2e8f0)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{
            width: 42, height: 42, borderRadius: '50%',
            background: getAvatarGradient(adminName),
            color: '#ffffff',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 16, fontWeight: 700,
            boxShadow: '0 4px 10px rgba(0,0,0,0.1)',
          }}>
            {adminName[0].toUpperCase()}
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--on-surface, #1e293b)' }}>
              {adminName} — MealMate Support
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
              <span style={{
                width: 8, height: 8, borderRadius: '50%',
                background: status === 'connected' ? '#16a34a' : '#d97706',
              }} />
              <span style={{ fontSize: 12, color: 'var(--on-surface-variant, #64748b)', fontWeight: 500 }}>
                {status === 'connected' ? 'Online • Real-Time Chat' : 'Connected via REST API'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Messages Container ────────────────────────────────────────── */}
      <div
        ref={messagesRef}
        className="admin-chat-messages-container"
        onScroll={handleScroll}
        style={{ flex: 1, overflowY: 'auto', padding: '24px', display: 'flex', flexDirection: 'column', gap: 16, background: '#f8fafc' }}
      >
        {messages.length === 0 && (
          <div style={{ margin: 'auto', textAlign: 'center', color: 'var(--on-surface-variant)', padding: 32 }}>
            <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#e2e8f0', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
              <span className="msym" style={{ fontSize: 32 }}>forum</span>
            </div>
            <h4 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700, color: '#1e293b' }}>MealMate Customer Support</h4>
            <p style={{ margin: 0, fontSize: 13 }}>Send a message to ask questions, request menu edits, or get delivery help.</p>
          </div>
        )}

        {messages.map((msg, index) => {
          const isMine = msg.sender === user?.id
          const time = new Date(msg.timestamp).toLocaleTimeString('en-IN', {
            hour: '2-digit', minute: '2-digit',
          })
          
          const prevMsg = messages[index - 1]
          const showDateHeader = !prevMsg || formatDateHeader(msg.timestamp) !== formatDateHeader(prevMsg.timestamp)

          return (
            <div key={msg.id || index} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {showDateHeader && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '12px 0 4px' }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', background: '#e2e8f0', padding: '3px 12px', borderRadius: 12, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    {formatDateHeader(msg.timestamp)}
                  </span>
                </div>
              )}

              {msg.order_request_data ? (
                (() => {
                  const req = msg.order_request_data
                  const statusStyles = {
                    PENDING:  { bg: '#fffbebfb', border: '#fde68a', color: '#d97706', icon: 'schedule', label: 'Pending Approval' },
                    ACCEPTED: { bg: '#f0fdf4', border: '#bbf7d0', color: '#16a34a', icon: 'check_circle', label: 'Accepted by Admin' },
                    REJECTED: { bg: '#fef2f2', border: '#fecaca', color: '#dc2626', icon: 'cancel', label: 'Rejected by Admin' },
                  }[req.status] || { bg: '#f8fafc', border: '#cbd5e1', color: '#64748b', icon: 'assignment', label: req.status }

                  return (
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <div style={{
                        maxWidth: 340,
                        background: statusStyles.bg,
                        border: `1px solid ${statusStyles.border}`,
                        borderRadius: 16,
                        padding: '16px',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.03)',
                      }}>
                        <div style={{ fontWeight: 800, fontSize: 14, color: statusStyles.color, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                          <span className="msym">{statusStyles.icon}</span>
                          <span>Late Order Request</span>
                        </div>
                        <div style={{ fontSize: 13, color: '#334155', lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <div><strong>Meal Slot:</strong> {req.meal_type === 'MORNING' ? '🌅 Morning Meal' : '🌙 Evening Meal'}</div>
                          <div><strong>Quantity:</strong> {req.quantity} tiffin{req.quantity > 1 ? 's' : ''} {req.extra_roti_qty > 0 && `(+${req.extra_roti_qty} extra rotis)`}</div>
                          <div><strong>Date:</strong> {req.date}</div>
                          {req.note && <div style={{ background: 'rgba(255,255,255,0.7)', padding: '6px 10px', borderRadius: 8, fontSize: 12 }}><em>"{req.note}"</em></div>}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, paddingTop: 10, borderTop: `1px dashed ${statusStyles.border}` }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: statusStyles.color, display: 'flex', alignItems: 'center', gap: 4 }}>
                            <span className="msym" style={{ fontSize: 14 }}>{statusStyles.icon}</span>
                            {statusStyles.label}
                          </span>
                          <span style={{ fontSize: 11, color: '#94a3b8' }}>{time}</span>
                        </div>
                      </div>
                    </div>
                  )
                })()
              ) : (
                <div style={{
                  display: 'flex',
                  justifyContent: isMine ? 'flex-end' : 'flex-start',
                }}>
                  <div style={{
                    maxWidth: '75%',
                    padding: '12px 18px',
                    borderRadius: isMine ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
                    background: isMine ? 'linear-gradient(135deg, var(--primary, #944a00), #7a3d00)' : '#ffffff',
                    color: isMine ? '#ffffff' : '#1e293b',
                    border: isMine ? 'none' : '1px solid #e2e8f0',
                    boxShadow: isMine ? '0 4px 12px rgba(148, 74, 0, 0.2)' : '0 2px 6px rgba(0,0,0,0.03)',
                    fontSize: 14,
                    lineHeight: 1.5,
                  }}>
                    <div>{msg.message_text}</div>
                    <div style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4,
                      marginTop: 4, fontSize: 11,
                      color: isMine ? 'rgba(255,255,255,0.75)' : '#94a3b8',
                    }}>
                      <span>{time}</span>
                      {isMine && (
                        <span title={msg.is_read ? 'Seen by admin' : 'Delivered'}>
                          {msg.is_read ? '✓✓' : '✓'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )
        })}
        <div ref={bottomRef} />
      </div>

      {/* ── Input & Late Order Drawer Area ───────────────────────────── */}
      <div style={{ background: '#ffffff', borderTop: '1px solid var(--outline-variant, #e2e8f0)', padding: 16 }}>

        {/* Special Request Order Drawer */}
        {showOrderForm && (
          <div style={{
            marginBottom: 16,
            padding: 20,
            background: '#fffbebfb',
            border: '1px solid #fde68a',
            borderRadius: 16,
            boxShadow: '0 4px 16px rgba(217, 119, 6, 0.08)',
            display: 'flex', flexDirection: 'column', gap: 14,
            animation: 'fadeInNotif 0.2s ease',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="msym" style={{ color: '#ea580c' }}>stars</span>
                <span style={{ fontWeight: 800, fontSize: 15, color: '#92400e' }}>Special Request Order</span>
              </div>
              <button
                type="button"
                onClick={() => setShowOrderForm(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#b45309' }}
              >
                <span className="msym">close</span>
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: '#78350f', display: 'block', marginBottom: 4 }}>Meal Slot</label>
                <select
                  value={orderFormData.meal_type}
                  onChange={e => setOrderFormData(p => ({ ...p, meal_type: e.target.value }))}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 10, border: '1px solid #fcd34d', background: '#ffffff', color: '#1e293b', fontSize: 13, fontWeight: 600 }}
                >
                  {canRequestMorningLate && <option value="MORNING">🌅 Morning Meal</option>}
                  {canRequestEveningLate && <option value="EVENING">🌙 Evening Meal</option>}
                </select>
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: '#78350f', display: 'block', marginBottom: 4 }}>Quantity (Tiffins)</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#ffffff', padding: '4px 8px', borderRadius: 10, border: '1px solid #fcd34d' }}>
                  <button type="button" style={{ border: 'none', background: 'none', cursor: 'pointer', fontWeight: 800 }} onClick={() => setOrderFormData(p => ({ ...p, quantity: Math.max(1, p.quantity - 1) }))}>-</button>
                  <span style={{ fontWeight: 700, flex: 1, textAlign: 'center', fontSize: 13 }}>{orderFormData.quantity}</span>
                  <button type="button" style={{ border: 'none', background: 'none', cursor: 'pointer', fontWeight: 800 }} onClick={() => setOrderFormData(p => ({ ...p, quantity: p.quantity + 1 }))}>+</button>
                </div>
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: '#78350f', display: 'block', marginBottom: 4 }}>Extra Rotis</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#ffffff', padding: '4px 8px', borderRadius: 10, border: '1px solid #fcd34d' }}>
                  <button type="button" style={{ border: 'none', background: 'none', cursor: 'pointer', fontWeight: 800 }} onClick={() => setOrderFormData(p => ({ ...p, extra_roti_qty: Math.max(0, p.extra_roti_qty - 1) }))}>-</button>
                  <span style={{ fontWeight: 700, flex: 1, textAlign: 'center', fontSize: 13 }}>{orderFormData.extra_roti_qty}</span>
                  <button type="button" style={{ border: 'none', background: 'none', cursor: 'pointer', fontWeight: 800 }} onClick={() => setOrderFormData(p => ({ ...p, extra_roti_qty: p.extra_roti_qty + 1 }))}>+</button>
                </div>
              </div>
            </div>

            {/* Price Details Breakdown */}
            {(() => {
              const activeMenu = orderFormData.meal_type === 'MORNING' ? morningMenu : eveningMenu
              const mPrice = parseFloat(activeMenu?.price || 0)
              const rPrice = parseFloat(activeMenu?.extra_roti_price || 0)
              const tCost = orderFormData.quantity * mPrice
              const rCost = orderFormData.extra_roti_qty * rPrice
              const totalEst = tCost + rCost
              return (
                <div style={{ background: '#ffffff', border: '1px solid #fcd34d', borderRadius: 12, padding: '10px 14px', fontSize: 12 }}>
                  <div style={{ fontWeight: 800, color: '#92400e', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    Price Details Breakdown
                  </div>
                  <div style={{ display: 'grid', gap: 4, color: '#78350f' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>{orderFormData.quantity}× Meal Service (@ ₹{mPrice.toFixed(2)})</span>
                      <strong style={{ color: '#1e293b' }}>₹{tCost.toFixed(2)}</strong>
                    </div>
                    {orderFormData.extra_roti_qty > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>{orderFormData.extra_roti_qty}× Extra Rotis (@ ₹{rPrice.toFixed(2)})</span>
                        <strong style={{ color: '#1e293b' }}>₹{rCost.toFixed(2)}</strong>
                      </div>
                    )}
                    <div style={{ height: 1, background: '#fcd34d', margin: '2px 0' }} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 13, color: '#92400e' }}>
                      <span>Total Estimated Price:</span>
                      <span>₹{totalEst.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              )
            })()}

            <div>
              <label style={{ fontSize: 12, fontWeight: 700, color: '#78350f', display: 'block', marginBottom: 4 }}>Special Note (Optional)</label>
              <input
                type="text"
                value={orderFormData.note}
                onChange={e => setOrderFormData(p => ({ ...p, note: e.target.value }))}
                placeholder="Special instructions or reasons for your request…"
                style={{ width: '100%', padding: '8px 12px', borderRadius: 10, border: '1px solid #fcd34d', background: '#ffffff', color: '#1e293b', fontSize: 13 }}
              />
            </div>

            {orderFormError && (
              <div style={{ fontSize: 12, color: '#dc2626', fontWeight: 600 }}>⚠️ {orderFormError}</div>
            )}

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => { setShowOrderForm(false); setOrderFormError('') }}
                style={{ padding: '8px 16px', borderRadius: 10, border: '1px solid #fcd34d', background: '#ffffff', color: '#78350f', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submitOrderRequest}
                disabled={orderFormSending}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '8px 20px', borderRadius: 10, border: 'none',
                  background: 'linear-gradient(135deg, #d97706, #b45309)',
                  color: '#ffffff', fontSize: 13, fontWeight: 700, cursor: 'pointer',
                  boxShadow: '0 4px 12px rgba(217, 119, 6, 0.3)'
                }}
              >
                {orderFormSending ? <span className="spinner" style={{ width: 14, height: 14 }} /> : (
                  <>
                    <span className="msym">send</span>
                    Send Special Request
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Text Input Row */}
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <textarea
            ref={inputRef}
            id="chat-input"
            rows={1}
            placeholder="Write a message to MealMate support…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            style={{
              flex: 1,
              padding: '12px 16px',
              borderRadius: 14,
              border: '1px solid var(--outline-variant, #cbd5e1)',
              fontSize: 14,
              fontFamily: 'inherit',
              resize: 'none',
              outline: 'none',
              transition: 'all 0.15s ease',
            }}
          />

          {canRequestLateOrder && (
            <button
              id="chat-late-order-btn"
              type="button"
              onClick={() => setShowOrderForm(p => !p)}
              title="Special Request Order"
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '12px 16px', borderRadius: 14,
                fontSize: 13, fontWeight: 700,
                color: showOrderForm ? '#ffffff' : '#d97706',
                background: showOrderForm ? '#d97706' : '#fffbebfb',
                border: '1px solid #fde68a',
                cursor: 'pointer',
                flexShrink: 0,
                transition: 'all 0.15s ease',
              }}
            >
              <span className="msym" style={{ fontSize: 18 }}>stars</span>
              <span>Special Request Order</span>
            </button>
          )}

          <button
            id="chat-send-btn"
            type="button"
            onClick={sendMessage}
            disabled={!input.trim() || sending}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '12px 20px', borderRadius: 14,
              fontSize: 14, fontWeight: 700,
              color: '#ffffff',
              background: !input.trim() || sending ? '#cbd5e1' : 'linear-gradient(135deg, var(--primary, #944a00), #7a3d00)',
              border: 'none', cursor: !input.trim() || sending ? 'not-allowed' : 'pointer',
              boxShadow: !input.trim() || sending ? 'none' : '0 4px 14px rgba(148, 74, 0, 0.25)',
              transition: 'all 0.15s ease',
            }}
            title="Send message"
          >
            {sending ? (
              <span className="spinner" style={{ width: 16, height: 16 }} />
            ) : (
              <>
                <span className="msym" style={{ fontSize: 18 }}>send</span>
                <span>Send</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
