// src/components/admin/AdminChatHub.jsx
// MealMate Admin Chat Hub:
//  - Left sidebar: customer conversations with gradient avatars, online indicators, and search
//  - Unread badges with pop animation
//  - Right: full chat window with date dividers, read receipts (✓✓), and order request cards
//  - WebSocket connection to /ws/chat/<customerId>/ with REST backup fallback

import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth }          from '../../context/AuthContext'
import { api, orderRequestApi } from '../../api/client'
import { useWebSocket }    from '../../hooks/useWebSocket'
import WsIndicator         from '../WsIndicator'

// Dynamic gradient palette for avatars
const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #944a00, #d97706)',
  'linear-gradient(135deg, #0284c7, #0369a1)',
  'linear-gradient(135deg, #059669, #047857)',
  'linear-gradient(135deg, #7c3aed, #6d28d9)',
  'linear-gradient(135deg, #db2777, #be185d)',
  'linear-gradient(135deg, #ea580c, #c2410c)',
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

export default function AdminChatHub({ initialTarget = null }) {
  const { user } = useAuth()

  const [conversations, setConversations] = useState([])   // [{ userId, username, messages, unread, preview }]
  const [selected,      setSelected]      = useState(null)  // userId of open conversation
  const [input,         setInput]         = useState('')
  const [loading,       setLoading]       = useState(true)
  const [search,        setSearch]        = useState('')
  const [actionLoading, setActionLoading] = useState({})  // { [reqId]: 'accept' | 'reject' }

  const bottomRef          = useRef(null)
  const inputRef           = useRef(null)
  const messagesAreaRef    = useRef(null)
  const isAtBottomRef      = useRef(true)
  const markedReadRef      = useRef(new Set())
  const lastTargetRef      = useRef(null)

  const selectedRef = useRef(selected)
  useEffect(() => { selectedRef.current = selected }, [selected])

  // ── Load all messages on mount ─────────────────────────────────────────
  const loadConversations = useCallback(() => {
    api.get('/chat/')
      .then(data => {
        const msgs = Array.isArray(data) ? data : (data.results ?? [])
        setConversations(prev => {
          const updated = buildConversations(msgs, user?.id)
          return updated.map(conv => {
            const existing = prev.find(p => p.userId === conv.userId)
            if (existing && conv.userId !== selectedRef.current) {
              return { ...conv, unread: Math.max(conv.unread, existing.unread) }
            }
            return conv
          })
        })
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [user])

  useEffect(() => {
    loadConversations()
  }, [user])

  useEffect(() => {
    const id = setInterval(loadConversations, 30000)
    return () => clearInterval(id)
  }, [loadConversations])

  // ── Persistent dashboard WS ───────────────────────────────────────────
  const handleDashboardMsg = useCallback((msg) => {
    if (msg.type !== 'chat_notification') return

    const { customer_id, sender_id, message_preview } = msg
    if (sender_id === user?.id) return

    loadConversations()

    setConversations(prev => {
      const convExists = prev.some(c => c.userId === customer_id)
      if (!convExists) {
        return [{
          userId:   customer_id,
          username: msg.sender_name || `Customer #${customer_id}`,
          messages: [],
          preview:  message_preview,
          unread:   1,
        }, ...prev]
      }
      return prev.map(conv =>
        conv.userId === customer_id && conv.userId !== selectedRef.current
          ? { ...conv, unread: conv.unread + 1, preview: message_preview }
          : conv
      )
    })
  }, [user, loadConversations])

  useWebSocket('/ws/dashboard/', { onMessage: handleDashboardMsg })

  // ── Auto-select conversation ─────────────────────────────────────────
  useEffect(() => {
    if (!initialTarget) return
    const key = `${initialTarget.userId}`
    if (lastTargetRef.current === key) return
    lastTargetRef.current = key
    if (loading) return
    selectCustomer(initialTarget.userId)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTarget, loading])

  // ── Total unread count ────────────────────────────────────────────────
  const totalUnread = conversations.reduce((sum, c) => sum + c.unread, 0)

  // ── Filtered conversation list ────────────────────────────────────────
  const filteredConvs = search.trim()
    ? conversations.filter(c =>
        c.username.toLowerCase().includes(search.toLowerCase())
      )
    : conversations

  const currentConv = conversations.find(c => c.userId === selected)
  const activeUsername = currentConv?.username || (initialTarget?.userId === selected ? initialTarget.username : null) || (selected ? `Customer #${selected}` : '')

  // ── Scroll to bottom ──────────────────────────────────────────────────
  useEffect(() => {
    if (!selected) return
    const t = setTimeout(() => {
      const el = messagesAreaRef.current
      if (el) el.scrollTop = el.scrollHeight
    }, 50)
    return () => clearTimeout(t)
  }, [selected])

  const handleScroll = useCallback(() => {
    const el = messagesAreaRef.current
    if (!el) return
    isAtBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60
  }, [])

  useEffect(() => {
    if (isAtBottomRef.current && messagesAreaRef.current) {
      messagesAreaRef.current.scrollTop = messagesAreaRef.current.scrollHeight
    }
  }, [currentConv?.messages?.length])

  // ── WebSocket for open conversation ───────────────────────────────────
  const handleWsMsg = useCallback((msg) => {
    if (msg.type === 'error') {
      console.error('[Chat] Backend error:', msg.detail)
      return
    }
    if (msg.type === 'chat_message') {
      setConversations(prev => {
        const isThisConv = (conv) =>
          conv.userId === msg.sender_id ||
          (conv.userId === selected && msg.sender_id === user?.id)

        const exists = prev.some(isThisConv)

        const newMsg = {
          id:           msg.id,
          sender:       msg.sender_id,
          receiver:     msg.sender_id === user?.id ? selected : user?.id,
          message_text: msg.message,
          timestamp:    msg.timestamp,
          is_read:      msg.is_read,
          sender_detail: { role: msg.sender_id === user?.id ? 'ADMIN' : 'CUSTOMER' },
        }

        if (!exists) {
          const newConv = {
            userId:   msg.sender_id,
            username: msg.sender_name || `User #${msg.sender_id}`,
            messages: [newMsg],
            preview:  msg.message,
            unread:   1,
          }
          api.get('/chat/').then(data => {
            const msgs = Array.isArray(data) ? data : (data.results ?? [])
            setConversations(buildConversations(msgs, user?.id))
          }).catch(() => {})
          return [newConv, ...prev]
        }

        return prev.map(conv => {
          if (!isThisConv(conv)) return conv

          const isDupe = conv.messages.some(m => m.id === msg.id)
          const isFromCustomer = msg.sender_id !== user?.id

          if (!isDupe) isAtBottomRef.current = true

          return {
            ...conv,
            messages: isDupe ? conv.messages : [...conv.messages, newMsg],
            preview:  msg.message,
            unread:   (!isDupe && isFromCustomer && conv.userId !== selected)
              ? conv.unread + 1
              : conv.unread,
          }
        })
      })
    } else if (msg.type === 'message_read') {
      setConversations(prev => prev.map(conv =>
        conv.userId === selected
          ? {
              ...conv,
              messages: conv.messages.map(m =>
                msg.message_ids.includes(m.id) ? { ...m, is_read: true } : m
              ),
            }
          : conv
      ))
    }
  }, [selected, user])

  const { send, status } = useWebSocket(
    selected ? `/ws/chat/${selected}/` : null,
    { onMessage: handleWsMsg, enabled: !!selected }
  )

  useEffect(() => {
    if (status !== 'connected' || !selected || !user) return

    const conv = conversations.find(c => c.userId === selected)
    if (!conv) return

    const unreadIds = conv.messages
      .filter(m => m.sender !== user.id && !m.is_read && !markedReadRef.current.has(m.id))
      .map(m => m.id)

    if (unreadIds.length === 0) return

    unreadIds.forEach(id => markedReadRef.current.add(id))
    send({ action: 'mark_read', message_ids: unreadIds })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, selected, currentConv?.messages?.length])

  const selectCustomer = (userId) => {
    setSelected(userId)
    setInput('')
    isAtBottomRef.current = true
    markedReadRef.current = new Set()
    setConversations(prev =>
      prev.map(c => c.userId === userId ? { ...c, unread: 0 } : c)
    )
    setTimeout(() => inputRef.current?.focus(), 100)
  }

  const sendReply = useCallback(() => {
    const text = input.trim()
    if (!text || !selected || status !== 'connected') return
    send({ action: 'send_message', message: text })
    setInput('')
    isAtBottomRef.current = true
    inputRef.current?.focus()
  }, [input, selected, status, send])

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendReply() }
  }

  if (loading) {
    return (
      <div className="chat-loading-state">
        <span className="spinner" style={{ width: 36, height: 36 }} />
        <p>Loading customer conversations…</p>
      </div>
    )
  }

  // Pre-process messages with date headers
  const messagesList = currentConv?.messages ?? []
  let lastDateStr = ''

  return (
    <div className="chat-hub-container">

      {/* ── Left Sidebar ─────────────────────────────────────────────── */}
      <div className="chat-sidebar font-ui">
        <div className="chat-sidebar-header">
          <div className="chat-sidebar-title">
            <span className="msym filled text-primary">chat</span>
            <span className="title-text">Conversations</span>
          </div>
          <div className="chat-sidebar-badges">
            {totalUnread > 0 && (
              <span className="chat-total-unread-badge">{totalUnread} new</span>
            )}
            <span className="chat-active-count">{conversations.length} active</span>
          </div>
        </div>

        {/* Search Input */}
        <div className="chat-search-wrap" style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <span className="msym search-ic">search</span>
          <input
            type="text"
            className="chat-search-input"
            placeholder="Search customers by name..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ paddingRight: search ? 32 : 12 }}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              title="Clear search"
              style={{
                position: 'absolute', right: 10, background: 'none', border: 'none',
                cursor: 'pointer', fontSize: 14, fontWeight: 700, color: 'var(--on-surface-variant)',
                opacity: 0.7, padding: '2px 4px'
              }}
            >
              ✕
            </button>
          )}
        </div>

        {/* Customer List */}
        <div className="chat-sidebar-list">
          {filteredConvs.length === 0 ? (
            <div className="chat-empty-sidebar">
              <span className="msym">{search ? 'person_search' : 'inbox'}</span>
              <p>{search ? 'No matching customer found' : 'No customer conversations'}</p>
            </div>
          ) : (
            filteredConvs.map(conv => {
              const bgGradient = getAvatarGradient(conv.username)
              return (
                <div
                  key={conv.userId}
                  className={`chat-customer-item ${selected === conv.userId ? 'selected' : ''}`}
                  onClick={() => selectCustomer(conv.userId)}
                >
                  <div className="chat-avatar-wrapper">
                    <div className="chat-avatar" style={{ background: bgGradient }}>
                      {conv.username[0]?.toUpperCase()}
                    </div>
                    {conv.unread > 0 && <span className="online-dot-pulse" />}
                  </div>

                  <div className="chat-customer-info">
                    <div className="chat-customer-top">
                      <span className="chat-customer-name">{conv.username}</span>
                      {conv.messages.length > 0 && (
                        <span className="chat-timestamp">
                          {formatTime(conv.messages.at(-1)?.timestamp)}
                        </span>
                      )}
                    </div>
                    <p className="chat-preview-text">
                      {conv.preview || 'No messages yet'}
                    </p>
                  </div>

                  {conv.unread > 0 && (
                    <span className="chat-unread-pill">{conv.unread > 99 ? '99+' : conv.unread}</span>
                  )}
                </div>
              )
            })
          )}
        </div>
      </div>

      {/* ── Main Chat Panel ─────────────────────────────────────────── */}
      <div className="chat-main-window font-ui">
        {!selected ? (
          <div className="chat-no-selection">
            <div className="icon-circle">
              <span className="msym filled">forum</span>
            </div>
            <h3>Select a Conversation</h3>
            <p>Choose a customer from the left sidebar to start live chatting and process orders.</p>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="chat-header-bar">
              <div className="chat-header-avatar" style={{ background: getAvatarGradient(activeUsername) }}>
                {activeUsername[0]?.toUpperCase() || 'U'}
              </div>
              <div className="chat-header-user">
                <h3 className="chat-header-name">{activeUsername}</h3>
                <div className="chat-status-row">
                  <span className={`status-dot ${status === 'connected' ? 'dot-online' : 'dot-offline'}`} />
                  <span className="status-label">
                    {status === 'connected' ? 'Connected Live' : 'Connecting WebSocket…'}
                  </span>
                </div>
              </div>
              <WsIndicator status={status} />
            </div>

            {/* Connection Banner */}
            {status === 'connecting' && (
              <div className="chat-connection-banner banner-connecting">
                <span className="spinner" style={{ width: 14, height: 14 }} />
                <span>Connecting live chat feed...</span>
              </div>
            )}
            {status === 'disconnected' && (
              <div className="chat-connection-banner banner-warning">
                <span className="msym">warning</span>
                <span>Connection paused — reconnecting automatically...</span>
              </div>
            )}
            {status === 'error' && (
              <div className="chat-connection-banner banner-error">
                <span className="msym">error</span>
                <span>Connection failed — retrying...</span>
              </div>
            )}

            {/* Messages Feed */}
            <div
              ref={messagesAreaRef}
              className="chat-messages-area"
              onScroll={handleScroll}
            >
              {messagesList.length === 0 && (
                <div className="chat-empty-thread">
                  <span className="msym">mark_chat_unread</span>
                  <p>No chat history yet with {activeUsername}. Send a message below!</p>
                </div>
              )}

              {messagesList.map(msg => {
                const isMine = msg.sender === user?.id
                const time = formatTime(msg.timestamp)
                const dateHeader = formatDateHeader(msg.timestamp)

                let showDateDivider = false
                if (dateHeader && dateHeader !== lastDateStr) {
                  showDateDivider = true
                  lastDateStr = dateHeader
                }

                // ── Order Request Card ────────────────────────────────────
                if (msg.order_request_data) {
                  const req = msg.order_request_data
                  const isPending  = req.status === 'PENDING'
                  const isAccepted = req.status === 'ACCEPTED'
                  const isRejected = req.status === 'REJECTED'
                  const isActing   = !!actionLoading[req.id]

                  const handleAccept = async () => {
                    setActionLoading(p => ({ ...p, [req.id]: 'accept' }))
                    try {
                      await orderRequestApi.accept(req.id)
                      const data = await api.get('/chat/')
                      const all  = Array.isArray(data) ? data : (data.results ?? [])
                      setConversations(prev => prev.map(conv => {
                        if (conv.userId !== selected) return conv
                        const msgs = all
                          .filter(m => (m.sender === conv.userId && m.receiver === user.id) ||
                                       (m.receiver === conv.userId && m.sender === user.id))
                          .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))
                        return { ...conv, messages: msgs }
                      }))
                    } catch (err) {
                      const detail = err?.response?.data?.detail || 'Failed to accept.'
                      alert(`❌ ${detail}`)
                    } finally {
                      setActionLoading(p => { const n = { ...p }; delete n[req.id]; return n })
                    }
                  }

                  const handleReject = async () => {
                    setActionLoading(p => ({ ...p, [req.id]: 'reject' }))
                    try {
                      await orderRequestApi.reject(req.id)
                      const data = await api.get('/chat/')
                      const all  = Array.isArray(data) ? data : (data.results ?? [])
                      setConversations(prev => prev.map(conv => {
                        if (conv.userId !== selected) return conv
                        const msgs = all
                          .filter(m => (m.sender === conv.userId && m.receiver === user.id) ||
                                       (m.receiver === conv.userId && m.sender === user.id))
                          .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))
                        return { ...conv, messages: msgs }
                      }))
                    } catch (err) {
                      const detail = err?.response?.data?.detail || 'Failed to reject.'
                      alert(`❌ ${detail}`)
                    } finally {
                      setActionLoading(p => { const n = { ...p }; delete n[req.id]; return n })
                    }
                  }

                  return (
                    <div key={msg.id} style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
                      {showDateDivider && (
                        <div className="chat-date-divider">
                          <span>{dateHeader}</span>
                        </div>
                      )}
                      <div className="chat-msg-row msg-theirs">
                        <div className={`chat-order-card ${isPending ? 'card-pending' : isAccepted ? 'card-accepted' : 'card-rejected'}`}>
                          <div className="card-top-header">
                            <span className="msym">stars</span>
                            <span className="hdr-text">Special Request Order</span>
                          </div>

                          <div className="card-body-details">
                            <div className="detail-row">
                              <span className="lbl">Customer:</span>
                              <span className="val">{currentConv?.username}</span>
                            </div>
                            <div className="detail-row">
                              <span className="lbl">Meal Slot:</span>
                              <span className="val badge-slot">{req.meal_type === 'MORNING' ? '☀️ Morning' : '🌙 Evening'}</span>
                            </div>
                            <div className="detail-row">
                              <span className="lbl">Quantity:</span>
                              <span className="val">{req.quantity} Tiffin{req.quantity > 1 ? 's' : ''} {req.extra_roti_qty > 0 && `+ ${req.extra_roti_qty} Rotis`}</span>
                            </div>
                            <div className="detail-row">
                              <span className="lbl">Delivery Date:</span>
                              <span className="val">{req.date}</span>
                            </div>
                            {req.note && (
                              <div className="detail-row">
                                <span className="lbl">Note:</span>
                                <span className="val note-text">{req.note}</span>
                              </div>
                            )}
                          </div>

                          {/* Action buttons */}
                          {isPending && (
                            <div className="card-action-btns">
                              <button
                                type="button"
                                className="btn-accept"
                                onClick={handleAccept}
                                disabled={isActing}
                              >
                                {isActing && actionLoading[req.id] === 'accept' ? (
                                  <><span className="spinner" style={{ width: 12, height: 12 }} /> Accepting...</>
                                ) : (
                                  <><span className="msym">check_circle</span> Accept Order</>
                                )}
                              </button>
                              <button
                                type="button"
                                className="btn-reject"
                                onClick={handleReject}
                                disabled={isActing}
                              >
                                {isActing && actionLoading[req.id] === 'reject' ? (
                                  <><span className="spinner" style={{ width: 12, height: 12 }} /> Rejecting...</>
                                ) : (
                                  <><span className="msym">cancel</span> Reject</>
                                )}
                              </button>
                            </div>
                          )}

                          {!isPending && (
                            <div className={`card-status-badge ${isAccepted ? 'badge-approved' : 'badge-declined'}`}>
                              <span className="msym">{isAccepted ? 'check' : 'close'}</span>
                              <span>{isAccepted ? 'Order Approved' : 'Request Declined'}</span>
                            </div>
                          )}

                          <div className="chat-msg-time" style={{ marginTop: 6, textAlign: 'right' }}>
                            {time}
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                }

                // ── Normal Message Bubble ──────────────────────────────────
                return (
                  <div key={msg.id} style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
                    {showDateDivider && (
                      <div className="chat-date-divider">
                        <span>{dateHeader}</span>
                      </div>
                    )}
                    <div className={`chat-msg-row ${isMine ? 'msg-mine' : 'msg-theirs'}`}>
                      <div className="chat-bubble font-chat-body">
                        <p className="bubble-text">{msg.message_text}</p>
                        <div className="bubble-meta">
                          <span className="bubble-time">{time}</span>
                          {isMine && (
                            <span className={`read-icon ${msg.is_read ? 'is-read' : ''}`} title={msg.is_read ? 'Seen' : 'Delivered'}>
                              {msg.is_read ? '✓✓' : '✓'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
              <div ref={bottomRef} />
            </div>

            {/* Input Bar */}
            <div className="chat-input-bar">
              <div className="chat-input-wrapper">
                <textarea
                  ref={inputRef}
                  className="chat-textarea"
                  rows={1}
                  placeholder={
                    status === 'connected'
                      ? `Message ${activeUsername}...`
                      : 'Connecting to customer...'
                  }
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  disabled={status !== 'connected'}
                />
                <span className="chat-input-hint">Enter to send</span>
              </div>
              <button
                type="button"
                className="chat-send-btn"
                onClick={sendReply}
                disabled={!input.trim() || status !== 'connected'}
                title="Send message"
              >
                <span className="msym">send</span>
                <span>Send</span>
              </button>
            </div>
          </>
        )}
      </div>

    </div>
  )
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatTime(timestamp) {
  if (!timestamp) return ''
  const d = new Date(timestamp)
  const now = new Date()
  const isToday = d.toDateString() === now.toDateString()
  if (isToday) {
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
  }
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

function buildConversations(messages, adminId) {
  const map = {}

  messages.forEach(msg => {
    const isSenderAdmin = msg.sender_detail?.role === 'ADMIN'
    const customerId = isSenderAdmin ? msg.receiver : msg.sender
    const customerUsername = isSenderAdmin
      ? (msg.receiver_detail?.username ?? `User #${msg.receiver}`)
      : (msg.sender_detail?.username   ?? `User #${msg.sender}`)

    if (!map[customerId]) {
      map[customerId] = {
        userId:   customerId,
        username: customerUsername,
        messages: [],
        preview:  '',
        unread:   0,
      }
    }

    map[customerId].messages.push(msg)

    if (!isSenderAdmin && !msg.is_read) {
      map[customerId].unread++
    }
  })

  return Object.values(map).map(conv => {
    const sorted = conv.messages.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))
    const last = sorted[sorted.length - 1]
    return {
      ...conv,
      messages: sorted,
      preview:  last?.message_text ?? '',
    }
  }).sort((a, b) => {
    const la = a.messages[a.messages.length - 1]?.timestamp ?? ''
    const lb = b.messages[b.messages.length - 1]?.timestamp ?? ''
    return lb.localeCompare(la)
  })
}
