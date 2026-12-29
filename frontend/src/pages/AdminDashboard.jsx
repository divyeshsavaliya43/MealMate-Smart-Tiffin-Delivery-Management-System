// src/pages/AdminDashboard.jsx
// Main Admin Portal — new MealMate themed layout
// Sidebar | Top Navbar | Content | Footer
// Lazy tab rendering to prevent concurrent request/WebSocket overload

import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useWebSocket } from '../hooks/useWebSocket'
import AnalyticsDashboard from '../components/admin/AnalyticsDashboard'
import AdminChatHub       from '../components/admin/AdminChatHub'
import MenuManagement     from '../components/admin/MenuManagement'
import AdminOrdersTab     from '../components/admin/AdminOrdersTab'
import DebitManagement    from '../components/admin/DebitManagement'
import SubscribersPanel   from '../components/admin/SubscribersPanel'
import ConfirmLogoutModal from '../components/ConfirmLogoutModal'
import LegalDocModal     from '../components/LegalDocModal'
import { api, ordersApi, paymentsApi } from '../api/client'
import '../admin.css'

// ── Tab Config ────────────────────────────────────────────────────────────────
const TABS = [
  { key: 'analytics',    icon: 'dashboard',        label: 'Dashboard'   },
  { key: 'menu',         icon: 'restaurant_menu',  label: 'Meal Plans'  },
  { key: 'subscribers',  icon: 'group',            label: 'Subscribers' },
  { key: 'orders',       icon: 'local_shipping',   label: 'Orders'      },
  { key: 'debit',        icon: 'payments',         label: 'Debits'      },
  { key: 'chat',         icon: 'forum',            label: 'Chat Hub'    },
]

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

export default function AdminDashboard() {
  const { user, logout } = useAuth()
  const [tab, setTab]                   = useState('analytics')
  const [showLogoutModal, setShowLogoutModal] = useState(false)
  const [legalDoc, setLegalDoc]               = useState(null)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [chatUnread, setChatUnread]     = useState(0)
  const [chatWrapperH, setChatWrapperH] = useState(null)
  
  // Independent search terms for each tab
  const [analyticsSearchTerm, setAnalyticsSearchTerm]     = useState('')
  const [subscribersSearchTerm, setSubscribersSearchTerm] = useState('')
  const [ordersSearchTerm, setOrdersSearchTerm]           = useState('')
  const [debitSearchTerm, setDebitSearchTerm]             = useState('')
  
  const [refreshTrigger, setRefreshTrigger] = useState(0)
  
  // Notifications state
  const [notifications, setNotifications] = useState([])
  const [showNotifMenu, setShowNotifMenu] = useState(false)
  const notifContainerRef = useRef(null)

  const adminContentRef = useRef(null)

  const [pendingOrdersCount, setPendingOrdersCount] = useState(0)
  const [debitCustomersCount, setDebitCustomersCount] = useState(0)
  const [sendingBulkReminders, setSendingBulkReminders] = useState(false)

  // ── Fetch notifications ──────────────────────────────────────────────────
  const fetchNotifications = useCallback(() => {
    api.get('/notifications/')
      .then(data => {
        setNotifications(Array.isArray(data) ? data : (data.results ?? []))
      })
      .catch(() => {})
  }, [])

  // ── Compute sidebar badge counts ─────────────────────────────────────────
  const fetchBadgeCounts = useCallback(() => {
    const todayStr = new Date().toLocaleDateString('en-CA')
    Promise.all([
      ordersApi.list().catch(() => []),
      api.get('/profiles/').catch(() => [])
    ]).then(([ordersData, profilesData]) => {
      const allOrders = Array.isArray(ordersData) ? ordersData : (ordersData.results ?? [])
      const pendingCount = allOrders.filter(o => o.date === todayStr && o.status === 'PENDING').length
      setPendingOrdersCount(pendingCount)

      const allProfiles = Array.isArray(profilesData) ? profilesData : (profilesData.results ?? [])
      const debitCount = allProfiles.filter(p => parseFloat(p.total_debit || 0) > 0).length
      setDebitCustomersCount(debitCount)
    }).catch(() => {})
  }, [])

  const refreshUnread = useCallback(() => {
    api.get('/chat/')
      .then(data => {
        const msgs = Array.isArray(data) ? data : (data.results ?? [])
        const count = msgs.filter(m => m.receiver === user?.id && !m.is_read).length
        setChatUnread(count)
      })
      .catch(() => {})
    fetchNotifications()
    fetchBadgeCounts()
  }, [user, fetchNotifications, fetchBadgeCounts])

  useEffect(() => {
    refreshUnread()
    const id = setInterval(refreshUnread, 15000)
    return () => clearInterval(id)
  }, [refreshUnread])

  // WebSocket real-time triggers for notifications and counts
  const handleWsMessage = useCallback((msg) => {
    fetchNotifications()
    fetchBadgeCounts()
    if (msg.type === 'chat_notification') {
      refreshUnread()
    }
  }, [fetchNotifications, refreshUnread, fetchBadgeCounts])

  useWebSocket('/ws/dashboard/', { onMessage: handleWsMessage })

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

  // ── Bulk Reminders Handler ──────────────────────────────────────────────
  const handleSendBulkReminders = async () => {
    setSendingBulkReminders(true)
    try {
      const res = await paymentsApi.sendBulkReminders()
      alert(res.detail || `Reminders sent to ${res.sent_count} debit customers.`)
      fetchNotifications()
    } catch (err) {
      alert(err?.message || 'Failed to send bulk payment reminders.')
    } finally {
      setSendingBulkReminders(false)
    }
  }

  // ── Refresh Handler for Topbar ───────────────────────────────────────────
  const handleGlobalRefresh = () => {
    setIsRefreshing(true)
    refreshUnread()
    fetchBadgeCounts()
    setRefreshTrigger(prev => prev + 1)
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

  // ── Chat tab: lock scroll + measure height ───────────────────────────────
  useEffect(() => {
    if (tab === 'chat') {
      document.body.classList.add('chat-active')
      const measure = () => {
        const content = adminContentRef.current
        if (!content) return
        setChatWrapperH(content.clientHeight - 0)
      }
      measure()
      window.addEventListener('resize', measure)
      return () => {
        document.body.classList.remove('chat-active')
        window.removeEventListener('resize', measure)
      }
    } else {
      document.body.classList.remove('chat-active')
    }
  }, [tab])

  const handleTabChange = (key) => {
    setTab(key)
    if (key === 'chat') setChatUnread(0)
  }

  // ── Avatar initials ──────────────────────────────────────────────────────
  const getInitials = () => {
    const name = user?.first_name || user?.username || 'A'
    return name[0].toUpperCase()
  }

  const unreadNotifCount = notifications.filter(n => !n.is_read).length

  return (
    <div className="portal-admin admin-layout">

      {/* ════════ SIDEBAR ════════════════════════════════════════════════ */}
      <aside className="admin-sidebar">

        {/* Brand - Clickable to jump to Admin Dashboard */}
        <div
          className="sidebar-brand"
          style={{ cursor: 'pointer' }}
          onClick={() => handleTabChange('analytics')}
          title="Jump to Admin Dashboard"
        >
          <div className="sidebar-brand-icon">
            <span className="msym filled">restaurant_menu</span>
          </div>
          <div>
            <div className="sidebar-brand-title">MealMate</div>
            <div className="sidebar-brand-sub">Admin Portal</div>
          </div>
        </div>

        {/* Nav */}
        <nav>
          {TABS.map(t => {
            let badge = null
            if (t.key === 'orders' && pendingOrdersCount > 0) badge = pendingOrdersCount
            if (t.key === 'debit' && debitCustomersCount > 0) badge = debitCustomersCount
            if (t.key === 'chat' && chatUnread > 0) badge = chatUnread

            return (
              <button
                key={t.key}
                id={`admin-tab-${t.key}`}
                className={`admin-nav-item ${tab === t.key ? 'active' : ''}`}
                onClick={() => handleTabChange(t.key)}
              >
                <span className="msym">{t.icon}</span>
                <span style={{ flex: 1 }}>{t.label}</span>
                {badge !== null && (
                  <span className="unread-badge">
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* Footer */}
        <div className="admin-sidebar-footer">
          <button
            className="sidebar-new-meal-btn"
            onClick={() => handleTabChange('menu')}
          >
            <span className="msym">add_circle</span>
            New Meal Plan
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
      <div className={`admin-content ${tab === 'chat' ? 'chat-mode' : ''}`} ref={adminContentRef}>

        {/* ── Top Navbar ─────────────────────────────────────────────── */}
        <header className="admin-topbar">
          {tab !== 'menu' && tab !== 'chat' ? (
            <div className="topbar-search">
              <span className="msym">search</span>
              <input
                type="text"
                placeholder={
                  tab === 'debit'
                    ? "Search customer by name or phone..."
                    : tab === 'subscribers'
                    ? "Search subscriber by name or ID..."
                    : tab === 'orders'
                    ? "Search orders by customer, meal, or status..."
                    : "Search customer by name..."
                }
                value={
                  tab === 'debit'
                    ? debitSearchTerm
                    : tab === 'subscribers'
                    ? subscribersSearchTerm
                    : tab === 'orders'
                    ? ordersSearchTerm
                    : analyticsSearchTerm
                }
                onChange={(e) => {
                  const val = e.target.value
                  if (tab === 'debit') setDebitSearchTerm(val)
                  else if (tab === 'subscribers') setSubscribersSearchTerm(val)
                  else if (tab === 'orders') setOrdersSearchTerm(val)
                  else setAnalyticsSearchTerm(val)
                }}
              />
              {(tab === 'debit' ? debitSearchTerm : tab === 'subscribers' ? subscribersSearchTerm : tab === 'orders' ? ordersSearchTerm : analyticsSearchTerm) && (
                <button
                  type="button"
                  className="topbar-search-clear"
                  title="Clear search text"
                  onClick={() => {
                    if (tab === 'debit') setDebitSearchTerm('')
                    else if (tab === 'subscribers') setSubscribersSearchTerm('')
                    else if (tab === 'orders') setOrdersSearchTerm('')
                    else setAnalyticsSearchTerm('')
                  }}
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer',
                    fontSize: 14, fontWeight: 700, color: 'var(--on-surface-variant)',
                    padding: '2px 6px', borderRadius: '50%', opacity: 0.7,
                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          ) : (
            <div style={{ flex: 1 }} />
          )}

          <div className="topbar-actions">
            <button
              className={`topbar-btn ${isRefreshing ? 'is-refreshing' : ''}`}
              onClick={handleGlobalRefresh}
              disabled={isRefreshing}
              title="Refresh dashboard data"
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
                id="admin-notif-btn"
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

            <div className="topbar-user">
              <div className="topbar-user-text">
                <div className="topbar-user-name">
                  {user?.first_name
                    ? `${user.first_name} ${user.last_name || ''}`.trim()
                    : user?.username || 'Admin'}
                </div>
                <div className="topbar-user-role">Super Admin</div>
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
              {t.key === 'chat' && chatUnread > 0 && (
                <span className="unread-badge" style={{ marginLeft: 4 }}>
                  {chatUnread > 99 ? '99+' : chatUnread}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* ── Active Tab Panel (Lazy mounted to prevent request storms) ── */}
        {tab === 'analytics' && (
          <div className="admin-page-content">
            <AnalyticsDashboard searchTerm={analyticsSearchTerm} refreshTrigger={refreshTrigger} />
          </div>
        )}

        {tab === 'menu' && (
          <div className="admin-page-content">
            <MenuManagement />
          </div>
        )}

        {tab === 'subscribers' && (
          <div className="admin-page-content">
            <SubscribersPanel searchTerm={subscribersSearchTerm} />
          </div>
        )}

        {tab === 'orders' && (
          <div className="admin-page-content">
            <AdminOrdersTab searchTerm={ordersSearchTerm} />
          </div>
        )}

        {tab === 'debit' && (
          <div className="admin-page-content">
            <DebitManagement searchTerm={debitSearchTerm} />
          </div>
        )}

        {tab === 'chat' && (
          <div
            className="admin-chat-wrapper"
            style={{
              display: 'flex',
              ...(chatWrapperH ? { height: chatWrapperH, maxHeight: chatWrapperH } : {}),
            }}
          >
            <AdminChatHub />
          </div>
        )}

        {/* ── Footer ──────────────────────────────────────────────────── */}
        {tab !== 'chat' && (
          <footer className="admin-footer">
            <div className="admin-footer-brand">
              <strong>MealMate</strong>
              <span className="admin-footer-sep">|</span>
              <span className="admin-footer-copy">© 2026 Admin Panel. Crafted for excellence.</span>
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

      {/* Confirmation Logout Modal */}
      <ConfirmLogoutModal
        show={showLogoutModal}
        onConfirm={() => { setShowLogoutModal(false); logout(); }}
        onCancel={() => setShowLogoutModal(false)}
      />
    </div>
  )
}
