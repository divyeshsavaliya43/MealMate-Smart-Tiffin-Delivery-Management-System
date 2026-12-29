// src/components/admin/AnalyticsDashboard.jsx
// Dashboard panel — new MealMate theme
// Income cards: Today · Monthly (with interactive month picker) · Total
// Customer Activity History table with period filter & navbar search filter
// CSV Export, date badge, interactive month selection

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { adminApi, isSameDay } from '../../api/adminApi'
import { api, paymentsApi } from '../../api/client'
import { useWebSocket } from '../../hooks/useWebSocket'
import WsIndicator from '../WsIndicator'
import CalendarPickerModal from '../CalendarPickerModal'

const PERIODS = [
  { key: 'daily',   label: 'Today'  },
  { key: 'monthly', label: 'Month'  },
  { key: 'total',   label: 'Total'  },
]

const SORT_OPTIONS = [
  { value: 'meals_desc', label: 'Max Meals (Top)', icon: 'trending_up' },
  { value: 'meals_asc',  label: 'Min Meals (Top)', icon: 'trending_down' },
  { value: 'money_desc', label: 'Highest Revenue', icon: 'payments' },
  { value: 'money_asc',  label: 'Lowest Revenue',  icon: 'attach_money' },
]

// Helper to generate past 12 months for selector
function getMonthOptions() {
  const opts = []
  const now = new Date()
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const label = d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    opts.push({ value: val, label })
  }
  return opts
}

// Avatar colour cycle
const AVATAR_CLASSES = ['tbl-avatar-a', 'tbl-avatar-b', 'tbl-avatar-c']

export default function AnalyticsDashboard({ searchTerm = '', refreshTrigger = 0 }) {
  const [orders,   setOrders]   = useState([])
  const [profiles, setProfiles] = useState([])
  const [payments, setPayments] = useState([])
  const [loading,  setLoading]  = useState(true)
  const [period,   setPeriod]   = useState('monthly')
  const [lastUpdated, setLastUpdated] = useState(null)

  // Interactive month picker state (defaults to current month YYYY-MM)
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  })
  const [showMonthPicker, setShowMonthPicker] = useState(false)

  // Calendar Date/Range filter state
  const [calendarRange, setCalendarRange]     = useState(null) // { startDate, endDate, label }
  const [showCalendarModal, setShowCalendarModal] = useState(false)

  // Meals / Revenue sorting state
  const [sortBy, setSortBy]           = useState('meals_desc') // 'meals_desc' | 'meals_asc' | 'money_desc' | 'money_asc'
  const [showSortMenu, setShowSortMenu] = useState(false)
  const sortDropdownRef                = useRef(null)

  // Click outside listener for sort dropdown
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (sortDropdownRef.current && !sortDropdownRef.current.contains(e.target)) {
        setShowSortMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const monthOptions = useMemo(() => getMonthOptions(), [])

  // ── Fetch ────────────────────────────────────────────────────────────────
  const fetchData = useCallback(() => {
    return Promise.all([
      adminApi.allOrders(),
      adminApi.allProfiles(),
      api.get('/menu/'),
      paymentsApi.list(),
    ]).then(([ord, prof, , pay]) => {
      setOrders(ord.results   ?? ord)
      setProfiles(prof.results ?? prof)
      setPayments(pay.results  ?? pay)
      setLastUpdated(new Date())
    }).catch(console.error)
  }, [])

  useEffect(() => {
    setLoading(true)
    fetchData().finally(() => setLoading(false))
  }, [fetchData])

  // ── Trigger manual refresh from navbar button ─────────────────────────────
  useEffect(() => {
    if (refreshTrigger > 0) {
      fetchData()
    }
  }, [refreshTrigger, fetchData])

  // ── WebSocket live updates ───────────────────────────────────────────────
  const handleWsMessage = useCallback((msg) => {
    if (msg.type === 'order_status_update') {
      if (msg.created) {
        fetchData()
      } else {
        setOrders(prev =>
          prev.map(o => o.id === msg.order_id
            ? { ...o, status: msg.status, is_cancellable: msg.is_cancellable }
            : o
          )
        )
      }
    } else if (msg.type === 'order_deleted' || msg.type === 'payment_update') {
      fetchData()
    }
  }, [fetchData])

  const { status: wsStatus } = useWebSocket('/ws/dashboard/', { onMessage: handleWsMessage })

  // ── Filter logic for selected month ──────────────────────────────────────
  const isSelectedMonth = useCallback((dateStr) => {
    if (!dateStr) return false
    return dateStr.startsWith(selectedMonth)
  }, [selectedMonth])

  // ── Summary stats (income cards) ─────────────────────────────────────────
  const stats = useMemo(() => {
    const periodConfigs = [
      { key: 'daily',   label: 'Today',  filterFn: isSameDay   },
      { key: 'monthly', label: 'Month',  filterFn: isSelectedMonth },
      { key: 'total',   label: 'Total',  filterFn: () => true  },
    ]

    return periodConfigs.map(p => {
      const filteredPayments = payments.filter(pay => p.filterFn(pay.date))
      const total = filteredPayments.reduce((s, pay) => s + parseFloat(pay.amount || 0), 0)
      const filteredOrders = orders.filter(o => p.filterFn(o.date) && o.status === 'REACHED')
      const count = filteredOrders.reduce((s, o) => s + parseInt(o.quantity || 1), 0)
      return { ...p, total, count }
    })
  }, [payments, orders, isSelectedMonth])

  // ── User breakdown table ──────────────────────────────────────────────────
  const [isRefreshingBtn, setIsRefreshingBtn] = useState(false)

  const handleRefreshBtnClick = async () => {
    setIsRefreshingBtn(true)
    await fetchData()
    setTimeout(() => {
      setIsRefreshingBtn(false)
    }, 800)
  }

  const userBreakdown = useMemo(() => {
    const filterFn = period === 'daily'
      ? isSameDay
      : period === 'monthly'
        ? isSelectedMonth
        : period === 'custom' && calendarRange?.startDate
          ? (dateStr) => {
              if (!dateStr) return false
              const start = calendarRange.startDate
              const end = calendarRange.endDate || calendarRange.startDate
              return dateStr >= start && dateStr <= end
            }
          : () => true

    const validOrders = orders.filter(o => o.status === 'REACHED')
    const usersMap = {}

    profiles.forEach(prof => {
      const username = prof.user_detail
        ? `${prof.user_detail.first_name || ''} ${prof.user_detail.last_name || ''}`.trim()
          || prof.user_detail.username
        : `User ${prof.user}`
      usersMap[prof.user] = {
        userId: prof.user, username,
        totalTiffins: 0, totalMoney: 0,
        periodTiffins: 0, periodMoney: 0,
        joinedDate: prof.created_at || null,
      }
    })

    validOrders.forEach(o => {
      const u = usersMap[o.customer]; if (!u) return
      const qty = parseInt(o.quantity || 1)
      u.totalTiffins += qty
      if (filterFn(o.date)) u.periodTiffins += qty
    })

    payments.forEach(pay => {
      const u = usersMap[pay.customer]; if (!u) return
      const amt = parseFloat(pay.amount || 0)
      u.totalMoney += amt
      if (filterFn(pay.date)) u.periodMoney += amt
    })

    return Object.values(usersMap).sort((a, b) => {
      if (sortBy === 'meals_desc') {
        const valA = period === 'total' ? a.totalTiffins : a.periodTiffins
        const valB = period === 'total' ? b.totalTiffins : b.periodTiffins
        return valB - valA
      }
      if (sortBy === 'meals_asc') {
        const valA = period === 'total' ? a.totalTiffins : a.periodTiffins
        const valB = period === 'total' ? b.totalTiffins : b.periodTiffins
        return valA - valB
      }
      if (sortBy === 'money_asc') {
        const valA = period === 'total' ? a.totalMoney : a.periodMoney
        const valB = period === 'total' ? b.totalMoney : b.periodMoney
        return valA - valB
      }
      const valA = period === 'total' ? a.totalMoney : a.periodMoney
      const valB = period === 'total' ? b.totalMoney : b.periodMoney
      return valB - valA
    })
  }, [orders, profiles, payments, period, isSelectedMonth, calendarRange, sortBy])

  // ── Filter table rows based on Navbar Search input ────────────────────────
  const filteredUsers = useMemo(() => {
    if (!searchTerm || !searchTerm.trim()) return userBreakdown
    const query = searchTerm.toLowerCase().trim()
    return userBreakdown.filter(u => u.username.toLowerCase().includes(query))
  }, [userBreakdown, searchTerm])

  const periodGrandTotal = filteredUsers.reduce((s, r) => s + (period === 'total' ? r.totalMoney : r.periodMoney), 0)

  const selectedMonthLabel = monthOptions.find(m => m.value === selectedMonth)?.label
    || new Date(selectedMonth + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const todayBadgeStr = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

  // ── Export CSV Functionality ──────────────────────────────────────────────
  const handleExportCsv = () => {
    const headers = ['Customer', 'Status', 'Meals Delivered', 'Revenue (INR)']
    const csvRows = [
      headers.join(','),
      ...filteredUsers.map(u => [
        `"${u.username}"`,
        'Active',
        period === 'total' ? u.totalTiffins : u.periodTiffins,
        (period === 'total' ? u.totalMoney : u.periodMoney).toFixed(2),
      ].join(','))
    ]
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `customer-activity-${period}-${selectedMonth}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  // ── Loading ──────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '80px 24px' }}>
        <span className="spinner" style={{ width: 40, height: 40 }} />
        <p style={{ marginTop: 16, color: 'var(--on-surface-variant)', fontSize: 14 }}>Loading analytics…</p>
      </div>
    )
  }

  const [todayStat, monthlyStat, totalStat] = stats

  return (
    <div>
      {/* ── Page Header ───────────────────────────────────────────────────── */}
      <div className="admin-page-header" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <div>
          <h2 className="admin-page-title">Dashboard</h2>
          <p className="admin-page-subtitle">
            Monitor your revenue stream and active subscriber performance in real-time.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <WsIndicator status={wsStatus} />
          {lastUpdated && (
            <span style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>
              Updated {lastUpdated.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
          <button
            className={`btn-refresh ${isRefreshingBtn || loading ? 'is-refreshing' : ''}`}
            onClick={handleRefreshBtnClick}
            disabled={isRefreshingBtn || loading}
            title="Refresh analytics data"
          >
            <span className={`msym ${(isRefreshingBtn || loading) ? 'spin-icon' : ''}`}>
              {(isRefreshingBtn || loading) ? 'sync' : 'refresh'}
            </span>
            <span>{(isRefreshingBtn || loading) ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* ── Stat Cards ────────────────────────────────────────────────────── */}
      <div className="dash-cards-grid">

        {/* Today's Income */}
        <div className="dash-stat-card">
          <div className="dash-card-top">
            <div className="dash-card-icon icon-today">
              <span className="msym filled">calendar_today</span>
            </div>
            <span className="dash-card-badge badge-green">{todayBadgeStr}</span>
          </div>
          <div>
            <p className="dash-card-label">Today's Income</p>
            <p className="dash-card-value">
              ₹{todayStat.total.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </p>
            <div className="dash-card-sub">
              <span className="msym">inventory_2</span>
              <span>{todayStat.count} meals processed</span>
            </div>
          </div>
        </div>

        {/* Monthly Income (with interactive month dropdown) */}
        <div className="dash-stat-card">
          <div className="dash-card-top">
            <div className="dash-card-icon icon-monthly">
              <span className="msym filled">event_note</span>
            </div>

            {/* Clickable Month Selector Badge */}
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="dash-card-badge badge-orange"
                style={{
                  display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer',
                  border: '1px solid var(--primary-fixed)', background: 'var(--primary-fixed)',
                  color: 'var(--primary)', outline: 'none', transition: 'all 0.15s ease',
                }}
                onClick={() => setShowMonthPicker(prev => !prev)}
                title="Click to select a month"
              >
                <span>{selectedMonthLabel}</span>
                <span className="msym" style={{ fontSize: 16 }}>arrow_drop_down</span>
              </button>

              {showMonthPicker && (
                <div style={{
                  position: 'absolute', top: '110%', right: 0,
                  background: 'var(--surface-container-lowest)',
                  border: '1px solid var(--outline-variant)',
                  borderRadius: 14, padding: 8,
                  zIndex: 100, minWidth: 190, maxHeight: 240, overflowY: 'auto',
                  boxShadow: 'var(--shadow-lg)',
                }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--on-surface-variant)', padding: '4px 8px 8px', borderBottom: '1px solid var(--surface-container-high)', marginBottom: 4 }}>
                    Select Month:
                  </div>
                  {monthOptions.map(m => (
                    <button
                      key={m.value}
                      type="button"
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        width: '100%', textAlign: 'left',
                        padding: '8px 12px', border: 'none',
                        background: selectedMonth === m.value ? 'var(--primary-fixed)' : 'none',
                        color: selectedMonth === m.value ? 'var(--primary)' : 'var(--on-surface)',
                        borderRadius: 8, cursor: 'pointer', fontSize: 13, fontFamily: 'inherit', fontWeight: 600,
                      }}
                      onClick={() => {
                        setSelectedMonth(m.value)
                        setShowMonthPicker(false)
                      }}
                    >
                      <span>{m.label}</span>
                      {selectedMonth === m.value && (
                        <span className="msym" style={{ fontSize: 16, color: 'var(--primary)' }}>check</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div>
            <p className="dash-card-label">Monthly Income</p>
            <p className="dash-card-value">
              ₹{monthlyStat.total.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </p>
            <div className="dash-card-sub">
              <span className="msym">verified</span>
              <span>{monthlyStat.count} meals delivered</span>
            </div>
          </div>
        </div>

        {/* Total Income */}
        <div className="dash-stat-card card-total">
          <div className="dash-card-top" style={{ position: 'relative', zIndex: 1 }}>
            <div className="dash-card-icon icon-total">
              <span className="msym filled">payments</span>
            </div>
            <span className="dash-card-badge badge-white">All Time</span>
          </div>
          <div style={{ position: 'relative', zIndex: 1 }}>
            <p className="dash-card-label label-white">Total Income</p>
            <p className="dash-card-value value-white">
              ₹{totalStat.total.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </p>
            <div className="dash-card-sub sub-white">
              <span className="msym">history</span>
              <span>{totalStat.count} lifetime meals</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Customer Activity Table ────────────────────────────────────────── */}
      <section className="dash-table-section">
        <div className="dash-table-header">
          <div>
            <h4>Customer Activity History</h4>
            <p>Manage your subscribers and their billing details.</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            {/* Period selector with Small Calendar button on left */}
            <div className="period-selector" style={{ display: 'flex', alignItems: 'center' }}>
              <button
                type="button"
                className={`period-btn ${period === 'custom' ? 'active' : ''}`}
                onClick={() => setShowCalendarModal(true)}
                title="Pick custom date or multi-select range"
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '6px 10px' }}
              >
                <span className="msym" style={{ fontSize: 16 }}>calendar_month</span>
              </button>
              {PERIODS.map(({ key, label }) => (
                <button
                  key={key}
                  className={`period-btn ${period === key ? 'active' : ''}`}
                  onClick={() => { setPeriod(key); setCalendarRange(null) }}
                >
                  {label === 'Month' ? `Month (${selectedMonthLabel.split(' ')[0]})` : label}
                </button>
              ))}
            </div>
            <div className="dash-table-actions" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {/* Custom Order filter dropdown for Meals (Max/Min) */}
              <div style={{ position: 'relative' }} ref={sortDropdownRef}>
                <button
                  type="button"
                  onClick={() => setShowSortMenu(prev => !prev)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                    padding: '8px 14px', borderRadius: '12px',
                    border: '1px solid #cbd5e1', background: '#ffffff',
                    color: '#1e293b', fontSize: '13px', fontWeight: 700,
                    cursor: 'pointer', boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <span className="msym" style={{ fontSize: 18, color: 'var(--primary)' }}>
                    {sortBy.startsWith('meals') ? 'restaurant' : 'payments'}
                  </span>
                  <span>{SORT_OPTIONS.find(o => o.value === sortBy)?.label}</span>
                  <span className="msym" style={{ fontSize: 18, color: '#64748b', transform: showSortMenu ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>
                    expand_more
                  </span>
                </button>

                {showSortMenu && (
                  <div style={{
                    position: 'absolute', top: 'calc(100% + 6px)', right: 0,
                    width: '210px', background: '#ffffff', borderRadius: '16px',
                    boxShadow: '0 12px 32px rgba(0, 0, 0, 0.15)', border: '1px solid #e2e8f0',
                    padding: '6px', zIndex: 99, animation: 'popupScaleIn 0.2s ease',
                  }}>
                    {SORT_OPTIONS.map(opt => {
                      const isSelected = sortBy === opt.value
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => { setSortBy(opt.value); setShowSortMenu(false) }}
                          style={{
                            width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                            padding: '10px 12px', borderRadius: '10px', border: 'none',
                            background: isSelected ? '#fff7ed' : 'transparent',
                            color: isSelected ? '#c2410c' : '#334155',
                            fontSize: '13px', fontWeight: isSelected ? 700 : 600,
                            cursor: 'pointer', textAlign: 'left', transition: 'background 0.15s',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span className="msym" style={{ fontSize: 16, color: isSelected ? '#c2410c' : '#94a3b8' }}>
                              {opt.icon}
                            </span>
                            <span>{opt.label}</span>
                          </div>
                          {isSelected && <span className="msym" style={{ fontSize: 16, color: '#c2410c' }}>check</span>}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              <button className="dash-tbl-btn" onClick={handleExportCsv} title="Export customer data to CSV">
                <span className="msym">download</span>
                Export
              </button>
            </div>
          </div>
        </div>

        {filteredUsers.length === 0 ? (
          <div className="empty-state">
            <span className="msym">inbox</span>
            <p>{searchTerm ? `No customer found matching "${searchTerm}".` : 'No active users in this period.'}</p>
          </div>
        ) : (
          <>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th style={{ paddingLeft: 32 }}>Customer</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'center' }}>Meals</th>
                    <th style={{ textAlign: 'right', paddingRight: 32 }}>Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((row, idx) => {
                    const avatarClass = AVATAR_CLASSES[idx % AVATAR_CLASSES.length]
                    const initials = (row.username || 'U').trim().split(/\s+/).filter(Boolean).map(w => w[0] || '').join('').slice(0, 2).toUpperCase() || 'U'
                    return (
                      <tr key={row.userId}>
                        <td style={{ paddingLeft: 32 }}>
                          <div className="tbl-user-cell">
                            <div className={`tbl-avatar ${avatarClass}`}>{initials}</div>
                            <div>
                              <div className="tbl-name">{row.username}</div>
                              <div className="tbl-joined">
                                {period === 'total'
                                  ? `${row.totalTiffins} meals · ₹${row.totalMoney.toLocaleString('en-IN')} all-time`
                                  : `${row.periodTiffins} meals in ${selectedMonthLabel}`
                                }
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="status-badge status-active">
                            <span className="dot" style={{ animation: idx === 0 ? 'pulse 2s infinite' : 'none' }} />
                            Active
                          </span>
                        </td>
                        <td className="td-center" style={{ fontWeight: 600, color: 'var(--on-surface)' }}>
                          {period === 'total' ? row.totalTiffins : row.periodTiffins}
                        </td>
                        <td className="td-right" style={{ paddingRight: 32, fontWeight: 700, color: 'var(--on-surface)' }}>
                          ₹{(period === 'total' ? row.totalMoney : row.periodMoney).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* ── Grand Total Banner (Prominent & High Impact) ───────────────── */}
            <div style={{
              background: 'linear-gradient(135deg, #191c1d 0%, #2e3132 100%)',
              color: '#ffffff',
              padding: '24px 32px',
              borderTop: '1px solid rgba(255,255,255,0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 20,
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="msym" style={{ color: '#ffb783', fontSize: 20 }}>group</span>
                  <span style={{ fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.7)', fontWeight: 700 }}>
                    Active Customers ({period === 'custom' ? calendarRange?.label : period === 'daily' ? 'Today' : period === 'monthly' ? selectedMonthLabel : 'All Time'})
                  </span>
                </div>
                <p style={{ margin: '6px 0 0', fontSize: 18, fontWeight: 700, color: '#ffffff' }}>
                  Showing <strong style={{ color: '#ffb783' }}>{filteredUsers.length}</strong> active customer{filteredUsers.length !== 1 ? 's' : ''}
                </p>
              </div>

              <div style={{
                background: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(255, 255, 255, 0.18)',
                backdropFilter: 'blur(16px)',
                padding: '16px 32px',
                borderRadius: 20,
                display: 'flex',
                alignItems: 'center',
                gap: 24,
                boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
              }}>
                <div style={{
                  width: 48, height: 48, borderRadius: 14,
                  background: 'var(--primary)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 4px 16px rgba(148,74,0,0.4)',
                }}>
                  <span className="msym filled" style={{ color: '#ffffff', fontSize: 26 }}>payments</span>
                </div>
                <div>
                  <p style={{ margin: 0, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.15em', color: 'rgba(255,255,255,0.7)', fontWeight: 800 }}>
                    Grand Total ({period === 'custom' ? calendarRange?.label : period === 'monthly' ? selectedMonthLabel : PERIODS.find(p => p.key === period)?.label})
                  </p>
                  <p style={{ margin: '2px 0 0', fontSize: 32, fontWeight: 800, color: '#ffffff', letterSpacing: '-0.02em' }}>
                    ₹{periodGrandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                  </p>
                </div>
              </div>
            </div>
          </>
        )}
      </section>
      <CalendarPickerModal
        show={showCalendarModal}
        onClose={() => setShowCalendarModal(false)}
        onSelectRange={(range) => {
          if (range) {
            setCalendarRange(range)
            setPeriod('custom')
          } else {
            setCalendarRange(null)
            setPeriod('monthly')
          }
        }}
        initialStartDate={calendarRange?.startDate}
        initialEndDate={calendarRange?.endDate}
      />
    </div>
  )
}
