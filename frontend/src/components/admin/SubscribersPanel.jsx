// src/components/admin/SubscribersPanel.jsx
// Subscribers Panel with Customer Detail Modal
// Shows revenue collected, meals delivered, avg completion
// Clicking customer name opens detailed view: Name, Phone, Address, Debit, Tiffin Orders History

import { useCallback, useEffect, useMemo, useState } from 'react'
import { adminApi } from '../../api/adminApi'
import { paymentsApi } from '../../api/client'
import CustomerProfileModal from '../customer/CustomerProfileModal'

// Status helpers
function computeStatus(totalReached, totalDebit, paymentCount) {
  if (totalReached === 0) return 'pending'   // No meals delivered yet
  if (totalDebit > 0)    return 'unpaid'     // Has outstanding balance
  if (paymentCount > 0)  return 'paid'       // Fully settled
  return 'paid'
}

function getMonthOptions() {
  const opts = []
  const now = new Date()
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    opts.push({
      value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    })
  }
  return opts
}

const AVATAR_CLASSES = ['tbl-avatar-a', 'tbl-avatar-b', 'tbl-avatar-c']

export default function SubscribersPanel({ searchTerm = '' }) {
  const [orders,   setOrders]   = useState([])
  const [profiles, setProfiles] = useState([])
  const [payments, setPayments] = useState([])
  const [loading,  setLoading]  = useState(true)
  const [monthFilter, setMonthFilter] = useState('all')
  const [showFilterMenu, setShowFilterMenu] = useState(false)

  // Customer Detail Modal State
  const [selectedSubscriber, setSelectedSubscriber] = useState(null)
  const [showEditProfileModal, setShowEditProfileModal] = useState(false)
  const [tiffinFilter, setTiffinFilter] = useState('all') // 'all' | 'paid' | 'unpaid' | 'pending'

  // Lock background window scrolling when details modal is open
  useEffect(() => {
    if (selectedSubscriber) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => { document.body.style.overflow = '' }
  }, [selectedSubscriber])

  const monthOptions = useMemo(() => getMonthOptions(), [])

  // Fetch all data
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const [ord, prof, pay] = await Promise.all([
        adminApi.allOrders(),
        adminApi.allProfiles(),
        paymentsApi.list(),
      ])
      setOrders(ord.results   ?? ord)
      setProfiles(prof.results ?? prof)
      setPayments(pay.results  ?? pay)
    } catch (err) {
      console.error('SubscribersPanel fetchData error:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  // Filter helper
  const matchesFilter = useCallback((dateStr) => {
    if (monthFilter === 'all') return true
    if (!dateStr) return false
    return dateStr.startsWith(monthFilter)
  }, [monthFilter])

  // ESC key listener for modal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSelectedSubscriber(null)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  // Build per-customer rows
  const rows = useMemo(() => {
    const reachedOrders = orders.filter(o =>
      o.status === 'REACHED' && matchesFilter(o.date)
    )
    const filteredPayments = payments.filter(p => matchesFilter(p.date))

    const computed = profiles.map((prof, idx) => {
      const username = prof.user_detail
        ? `${prof.user_detail.first_name || ''} ${prof.user_detail.last_name || ''}`.trim()
          || prof.user_detail.username
        : `User ${prof.user}`

      const userId = prof.user

      // Meals: reached orders for this customer in the filter period
      const userOrders = reachedOrders.filter(o => o.customer === userId)
      const mealsDelivered = userOrders.reduce((s, o) => s + parseInt(o.quantity || 1), 0)

      // Total possible orders
      const allReached = orders.filter(o => o.status === 'REACHED' && o.customer === userId)
      const totalEver = allReached.reduce((s, o) => s + parseInt(o.quantity || 1), 0)
      const completionPct = totalEver > 0 ? Math.round((mealsDelivered / totalEver) * 100) : 0

      // Amount paid
      const userPayments = filteredPayments.filter(p => p.customer === userId)
      const amountPaid = userPayments.reduce((s, p) => s + parseFloat(p.amount || 0), 0)

      // Total earned from this customer (all time payments)
      const allUserPayments = payments.filter(p => p.customer === userId)
      const totalEarned = allUserPayments.reduce((s, p) => s + parseFloat(p.amount || 0), 0)

      // Status
      const totalDebit = parseFloat(prof.total_debit || 0)
      const status = computeStatus(
        orders.filter(o => o.status === 'REACHED' && o.customer === userId).length,
        totalDebit,
        userPayments.length
      )

      const initials = (username || 'U').trim().split(/\s+/).filter(Boolean).map(w => w[0] || '').join('').slice(0, 2).toUpperCase() || 'U'
      const avatarClass = AVATAR_CLASSES[idx % AVATAR_CLASSES.length]

      return {
        userId, username, initials, avatarClass,
        mealsDelivered, totalEver, completionPct,
        amountPaid, status, totalDebit, totalEarned,
        profile: prof,
      }
    }).sort((a, b) => b.mealsDelivered - a.mealsDelivered)

    const q = (searchTerm || '').trim().toLowerCase()
    if (!q) return computed

    return computed.filter(r => {
      const mateId = `#mate-${String(r.userId).padStart(4, '0')}`.toLowerCase()
      const phone = (r.profile?.phone || '').toLowerCase()
      const address = (r.profile?.address || '').toLowerCase()
      return (
        r.username.toLowerCase().includes(q) ||
        mateId.includes(q) ||
        r.status.toLowerCase().includes(q) ||
        phone.includes(q) ||
        address.includes(q)
      )
    })
  }, [orders, profiles, payments, matchesFilter, searchTerm])

  // Summary stats
  const summary = useMemo(() => {
    const revenueCollected = payments
      .filter(p => matchesFilter(p.date))
      .reduce((s, p) => s + parseFloat(p.amount || 0), 0)

    const totalMeals = orders
      .filter(o => o.status === 'REACHED' && matchesFilter(o.date))
      .reduce((s, o) => s + parseInt(o.quantity || 1), 0)

    const completions = rows.map(r => r.completionPct)
    const avgCompletion = completions.length > 0
      ? Math.round(completions.reduce((s, c) => s + c, 0) / completions.length)
      : 0

    return { revenueCollected, totalMeals, avgCompletion }
  }, [payments, orders, rows, matchesFilter])

  // Export CSV
  const handleExport = () => {
    const headers = ['Customer', 'Phone', 'Address', 'Meals Delivered', 'Completion %', 'Amount Paid', 'Outstanding Debit', 'Status']
    const csvRows = [
      headers.join(','),
      ...rows.map(r => [
        `"${r.username}"`,
        `"${r.profile?.phone || ''}"`,
        `"${(r.profile?.address || '').replace(/"/g, '""')}"`,
        r.mealsDelivered,
        r.completionPct,
        r.amountPaid.toFixed(2),
        r.totalDebit.toFixed(2),
        r.status.toUpperCase(),
      ].join(','))
    ]
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href     = url
    a.download = `subscribers-${monthFilter}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  // Orders for selected modal customer
  const modalCustomerOrders = useMemo(() => {
    if (!selectedSubscriber) return []
    const custOrders = orders.filter(o => o.customer === selectedSubscriber.userId)
      .sort((a, b) => new Date(b.date) - new Date(a.date) || b.id - a.id)
    
    if (tiffinFilter === 'paid') return custOrders.filter(o => o.status === 'REACHED' && o.debit_paid)
    if (tiffinFilter === 'unpaid') return custOrders.filter(o => o.status === 'REACHED' && !o.debit_paid)
    if (tiffinFilter === 'pending') return custOrders.filter(o => o.status === 'PENDING' || o.status === 'DISPATCHED')
    return custOrders
  }, [selectedSubscriber, orders, tiffinFilter])

  const filterLabel = monthFilter === 'all'
    ? 'All Time'
    : monthOptions.find(m => m.value === monthFilter)?.label ?? monthFilter

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '80px 24px' }}>
        <span className="spinner" style={{ width: 40, height: 40 }} />
        <p style={{ marginTop: 16, color: 'var(--on-surface-variant)', fontSize: 14 }}>Loading subscribers…</p>
      </div>
    )
  }

  return (
    <div>
      {/* Page Header */}
      <div className="sub-header">
        <div>
          <nav style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--on-secondary-container, #526478)', marginBottom: 8 }}>
            <span>Subscribers</span>
            <span className="msym" style={{ fontSize: 14 }}>chevron_right</span>
            <span style={{ color: 'var(--primary)' }}>User History</span>
          </nav>
          <h2 className="admin-page-title" style={{ marginBottom: 4 }}>User Delivery History</h2>
          <p className="admin-page-subtitle">
            Detailed breakdown of meal performance and payments — {filterLabel}
          </p>
        </div>
        <div className="sub-header-btns" style={{ position: 'relative' }}>
          <button
            className="sub-btn-outline"
            onClick={() => setShowFilterMenu(v => !v)}
          >
            <span className="msym">calendar_today</span>
            {filterLabel}
          </button>
          {showFilterMenu && (
            <div style={{
              position: 'absolute', top: '110%', right: 0,
              background: 'var(--surface-container-lowest)',
              border: '1px solid var(--outline-variant)',
              borderRadius: 12, padding: 8,
              zIndex: 100, minWidth: 200,
              boxShadow: 'var(--shadow-lg)',
            }}>
              <button
                style={{
                  display: 'block', width: '100%', textAlign: 'left',
                  padding: '8px 16px', border: 'none', background: monthFilter === 'all' ? 'var(--primary-fixed)' : 'none',
                  color: monthFilter === 'all' ? 'var(--primary)' : 'var(--on-surface)',
                  borderRadius: 8, cursor: 'pointer', fontSize: 14, fontFamily: 'inherit', fontWeight: 500,
                }}
                onClick={() => { setMonthFilter('all'); setShowFilterMenu(false) }}
              >
                All Time
              </button>
              {monthOptions.map(m => (
                <button
                  key={m.value}
                  style={{
                    display: 'block', width: '100%', textAlign: 'left',
                    padding: '8px 16px', border: 'none',
                    background: monthFilter === m.value ? 'var(--primary-fixed)' : 'none',
                    color: monthFilter === m.value ? 'var(--primary)' : 'var(--on-surface)',
                    borderRadius: 8, cursor: 'pointer', fontSize: 14, fontFamily: 'inherit', fontWeight: 500,
                  }}
                  onClick={() => { setMonthFilter(m.value); setShowFilterMenu(false) }}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}
          <button className="sub-btn-dark" onClick={handleExport}>
            <span className="msym">download</span>
            Export Report
          </button>
        </div>
      </div>

      {/* Summary Stat Cards with Hover Animations */}
      <div className="sub-stats-grid">
        <div className="sub-stat-card animated-card">
          <div className="sub-stat-top">
            <span className="sub-stat-icon icon-revenue">
              <span className="msym filled">payments</span>
            </span>
            <span className="sub-stat-trend">Total Collected</span>
          </div>
          <p className="sub-stat-label">Revenue Collected</p>
          <p className="sub-stat-value">
            ₹{summary.revenueCollected.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </p>
        </div>

        <div className="sub-stat-card animated-card">
          <div className="sub-stat-top">
            <span className="sub-stat-icon icon-meals">
              <span className="msym filled">restaurant</span>
            </span>
            <span className="sub-stat-trend">Total Delivered</span>
          </div>
          <p className="sub-stat-label">Total Meals Delivered</p>
          <p className="sub-stat-value">{summary.totalMeals.toLocaleString()}</p>
        </div>

        <div className="sub-stat-card animated-card">
          <div className="sub-stat-top">
            <span className="sub-stat-icon icon-completion">
              <span className="msym filled">verified</span>
            </span>
            <span className="sub-stat-trend">Active Plans</span>
          </div>
          <p className="sub-stat-label">Average Completion</p>
          <p className="sub-stat-value">{summary.avgCompletion}%</p>
        </div>
      </div>

      {/* Subscribers Table */}
      <div className="dash-table-section">
        {rows.length === 0 ? (
          <div className="empty-state">
            <span className="msym">group_off</span>
            <p>{searchTerm ? `No subscriber found matching "${searchTerm}"` : 'No subscriber data for this period.'}</p>
          </div>
        ) : (
          <>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th style={{ paddingLeft: 32 }}>Customer Name</th>
                    <th>Meals Delivered</th>
                    <th>Completion</th>
                    <th style={{ textAlign: 'right' }}>Amount Paid</th>
                    <th style={{ textAlign: 'center' }}>Status</th>
                    <th style={{ textAlign: 'center', paddingRight: 32 }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(r => (
                    <tr key={r.userId}>
                      <td style={{ paddingLeft: 32 }}>
                        <div className="tbl-user-cell">
                          <div className={`tbl-avatar ${r.avatarClass}`}>{r.initials}</div>
                          <div>
                            <div className="tbl-name" style={{ fontWeight: 700, color: 'var(--primary)' }}>
                              {r.username}
                            </div>
                            <div className="tbl-joined">ID: #MATE-{String(r.userId).padStart(4, '0')}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 16, fontWeight: 500, color: 'var(--on-surface)' }}>
                            {r.mealsDelivered}
                          </span>
                          <span style={{ fontSize: 12, color: 'var(--secondary)', opacity: 0.6 }}>
                            / {r.totalEver} meals
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="sub-progress-bar">
                          <div
                            className="sub-progress-fill"
                            style={{ width: `${r.completionPct}%` }}
                          />
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', marginTop: 2, display: 'block' }}>
                          {r.completionPct}%
                        </span>
                      </td>
                      <td className="td-right" style={{ fontSize: 16, fontWeight: 700, color: 'var(--on-surface)' }}>
                        ₹{r.amountPaid.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </td>
                      <td className="td-center">
                        {r.status === 'paid' && (
                          <span className="status-badge status-paid">PAID</span>
                        )}
                        {r.status === 'unpaid' && (
                          <span className="status-badge status-unpaid">UNPAID</span>
                        )}
                        {r.status === 'pending' && (
                          <span className="status-badge status-pending">PENDING</span>
                        )}
                      </td>
                      <td className="td-center" style={{ paddingRight: 32 }}>
                        <button
                          className="btn-text-action"
                          style={{
                            padding: '6px 14px', borderRadius: 8, border: '1px solid var(--primary-fixed-dim)',
                            background: 'var(--primary-fixed)', color: 'var(--primary)', fontWeight: 600, fontSize: 13,
                            cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4,
                          }}
                          onClick={(e) => { e.stopPropagation(); setSelectedSubscriber(r); setTiffinFilter('all'); }}
                        >
                          <span className="msym" style={{ fontSize: 16 }}>visibility</span>
                          Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Table Footer Summary */}
            <div className="sub-table-footer">
              <div style={{ display: 'flex', alignItems: 'center', gap: 32 }}>
                <div className="sub-footer-stat">
                  <p>Total Users</p>
                  <p>{rows.length} Customer{rows.length !== 1 ? 's' : ''}</p>
                </div>
                <div className="sub-footer-divider" />
                <div className="sub-footer-stat">
                  <p>Total Deliveries</p>
                  <p>{rows.reduce((s, r) => s + r.mealsDelivered, 0)} Meals</p>
                </div>
              </div>
              <div className="sub-footer-total">
                <p>Grand Total ({filterLabel})</p>
                <p>₹{rows.reduce((s, r) => s + r.amountPaid, 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Customer Detail Modal */}
      {selectedSubscriber && (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 9999,
            background: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(6px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
          }}
          onClick={() => setSelectedSubscriber(null)}
        >
          <div
            style={{
              background: '#ffffff', borderRadius: 20, width: '100%', maxWidth: 880,
              maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)', border: '1px solid #e2e8f0',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div style={{ padding: '24px 32px', background: 'linear-gradient(135deg, #fff7ed, #ffffff)', borderBottom: '1px solid #fed7aa', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <div className={`tbl-avatar ${selectedSubscriber.avatarClass}`} style={{ width: 52, height: 52, fontSize: 20, fontWeight: 700 }}>
                  {selectedSubscriber.initials}
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: '#1e293b' }}>
                    {selectedSubscriber.username}
                  </h3>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 4, fontSize: 13, color: '#64748b' }}>
                    <span>ID: #MATE-{String(selectedSubscriber.userId).padStart(4, '0')}</span>
                    <span>•</span>
                    <span>Username: @{selectedSubscriber.profile?.user_detail?.username || 'user'}</span>
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setShowEditProfileModal(true)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    padding: '8px 14px', borderRadius: 10,
                    background: '#fff7ed', border: '1px solid #fed7aa',
                    color: '#ea580c', fontWeight: 700, fontSize: 13, cursor: 'pointer'
                  }}
                >
                  <span className="msym" style={{ fontSize: 18 }}>edit</span> Edit Profile
                </button>
                <button
                  style={{ background: '#f1f5f9', border: 'none', width: 36, height: 36, borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}
                  onClick={() => setSelectedSubscriber(null)}
                >
                  <span className="msym">close</span>
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div style={{ padding: 32, overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 24 }}>
              {/* Customer Info Card */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 16, padding: 24, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 20 }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="msym" style={{ fontSize: 16 }}>call</span> Phone Contact
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 600, color: '#0f172a' }}>
                    {selectedSubscriber.profile?.phone || 'Not provided'}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="msym" style={{ fontSize: 16 }}>location_on</span> Delivery Address
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 600, color: '#0f172a' }}>
                    {selectedSubscriber.profile?.address || 'Not provided'}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="msym" style={{ fontSize: 16 }}>schedule</span> Registered Date & Time
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 600, color: '#0f172a' }}>
                    {selectedSubscriber.profile?.created_at
                      ? new Date(selectedSubscriber.profile.created_at).toLocaleString('en-IN', {
                          day: '2-digit', month: 'short', year: 'numeric',
                          hour: '2-digit', minute: '2-digit', hour12: true,
                        })
                      : 'N/A'}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="msym" style={{ fontSize: 16 }}>payments</span> Total Earned
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: '#16a34a' }}>
                    ₹{(selectedSubscriber.totalEarned || 0).toFixed(2)}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="msym" style={{ fontSize: 16 }}>account_balance_wallet</span> Outstanding Debit
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: selectedSubscriber.totalDebit > 0 ? '#dc2626' : '#16a34a' }}>
                    ₹{selectedSubscriber.totalDebit.toFixed(2)}
                  </div>
                </div>
              </div>

              {/* Tiffin Orders Section */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0f172a' }}>Tiffin Order History</h4>
                    <p style={{ margin: '2px 0 0', fontSize: 13, color: '#64748b' }}>Complete log of tiffins ordered by {selectedSubscriber.username}</p>
                  </div>

                  {/* Filter Pills */}
                  <div style={{ display: 'flex', gap: 6, background: '#f1f5f9', padding: 4, borderRadius: 10 }}>
                    {[
                      { key: 'all', label: 'All Orders' },
                      { key: 'paid', label: 'Paid' },
                      { key: 'unpaid', label: 'Unpaid' },
                      { key: 'pending', label: 'Pending' },
                    ].map(f => (
                      <button
                        key={f.key}
                        style={{
                          border: 'none', padding: '6px 12px', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                          background: tiffinFilter === f.key ? '#ffffff' : 'transparent',
                          color: tiffinFilter === f.key ? 'var(--primary)' : '#64748b',
                          boxShadow: tiffinFilter === f.key ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                        }}
                        onClick={() => setTiffinFilter(f.key)}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {modalCustomerOrders.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '40px 20px', background: '#f8fafc', borderRadius: 12, border: '1px dashed #cbd5e1' }}>
                    <span className="msym" style={{ fontSize: 36, color: '#cbd5e1' }}>lunch_dining</span>
                    <p style={{ margin: '8px 0 0', fontSize: 14, color: '#64748b', fontWeight: 500 }}>No tiffin orders match the selected filter.</p>
                  </div>
                ) : (
                  <div style={{ border: '1px solid #e2e8f0', borderRadius: 14, overflow: 'hidden' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b', fontWeight: 600 }}>
                          <th style={{ padding: '12px 16px' }}>Date, Time & Meal Slot</th>
                          <th style={{ padding: '12px 16px' }}>Tiffin Items</th>
                          <th style={{ padding: '12px 16px', textAlign: 'right' }}>Total Price</th>
                          <th style={{ padding: '12px 16px', textAlign: 'center' }}>Order Status</th>
                          <th style={{ padding: '12px 16px', textAlign: 'center' }}>Payment Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {modalCustomerOrders.map((ord, i) => {
                          const isMorning = ord.meal_type === 'MORNING'
                          const slotIcon = isMorning ? 'light_mode' : 'dark_mode'
                          const slotLabel = isMorning ? 'Morning Tiffin' : 'Evening Tiffin'
                          const orderTimeStr = ord.created_at
                            ? new Date(ord.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
                            : ''

                          let paymentLabel = 'UNPAID'
                          let paymentClass = 'status-unpaid'
                          if (ord.status === 'REACHED' && ord.debit_paid) {
                            paymentLabel = 'PAID'
                            paymentClass = 'status-paid'
                          } else if (ord.status === 'PENDING' || ord.status === 'DISPATCHED') {
                            paymentLabel = 'PENDING'
                            paymentClass = 'status-pending'
                          }

                          return (
                            <tr key={ord.id || i} style={{ borderBottom: i === modalCustomerOrders.length - 1 ? 'none' : '1px solid #f1f5f9' }}>
                              <td style={{ padding: '14px 16px', fontWeight: 600, color: '#1e293b' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  <span className="msym" style={{ fontSize: 18, color: isMorning ? '#d97706' : '#6366f1' }}>{slotIcon}</span>
                                  <div>
                                    <div>{ord.date} {orderTimeStr ? `at ${orderTimeStr}` : ''}</div>
                                    <div style={{ fontSize: 12, color: '#64748b', fontWeight: 500 }}>{slotLabel}</div>
                                  </div>
                                </div>
                              </td>

                              <td style={{ padding: '14px 16px', color: '#475569' }}>
                                <div style={{ fontWeight: 600, color: '#1e293b' }}>{ord.quantity} x Tiffin</div>
                                {ord.extra_roti_qty > 0 && (
                                  <div style={{ fontSize: 12, color: '#e67e22', fontWeight: 600 }}>+{ord.extra_roti_qty} Extra Roti</div>
                                )}
                              </td>

                              <td style={{ padding: '14px 16px', textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>
                                ₹{parseFloat(ord.total_price || 0).toFixed(2)}
                              </td>

                              <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                                <span className={`status-badge status-${(ord.status || 'pending').toLowerCase()}`}>
                                  {ord.status}
                                </span>
                              </td>

                              <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                                <span className={`status-badge ${paymentClass}`}>
                                  {paymentLabel}
                                </span>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div style={{ padding: '16px 32px', background: '#f8fafc', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                className="sub-btn-dark"
                onClick={() => setSelectedSubscriber(null)}
              >
                Close Details
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Customer Profile Edit Modal for Admin */}
      {showEditProfileModal && selectedSubscriber?.profile && (
        <CustomerProfileModal
          show={showEditProfileModal}
          onClose={() => setShowEditProfileModal(false)}
          profile={selectedSubscriber.profile}
          user={selectedSubscriber.profile?.user_detail}
          isAdminEdit={true}
          onProfileUpdated={(updatedProfile) => {
            setSelectedSubscriber(prev => prev ? {
              ...prev,
              profile: { ...prev.profile, ...updatedProfile }
            } : null)
            fetchData()
          }}
        />
      )}
    </div>
  )
}
