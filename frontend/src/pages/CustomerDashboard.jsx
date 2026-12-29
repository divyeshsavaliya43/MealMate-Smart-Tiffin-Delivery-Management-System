// src/pages/CustomerDashboard.jsx
import { useEffect, useState, useCallback, useRef } from 'react'
import { useAuth } from '../context/AuthContext'
import { ordersApi, profileApi, api } from '../api/client'
import { useWebSocket } from '../hooks/useWebSocket'
import ChatPanel from '../components/ChatPanel'
import CustomerMenuTab from '../components/customer/CustomerMenuTab'
import CustomerTrackingTab from '../components/customer/CustomerTrackingTab'
import CustomerLedgerTab from '../components/customer/CustomerLedgerTab'
import CustomerReferralTab from '../components/customer/CustomerReferralTab'
import CustomerProfileModal from '../components/customer/CustomerProfileModal'
import ConfirmLogoutModal from '../components/ConfirmLogoutModal'
import LegalDocModal from '../components/LegalDocModal'
import '../admin.css'

function formatTimeAgo(dateStr) {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  const diffMs = new Date() - date
  const diffMins = Math.floor(diffMs / 60000)
  if (diffMins < 1) return 'Just now'
  if (diffMins < 60) return `${diffMins}m ago`
  const diffHrs = Math.floor(diffMins / 60)
  if (diffHrs < 24) return `${diffHrs}h ago`
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

export default function CustomerDashboard() {
  const { user, logout } = useAuth()
  const [tab, setTab] = useState('menu')

  const [profile, setProfile]   = useState(null)
  const [orders, setOrders]     = useState([])
  const [payments, setPayments] = useState([])
  const [loading, setLoading]   = useState(true)
  const [chatUnread, setChatUnread] = useState(0)

  // Modal States
  const [showLogoutModal, setShowLogoutModal]   = useState(false)
  const [showProfileModal, setShowProfileModal] = useState(false)
  const [isRefreshing, setIsRefreshing]         = useState(false)
  const [legalDoc, setLegalDoc]                 = useState(null)
  
  const cancellingRef = useRef(new Set())
  const [cancellingIds, setCancellingIds] = useState(new Set())
  const [reminder, setReminder] = useState(null)

  // Notifications state
  const [notifications, setNotifications] = useState([])
  const [showNotifMenu, setShowNotifMenu] = useState(false)
  const notifContainerRef = useRef(null)

  // ── Fetch notifications ──────────────────────────────────────────────────
  const fetchNotifications = useCallback(() => {
    api.get('/notifications/')
      .then(data => {
        setNotifications(Array.isArray(data) ? data : (data.results ?? []))
      })
      .catch(() => {})
  }, [])



  const handleDismissReminder = async () => {
    if (!reminder) return
    if (reminder.id) {
      sessionStorage.setItem(`dismissed_rem_${reminder.id}`, 'true')
      try {
        await api.post('/profiles/dismiss-reminder/', { reminder_id: reminder.id })
      } catch (err) {
        console.error('Failed to dismiss reminder', err)
      }
    }
    setReminder(null)
  }

  // ── Calculate unread chat messages ────────────────────────────────────────
  const refreshUnread = useCallback(() => {
    api.get('/chat/')
      .then(data => {
        const msgs = Array.isArray(data) ? data : (data.results ?? [])
        const count = msgs.filter(m => m.receiver === user?.id && !m.is_read).length
        setChatUnread(count)
      })
      .catch(() => {})
    fetchNotifications()
  }, [user, fetchNotifications])

  useEffect(() => {
    refreshUnread()
    const id = setInterval(refreshUnread, 15000)
    return () => clearInterval(id)
  }, [refreshUnread])

  // Click outside to close notification dropdown
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifContainerRef.current && !notifContainerRef.current.contains(e.target)) {
        setShowNotifMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const checkActiveReminder = useCallback(() => {
    api.get('/profiles/active-reminder/')
      .then(data => {
        if (data && data.id && data.amount > 0) {
          const dismissedInSession = sessionStorage.getItem(`dismissed_rem_${data.id}`)
          if (!dismissedInSession) {
            setReminder(data)
            return
          }
        }
        setReminder(null)
      })
      .catch(() => setReminder(null))
  }, [])

  // ── Fetch profile, orders and payments ───────────────────────────────────
  useEffect(() => {
    let cancelled = false
    const fetchData = async () => {
      try {
        const [prof, orderData, paymentData] = await Promise.all([
          profileApi.me().catch((err) => {
            if (err?.status === 404) return false
            throw err
          }),
          ordersApi.list().catch(() => ({ results: [] })),
          api.get('/payments/').catch(() => ({ results: [] })),
        ])
        if (!cancelled) {
          setProfile(prof)
          setOrders(Array.isArray(orderData) ? orderData : (orderData.results ?? []))
          setPayments(Array.isArray(paymentData) ? paymentData : (paymentData.results ?? []))
          checkActiveReminder()
        }
      } catch {
        if (!cancelled) setProfile(false)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    fetchData()
    return () => { cancelled = true }
  }, [checkActiveReminder])

  const fetchOrdersOnly = useCallback(async () => {
    try {
      const orderData = await ordersApi.list()
      setOrders(Array.isArray(orderData) ? orderData : (orderData.results ?? []))
    } catch (err) {
      console.error('Failed to fetch orders:', err)
    }
  }, [])

  const fetchPaymentsOnly = useCallback(async () => {
    try {
      const paymentData = await api.get('/payments/')
      setPayments(Array.isArray(paymentData) ? paymentData : (paymentData.results ?? []))
      
      const prof = await profileApi.me()
      setProfile(prof)
      checkActiveReminder()
    } catch (err) {
      console.error('Failed to fetch payments/profile:', err)
    }
  }, [checkActiveReminder])

  // ── Live WebSocket ────────────────────────────────────────────────────────
  const handleWsMessage = useCallback((msg) => {
    fetchNotifications()
    if (msg.type === 'order_status_update') {
      if (msg.created && msg.customer === user?.username) {
        fetchOrdersOnly()
      } else {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === msg.order_id
              ? { ...o, status: msg.status, is_cancellable: msg.is_cancellable }
              : o
          )
        )
      }
      profileApi.me().then(prof => setProfile(prof)).catch(() => {})
    } else if (msg.type === 'order_deleted') {
      setOrders((prev) => prev.filter((o) => o.id !== msg.order_id))
      profileApi.me().then(prof => setProfile(prof)).catch(() => {})
    } else if (msg.type === 'payment_update') {
      fetchPaymentsOnly()
    } else if (msg.type === 'chat_notification') {
      refreshUnread()
    }
  }, [fetchOrdersOnly, fetchPaymentsOnly, user, fetchNotifications, refreshUnread])

  useWebSocket('/ws/dashboard/', { onMessage: handleWsMessage })

  // ── Actions ──────────────────────────────────────────────────────────────
  const cancelOrder = async (id) => {
    if (cancellingRef.current.has(id)) return
    cancellingRef.current.add(id)
    setCancellingIds(new Set(cancellingRef.current))
    try {
      await ordersApi.cancel(id)
      setOrders((prev) => prev.filter((o) => o.id !== id))
    } catch (err) {
      alert(err.message || 'Could not cancel order')
    } finally {
      cancellingRef.current.delete(id)
      setCancellingIds(new Set(cancellingRef.current))
    }
  }

  const markOrderReached = async (id) => {
    try {
      await ordersApi.markReached(id)
      setOrders((prev) =>
        prev.map((o) =>
          o.id === id ? { ...o, status: 'REACHED', is_cancellable: false } : o
        )
      )
      const prof = await profileApi.me()
      setProfile(prof)
    } catch (err) {
      alert(err.message || 'Could not mark as reached')
    }
  }

  const handleGlobalRefresh = () => {
    setIsRefreshing(true)
    refreshUnread()
    fetchOrdersOnly()
    fetchPaymentsOnly()
    setTimeout(() => {
      setIsRefreshing(false)
    }, 800)
  }

  const handleMarkAllRead = async () => {
    try {
      await api.post('/notifications/mark-all-read/')
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })))
    } catch (err) {
      console.error('Failed to mark all notifications read:', err)
    }
  }

  const handleClearAll = async () => {
    try {
      await api.post('/notifications/clear-all/')
      setNotifications([])
    } catch (err) {
      console.error('Failed to clear notifications:', err)
    }
  }

  const handleNotifClick = async (notif) => {
    setShowNotifMenu(false)
    if (!notif.is_read) {
      try {
        await api.patch(`/notifications/${notif.id}/mark-read/`)
        setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, is_read: true } : n))
      } catch (err) {
        console.error('Failed to mark notification read:', err)
      }
    }
    if (notif.link_tab) {
      handleTabChange(notif.link_tab)
    }
  }

  const handleTabChange = (key) => {
    setTab(key)
    if (key === 'chat') setChatUnread(0)
  }

  const activeOrdersCount = orders.filter(o => o.status !== 'REACHED' && o.status !== 'CANCELLED').length

  const TABS = [
    { key: 'menu',     icon: 'restaurant_menu', label: 'Order Food',       badge: null },
    { key: 'tracking', icon: 'local_shipping',   label: 'Order Tracking',   badge: activeOrdersCount || null },
    { key: 'billing',  icon: 'payments',         label: 'Billing & Ledger', badge: null },
    { key: 'referral', icon: 'card_giftcard',    label: 'Refer & Earn',     badge: null },
    { key: 'chat',     icon: 'forum',            label: 'Chat Hub',         badge: chatUnread || null },
  ]

  const activeTab = TABS.find(t => t.key === tab)
  const hasRoom = Boolean(profile && profile?.room_detail?.name)
  const unreadNotifCount = notifications.filter(n => !n.is_read).length

  const getInitials = () => {
    const name = user?.first_name || user?.username || 'C'
    return name[0].toUpperCase()
  }

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', background: 'var(--surface-container-lowest, #f8fafc)' }}>
        <span className="spinner" style={{ width: 40, height: 40 }} />
        <p style={{ marginTop: 16, color: 'var(--on-surface-variant)', fontSize: 14, fontWeight: 500 }}>Loading customer portal…</p>
      </div>
    )
  }

  return (
    <div className="portal-admin portal-customer admin-layout">

      {/* ════════ SIDEBAR ════════════════════════════════════════════════ */}
      <aside className="admin-sidebar">

        {/* Brand - Clickable to jump to Order Food panel */}
        <div className="sidebar-brand" style={{ cursor: 'pointer' }} onClick={() => handleTabChange('menu')} title="Jump to Order Food panel">
          <div className="sidebar-brand-icon">
            <span className="msym filled">restaurant_menu</span>
          </div>
          <div>
            <div className="sidebar-brand-title">MealMate</div>
            <div className="sidebar-brand-sub">Customer Portal</div>
          </div>
        </div>

        {/* Nav */}
        <nav>
          {TABS.map(t => (
            <button
              key={t.key}
              id={`customer-tab-${t.key}`}
              className={`admin-nav-item ${tab === t.key ? 'active' : ''}`}
              onClick={() => handleTabChange(t.key)}
            >
              <span className="msym">{t.icon}</span>
              <span style={{ flex: 1 }}>{t.label}</span>
              {t.badge && (
                <span className="unread-badge">
                  {t.badge > 99 ? '99+' : t.badge}
                </span>
              )}
            </button>
          ))}
        </nav>

        {/* Footer */}
        <div className="admin-sidebar-footer">
          <button
            className="sidebar-new-meal-btn"
            onClick={() => handleTabChange('menu')}
          >
            <span className="msym">add_circle</span>
            Order Tiffin
          </button>
          <button
            className="sidebar-logout-btn"
            onClick={() => setShowLogoutModal(true)}
          >
            <span className="msym">logout</span>
            Logout
          </button>
        </div>
      </aside>

      {/* ════════ MAIN CONTENT ═══════════════════════════════════════════ */}
      <div className={`admin-content ${tab === 'chat' ? 'chat-mode' : ''}`}>

        {/* ── Top Navbar ─────────────────────────────────────────────── */}
        <header className="admin-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="msym" style={{ fontSize: 24, color: 'var(--primary)' }}>{activeTab?.icon}</span>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--on-surface)' }}>{activeTab?.label}</div>
              <div style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>
                {tab === 'menu' && "Explore daily menus and order your meal"}
                {tab === 'tracking' && "Real-time delivery progress & updates"}
                {tab === 'billing' && "Ledger history, payments & debits"}
                {tab === 'referral' && "Invite friends & earn 50% OFF discount credits"}
                {tab === 'chat' && "Direct support & special request orders"}
              </div>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              className={`topbar-btn ${isRefreshing ? 'is-refreshing' : ''}`}
              onClick={handleGlobalRefresh}
              disabled={isRefreshing}
              title="Refresh customer portal data"
            >
              <span className={`msym ${isRefreshing ? 'spin-icon' : ''}`}>
                {isRefreshing ? 'sync' : 'refresh'}
              </span>
              <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>

            {/* Notification Icon Button right side of refresh button */}
            <div style={{ position: 'relative' }} ref={notifContainerRef}>
              <button
                className={`topbar-btn topbar-notif-btn ${showNotifMenu ? 'active' : ''}`}
                onClick={() => setShowNotifMenu(prev => !prev)}
                title="Notifications"
                id="customer-notif-btn"
              >
                <span className="msym">notifications</span>
                {unreadNotifCount > 0 && (
                  <span className="notif-badge-dot" />
                )}
              </button>

              {/* Notification Dropdown Menu */}
              {showNotifMenu && (
                <div className="notif-dropdown">
                  <div className="notif-dropdown-header">
                    <div className="notif-dropdown-title">
                      Notifications
                      {unreadNotifCount > 0 && (
                        <span className="notif-count-pill">{unreadNotifCount}</span>
                      )}
                    </div>
                    {notifications.length > 0 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {unreadNotifCount > 0 && (
                          <button className="notif-mark-all-btn" onClick={handleMarkAllRead}>
                            Mark read
                          </button>
                        )}
                        <button className="notif-clear-all-btn" onClick={handleClearAll}>
                          Clear all
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="notif-dropdown-body">
                    {notifications.length === 0 ? (
                      <div className="notif-empty">
                        <span className="msym">notifications_paused</span>
                        <p>No notifications yet</p>
                      </div>
                    ) : (
                      notifications.map(n => (
                        <div
                          key={n.id}
                          className={`notif-item ${!n.is_read ? 'unread' : ''}`}
                          onClick={() => handleNotifClick(n)}
                        >
                          <div className={`notif-item-icon category-${(n.category || 'system').toLowerCase()}`}>
                            <span className="msym">
                              {n.category === 'ORDER' ? 'shopping_bag' : n.category === 'CHAT' ? 'forum' : 'info'}
                            </span>
                          </div>
                          <div className="notif-item-content">
                            <div className="notif-item-title">{n.title}</div>
                            <div className="notif-item-msg">{n.message}</div>
                            <div className="notif-item-time">{formatTimeAgo(n.created_at)}</div>
                          </div>
                          {!n.is_read && <div className="notif-unread-dot" />}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="topbar-divider" />

            <div className="topbar-user" style={{ cursor: 'pointer' }} onClick={() => setShowProfileModal(true)} title="Click to view & edit profile">
              <div className="topbar-user-text">
                <div className="topbar-user-name">
                  {user?.first_name
                    ? `${user.first_name} ${user.last_name || ''}`.trim()
                    : user?.username || 'Customer'}
                </div>
                <div className="topbar-user-role">
                  {profile?.room_detail?.name ? `Room: ${profile.room_detail.name}` : 'Valued Customer'}
                </div>
              </div>
              <div style={{ position: 'relative' }}>
                <div className="topbar-avatar">{getInitials()}</div>
                <div className="topbar-online-dot" />
              </div>
            </div>
          </div>
        </header>

        {/* ── Mobile tab bar ──────────────────────────────────────────── */}
        <div className="admin-tab-bar-mobile">
          {TABS.map(t => (
            <button
              key={t.key}
              className={tab === t.key ? 'active' : ''}
              onClick={() => handleTabChange(t.key)}
            >
              <span className="msym" style={{ fontSize: 16 }}>{t.icon}</span>
              {t.label}
              {t.badge && (
                <span className="unread-badge" style={{ marginLeft: 4 }}>
                  {t.badge > 99 ? '99+' : t.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* ── Active Tab Content ───────────────────────────────────────── */}
        {tab === 'menu' && (
          <div className="admin-page-content">
            <CustomerMenuTab 
              profile={profile} 
              hasRoom={hasRoom} 
              orders={orders} 
              onMarkReached={markOrderReached} 
              onOrderCreated={fetchOrdersOnly}
            />
          </div>
        )}

        {tab === 'tracking' && (
          <div className="admin-page-content">
            <CustomerTrackingTab
              orders={orders}
              onCancel={cancelOrder}
              onMarkReached={markOrderReached}
              cancellingIds={cancellingIds}
            />
          </div>
        )}

        {tab === 'billing' && (
          <div className="admin-page-content">
            <CustomerLedgerTab
              orders={orders}
              payments={payments}
              currentDebit={profile?.total_debit || 0}
            />
          </div>
        )}

        {tab === 'referral' && (
          <div className="admin-page-content">
            <CustomerReferralTab profile={profile} />
          </div>
        )}

        {tab === 'chat' && (
          <div className="admin-chat-wrapper">
            <ChatPanel fullHeight />
          </div>
        )}

        {/* ── Footer ──────────────────────────────────────────────────── */}
        {tab !== 'chat' && (
          <footer className="admin-footer">
            <div className="admin-footer-brand">
              <strong>MealMate</strong>
              <span className="admin-footer-sep">|</span>
              <span className="admin-footer-copy">© 2026 Customer Portal. Crafted for excellence.</span>
            </div>
            <div className="admin-footer-links">
              <a href="#" onClick={(e) => { e.preventDefault(); setLegalDoc('privacy') }}>Privacy Policy</a>
              <a href="#" onClick={(e) => { e.preventDefault(); setLegalDoc('terms') }}>Terms of Service</a>
              <a href="#" onClick={(e) => { e.preventDefault(); setLegalDoc('support') }}>Support</a>
            </div>
          </footer>
        )}
      </div>

      {/* Legal Documentation Modal */}
      {legalDoc && (
        <LegalDocModal
          docType={legalDoc}
          onClose={() => setLegalDoc(null)}
        />
      )}

      {/* ── Reminder Popup Modal ─────────────────────────────────────── */}
      {reminder && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 9999,
          animation: 'fadeInNotif 0.2s ease',
        }}>
          <div style={{
            background: '#ffffff',
            border: '1px solid var(--outline-variant, #e2e8f0)',
            borderRadius: 20,
            padding: '32px 24px',
            width: '100%',
            maxWidth: 380,
            textAlign: 'center',
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.2)',
          }}>
            <div style={{
              width: 64, height: 64, borderRadius: '50%',
              background: '#fef3c7', color: '#d97706',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 16px',
            }}>
              <span className="msym filled" style={{ fontSize: 32 }}>notifications_active</span>
            </div>
            <h3 style={{ fontSize: 18, fontWeight: 800, margin: '0 0 8px', color: '#1e293b' }}>
              Payment Reminder
            </h3>
            <p style={{ margin: '0 0 4px', color: '#64748b', fontSize: 13 }}>
              Your current outstanding debit is
            </p>
            <p style={{
              margin: '0 0 16px',
              fontSize: 32,
              fontWeight: 800,
              color: '#dc2626',
            }}>
              ₹{parseFloat(reminder.amount).toFixed(2)}
            </p>
            <p style={{ margin: '0 0 24px', color: '#64748b', fontSize: 13, lineHeight: 1.5 }}>
              Please settle this balance at your earliest convenience to continue seamless deliveries.
            </p>
            <button
              onClick={handleDismissReminder}
              style={{
                width: '100%',
                padding: '12px 20px',
                fontSize: 14,
                fontWeight: 700,
                color: '#ffffff',
                background: 'linear-gradient(135deg, var(--primary, #944a00), #7a3d00)',
                border: 'none',
                borderRadius: 12,
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(148, 74, 0, 0.25)',
              }}
            >
              Okay, Got it 👍
            </button>
          </div>
        </div>
      )}

      {/* Profile Details & Editing Modal */}
      <CustomerProfileModal
        show={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        profile={profile}
        user={user}
        onProfileUpdated={(updatedProf) => {
          setProfile(prev => ({ ...prev, ...updatedProf }))
        }}
      />

      {/* Logout Confirmation Modal */}
      <ConfirmLogoutModal
        show={showLogoutModal}
        onConfirm={() => { setShowLogoutModal(false); logout(); }}
        onCancel={() => setShowLogoutModal(false)}
      />
    </div>
  )
}
