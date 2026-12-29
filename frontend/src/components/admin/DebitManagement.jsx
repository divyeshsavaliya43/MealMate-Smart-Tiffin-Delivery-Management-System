// src/components/admin/DebitManagement.jsx
// MealMate themed Debit Management Panel
// Features Admin Security Password Protection ('admin123') for sensitive actions

import { useCallback, useEffect, useState } from 'react'
import { api, paymentsApi } from '../../api/client'
import CustomerProfileModal from '../customer/CustomerProfileModal'

export default function DebitManagement({ searchTerm = '' }) {
  const [profiles, setProfiles]                   = useState([])
  const [customerFilter, setCustomerFilter]       = useState('all') // 'all' | 'unpaid' | 'settled'
  const [loadingList, setLoadingList]             = useState(true)
  const [sendingBulkReminders, setSendingBulkReminders] = useState(false)
  const [reminderPopup, setReminderPopup]               = useState({ show: false, loading: false, count: 0, message: '' })

  const handleSendBulkReminders = async () => {
    setSendingBulkReminders(true)
    setReminderPopup({
      show: true,
      loading: true,
      count: 0,
      message: 'Sending payment reminders to all debit customers...'
    })
    setTimeout(async () => {
      try {
        const res = await paymentsApi.sendBulkReminders()
        setReminderPopup({
          show: true,
          loading: false,
          count: res.sent_count || 0,
          message: res.detail || `Payment reminders sent to ${res.sent_count} debit customers.`
        })
      } catch (err) {
        setReminderPopup({
          show: true,
          loading: false,
          count: -1,
          message: err?.message || 'Failed to send bulk payment reminders. Please try again.'
        })
      } finally {
        setSendingBulkReminders(false)
      }
    }, 10)
  }
  const [selectedProfileId, setSelectedProfileId] = useState(null)
  
  // Details view state
  const [detailsData, setDetailsData]             = useState(null)
  const [loadingDetails, setLoadingDetails]       = useState(false)
  const [filterType, setFilterType]               = useState('all')
  const [creditAmount, setCreditAmount]           = useState('')
  const [submittingPayment, setSubmittingPayment] = useState(false)
  const [submittingReminder, setSubmittingReminder] = useState(false)
  const [actionError, setActionError]             = useState('')
  const [actionSuccess, setActionSuccess]         = useState('')
  const [showEditProfileModal, setShowEditProfileModal] = useState(false)
  
  // Revert payment state
  const [revertingPaymentId, setRevertingPaymentId]   = useState(null)
  const [revertConfirmTarget, setRevertConfirmTarget] = useState(null)

  // Security Password Modal State
  // pendingAction: { type: 'PARTIAL_PAYMENT', amount: number } | { type: 'COMPLETE_PAYMENT' } | { type: 'REVERT_PAYMENT', payment: object }
  const [pendingAction, setPendingAction]         = useState(null)
  const [adminPasswordInput, setAdminPasswordInput] = useState('')
  const [passwordError, setPasswordError]         = useState('')

  // ── Fetch all customer profiles ─────────────────────────────────────
  const fetchProfiles = useCallback(async () => {
    setLoadingList(true)
    try {
      const data = await api.get('/profiles/')
      setProfiles(Array.isArray(data) ? data : (data.results ?? []))
    } catch (err) {
      console.error('Failed to fetch customer profiles:', err)
    } finally {
      setLoadingList(false)
    }
  }, [])

  useEffect(() => {
    fetchProfiles()
  }, [fetchProfiles])

  // ── Fetch specific debit details ───────────────────────────────────
  const fetchDebitDetails = useCallback(async (id, fType) => {
    setLoadingDetails(true)
    setActionError('')
    setActionSuccess('')
    try {
      const data = await api.get(`/profiles/${id}/debit-details/?filter_type=${fType}`)
      setDetailsData(data)
    } catch (err) {
      setActionError(err.message || 'Failed to load customer details.')
      console.error(err)
    } finally {
      setLoadingDetails(false)
    }
  }, [])

  // Re-fetch details when filter changes
  useEffect(() => {
    if (selectedProfileId) {
      fetchDebitDetails(selectedProfileId, filterType)
    }
  }, [selectedProfileId, filterType, fetchDebitDetails])

  // ── Handle View Details click ──────────────────────────────────────
  const handleViewDetails = (profileId) => {
    setSelectedProfileId(profileId)
    setFilterType('all')
    setCreditAmount('')
  }

  // ── Handle Back to list ───────────────────────────────────────────
  const handleBackToList = () => {
    setSelectedProfileId(null)
    setDetailsData(null)
    fetchProfiles()
  }

  // ── Trigger Partial Payment (Opens Security Password Modal) ────────
  const handleInitiateCreditPayment = (e) => {
    e.preventDefault()
    if (!creditAmount || submittingPayment || !detailsData) return
    setActionError('')
    setActionSuccess('')

    const val = parseFloat(creditAmount)
    if (isNaN(val) || val <= 0) {
      setActionError('Please enter a valid credit amount greater than zero.')
      return
    }

    const currentDebit = parseFloat(detailsData.total_debit || 0)
    if (val > currentDebit) {
      setActionError('Credit amount cannot exceed total debit.')
      return
    }

    // Open security password verification modal
    setAdminPasswordInput('')
    setPasswordError('')
    setPendingAction({ type: 'PARTIAL_PAYMENT', amount: val })
  }

  // ── Trigger Complete Settlement (Opens Security Password Modal) ────
  const handleInitiateCompletePayment = () => {
    if (!detailsData || submittingPayment) return
    const currentDebit = parseFloat(detailsData.total_debit || 0)
    if (currentDebit <= 0) {
      setActionError('Customer has no outstanding debit to pay.')
      return
    }

    setAdminPasswordInput('')
    setPasswordError('')
    setPendingAction({ type: 'COMPLETE_PAYMENT', amount: currentDebit })
  }

  // ── Trigger Undo Revert Payment (Opens Security Password Modal) ───
  const handleInitiateRevertPayment = (payment) => {
    if (!detailsData || revertingPaymentId !== null) return
    setAdminPasswordInput('')
    setPasswordError('')
    setPendingAction({ type: 'REVERT_PAYMENT', payment })
  }

  // ── Execute Sensitive Action After Password Verification ──────────
  const handleVerifyAndExecuteAction = async () => {
    if (!adminPasswordInput) {
      setPasswordError('Please enter the admin password.')
      return
    }

    try {
      await api.post('/auth/verify-admin-password/', { password: adminPasswordInput })
    } catch (err) {
      console.error('Admin password verification failed:', err)
      setPasswordError('Incorrect admin password. Action unauthorized.')
      return
    }

    // Password correct — close modal and execute target action
    const action = pendingAction
    setPendingAction(null)
    setAdminPasswordInput('')
    setPasswordError('')

    if (action.type === 'PARTIAL_PAYMENT') {
      setSubmittingPayment(true)
      try {
        const res = await api.post(`/profiles/${selectedProfileId}/partial-payment/`, { amount: action.amount })
        setActionSuccess(res.detail || 'Partial payment recorded successfully.')
        setCreditAmount('')
        await fetchDebitDetails(selectedProfileId, filterType)
      } catch (err) {
        setActionError(err.message || 'Failed to submit partial payment.')
      } finally {
        setSubmittingPayment(false)
      }
    } else if (action.type === 'COMPLETE_PAYMENT') {
      setSubmittingPayment(true)
      try {
        const res = await api.post(`/profiles/${selectedProfileId}/complete-payment/`, {})
        setActionSuccess(res.detail || 'Complete payment recorded and all debit cleared.')
        setCreditAmount('')
        await fetchDebitDetails(selectedProfileId, filterType)
      } catch (err) {
        setActionError(err.message || 'Failed to process complete payment.')
      } finally {
        setSubmittingPayment(false)
      }
    } else if (action.type === 'REVERT_PAYMENT') {
      const paymentId = action.payment.id
      setRevertingPaymentId(paymentId)
      try {
        const res = await api.post(`/profiles/${selectedProfileId}/revert-payment/`, { payment_id: paymentId })
        setActionSuccess(res.detail || 'Payment record successfully reverted.')
        await fetchDebitDetails(selectedProfileId, filterType)
      } catch (err) {
        setActionError(err.message || 'Failed to revert payment.')
      } finally {
        setRevertingPaymentId(null)
      }
    }
  }

  // ── Handle Send Payment Reminder submission ───────────────────────
  const handleSendReminder = async () => {
    if (!detailsData || submittingReminder) return
    const currentDebit = parseFloat(detailsData.total_debit || 0)
    if (currentDebit <= 0) {
      setActionError('Reminder only for customers with debit > ₹0.')
      return
    }

    setActionError('')
    setActionSuccess('')
    setSubmittingReminder(true)
    try {
      const res = await api.post(`/profiles/${selectedProfileId}/send-reminder/`, {})
      setActionSuccess(res.detail || 'Payment reminder sent successfully.')
    } catch (err) {
      setActionError(err.message || 'Failed to send payment reminder.')
    } finally {
      setSubmittingReminder(false)
    }
  }

  // Filter local customer profiles list by search term (from prop) and status filter (sorted by last updated/settled first)
  const filteredProfiles = profiles
    .filter(p => {
      const name = `${p.user_detail?.first_name || ''} ${p.user_detail?.last_name || ''} ${p.user_detail?.username || ''}`.toLowerCase()
      const phone = (p.phone || '').toLowerCase()
      const q = (searchTerm || '').trim().toLowerCase()
      const matchesSearch = !q || name.includes(q) || phone.includes(q)
      
      if (!matchesSearch) return false
      
      const debitAmt = parseFloat(p.total_debit || 0)
      if (customerFilter === 'unpaid')  return debitAmt > 0
      if (customerFilter === 'settled') return debitAmt === 0
      return true
    })
    .sort((a, b) => new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0))

  // Format date helper
  const formatDate = (dateStr) => {
    if (!dateStr) return '-'
    const d = new Date(dateStr)
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  }

  // Format timestamp helper
  const formatTime = (timeStr) => {
    if (!timeStr) return '-'
    const d = new Date(timeStr)
    return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  }

  // ── Render Bulk Reminder Popup Modal ───
  const renderReminderPopupModal = () => (
    reminderPopup.show && (
      <div style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 9999, padding: '1rem',
      }} onClick={() => !reminderPopup.loading && setReminderPopup(p => ({ ...p, show: false }))}>
        <div style={{
          width: '100%', maxWidth: '420px', padding: '1.75rem',
          background: '#ffffff', borderRadius: '24px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          textAlign: 'center', color: '#1e293b',
          animation: 'popupScaleIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
        }} onClick={e => e.stopPropagation()}>
          <div style={{
            width: 60, height: 60, borderRadius: '50%',
            background: reminderPopup.loading
              ? '#eff6ff'
              : reminderPopup.count >= 0 ? '#fef3c7' : '#fef2f2',
            color: reminderPopup.loading
              ? '#2563eb'
              : reminderPopup.count >= 0 ? '#d97706' : '#dc2626',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 1rem auto',
          }}>
            {reminderPopup.loading ? (
              <span className="spinner" style={{ width: 28, height: 28, borderWidth: 3 }} />
            ) : (
              <span className="msym filled" style={{ fontSize: 32 }}>
                {reminderPopup.count >= 0 ? 'notifications_active' : 'error'}
              </span>
            )}
          </div>

          <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1.3rem', fontWeight: 800, color: '#1e293b' }}>
            {reminderPopup.loading
              ? 'Sending Reminders...'
              : reminderPopup.count >= 0 ? 'Reminders Sent!' : 'Action Failed'}
          </h3>

          <p style={{ margin: '0 0 1.5rem 0', fontSize: '0.9rem', color: '#64748b', lineHeight: 1.5 }}>
            {reminderPopup.message}
          </p>

          {!reminderPopup.loading && (
            <button
              onClick={() => setReminderPopup(p => ({ ...p, show: false }))}
              style={{
                width: '100%',
                padding: '12px 20px',
                borderRadius: 12,
                border: 'none',
                background: reminderPopup.count >= 0 ? 'linear-gradient(135deg, #d97706, #b45309)' : '#ef4444',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: 14,
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(217, 119, 6, 0.25)',
              }}
            >
              OK, Got It
            </button>
          )}
        </div>
      </div>
    )
  )

  // ═════════════════════════════════════════════════════════════════════
  // RENDER: Customer List View
  // ═════════════════════════════════════════════════════════════════════
  if (!selectedProfileId) {
    return (
      <div className="debit-tab-container">
        {/* Header */}
        <div className="admin-page-header">
          <h2 className="admin-page-title">Debit Management</h2>
          <p className="admin-page-subtitle">Track customer unpaid balances, payment history, and send payment reminders.</p>
        </div>

        {/* Control Bar: Filter Pills + Send Reminders Button + Refresh Button */}
        <div className="debit-control-bar">
          <div className="debit-filter-pills">
            {[
              { key: 'all',     label: 'All Customers', count: profiles.length },
              { key: 'unpaid',  label: 'Unpaid Debits', count: profiles.filter(p => parseFloat(p.total_debit || 0) > 0).length },
              { key: 'settled', label: 'Payment Done',  count: profiles.filter(p => parseFloat(p.total_debit || 0) === 0).length }
            ].map(f => (
              <button
                key={f.key}
                type="button"
                className={`debit-filter-pill ${customerFilter === f.key ? 'active' : ''}`}
                onClick={() => setCustomerFilter(f.key)}
              >
                <span>{f.label}</span>
                <span className="pill-badge">{f.count}</span>
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              className="debit-send-reminders-btn"
              onClick={handleSendBulkReminders}
              disabled={sendingBulkReminders}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '8px 16px',
                borderRadius: 12,
                background: 'linear-gradient(135deg, #d97706, #b45309)',
                color: '#ffffff',
                border: 'none',
                fontWeight: 700,
                fontSize: 13,
                cursor: 'pointer',
                boxShadow: '0 2px 8px rgba(217, 119, 6, 0.25)',
              }}
            >
              {sendingBulkReminders ? (
                <span className="spinner" style={{ width: 14, height: 14 }} />
              ) : (
                <>
                  <span className="msym">notifications_active</span>
                  Send Reminders to All
                </>
              )}
            </button>

            <button
              type="button"
              className={`debit-refresh-btn ${loadingList ? 'is-refreshing' : ''}`}
              onClick={fetchProfiles}
              disabled={loadingList}
              title="Refresh customer debits data"
            >
              <span className={`msym ${loadingList ? 'spin-icon' : ''}`}>
                {loadingList ? 'sync' : 'refresh'}
              </span>
              <span>{loadingList ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Customer Cards Grid */}
        {loadingList ? (
          <div className="debit-loading-state">
            <span className="spinner" style={{ width: 40, height: 40 }} />
            <p>Loading customer accounts & debits…</p>
          </div>
        ) : filteredProfiles.length === 0 ? (
          <div className="debit-empty-state">
            <span className="msym filled" style={{ fontSize: 44, color: 'var(--on-surface-variant)', opacity: 0.5 }}>person_search</span>
            <p className="debit-empty-title">
              {searchTerm ? `No customer matching "${searchTerm}"` : 'No customers in this filter.'}
            </p>
            <p className="debit-empty-sub">Try searching with a different name, phone number, or change the filter tab.</p>
          </div>
        ) : (
          <div className="debit-cards-grid">
            {filteredProfiles.map((p) => {
              const customerName = `${p.user_detail?.first_name || ''} ${p.user_detail?.last_name || ''}`.trim() || p.user_detail?.username || 'Customer'
              const phoneStr     = p.phone || 'No phone'
              const debitAmt     = parseFloat(p.total_debit || 0)
              const hasDebit     = debitAmt > 0
              const initial      = customerName[0].toUpperCase()

              return (
                <div key={p.id} className={`debit-card ${hasDebit ? 'has-debit' : 'is-clear'}`}>
                  {/* Top section: Avatar & Info */}
                  <div className="debit-card-top">
                    <div className={`debit-avatar ${hasDebit ? 'avatar-danger' : 'avatar-success'}`}>
                      {initial}
                    </div>
                    <div className="debit-card-user-info">
                      <h3 className="debit-customer-name">{customerName}</h3>
                      <div className="debit-customer-sub font-phone">
                        <span className="msym">call</span>
                        <span>{phoneStr}</span>
                      </div>
                    </div>
                  </div>

                  {/* Room badge — rendered ONLY if room_detail exists */}
                  {p.room_detail && (
                    <div className="debit-room-badge">
                      <span className="msym">location_on</span>
                      <span>{p.room_detail.name} ({p.room_detail.group_name})</span>
                    </div>
                  )}

                  {/* Footer section: Financial stats + Details button */}
                  <div className="debit-card-footer">
                    <div className="debit-card-stats">
                      <div>
                        <span className="stat-lbl">Total Debit</span>
                        <span className={`stat-val ${hasDebit ? 'text-danger' : 'text-success'}`}>
                          ₹{debitAmt.toFixed(2)}
                        </span>
                      </div>
                      <div className="stat-divider" />
                      <div>
                        <span className="stat-lbl">Total Paid</span>
                        <span className="stat-val text-income">
                          ₹{parseFloat(p.total_income_generated || 0).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="debit-details-btn"
                      onClick={() => handleViewDetails(p.id)}
                    >
                      <span className="msym">visibility</span>
                      <span>Details</span>
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
        {renderReminderPopupModal()}
      </div>
    )
  }

  // ═════════════════════════════════════════════════════════════════════
  // RENDER: Customer Details View
  // ═════════════════════════════════════════════════════════════════════
  const customerName = detailsData 
    ? `${detailsData.profile?.user_detail?.first_name || ''} ${detailsData.profile?.user_detail?.last_name || ''}`.trim() || detailsData.profile?.user_detail?.username || 'Customer'
    : 'Customer'

  const currentDebit = detailsData ? parseFloat(detailsData.total_debit || 0) : 0
  const hasDebit     = currentDebit > 0

  const ordersList   = detailsData?.orders   || []
  const paymentsList = detailsData?.payments || []

  return (
    <div className="debit-details-container">

      {/* ── Top Bar Action Header ─────────────────────────────────────── */}
      <div className="debit-details-topbar">
        <button
          type="button"
          className="debit-back-btn"
          onClick={handleBackToList}
        >
          <span className="msym">arrow_back</span>
          <span>Back to Customers</span>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            className="debit-reminder-btn"
            onClick={handleSendReminder}
            disabled={submittingReminder || loadingDetails || currentDebit <= 0}
          >
            {submittingReminder ? (
              <><span className="spinner" style={{ width: 14, height: 14 }} /> Sending…</>
            ) : (
              <>
                <span className="msym">notifications_active</span>
                <span>Send Reminder</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Alerts */}
      {actionError && (
        <div className="debit-alert alert-error">
          <span className="msym">error</span>
          <span>{actionError}</span>
        </div>
      )}
      {actionSuccess && (
        <div className="debit-alert alert-success">
          <span className="msym">check_circle</span>
          <span>{actionSuccess}</span>
        </div>
      )}

      {loadingDetails && !detailsData ? (
        <div className="debit-loading-state">
          <span className="spinner" style={{ width: 40, height: 40 }} />
          <p>Loading customer breakdown…</p>
        </div>
      ) : detailsData ? (
        <div className="debit-details-grid">

          {/* ════ LEFT COLUMN — Orders & Payment History ═════════════════ */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

            {/* Unpaid Orders Card */}
            <div className="debit-section-card">
              <div className="debit-section-header">
                <div className="debit-section-title">
                  <span className="msym">shopping_bag</span>
                  <span>Unpaid Order History</span>
                </div>

                {/* Period filter pills */}
                <div className="debit-period-pills">
                  {['all', 'weekly', 'monthly'].map(f => (
                    <button
                      key={f}
                      type="button"
                      className={`period-pill ${filterType === f ? 'active' : ''}`}
                      onClick={() => setFilterType(f)}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {loadingDetails ? (
                <div className="debit-loading-state" style={{ padding: '32px 0' }}>
                  <span className="spinner" style={{ width: 24, height: 24 }} />
                  <p style={{ fontSize: 13 }}>Updating order list…</p>
                </div>
              ) : ordersList.length === 0 ? (
                <div className="debit-empty-box">
                  <span className="msym" style={{ fontSize: 32, opacity: 0.4 }}>task_alt</span>
                  <p>No unpaid orders found in this period.</p>
                </div>
              ) : (
                <div className="debit-orders-list">
                  {ordersList.map((ord, idx) => (
                    <div key={ord.id} className="debit-order-item">
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6, flexWrap: 'wrap' }}>
                          <span className="order-idx-badge">{idx + 1}</span>
                          <span className="order-date-str">{formatDate(ord.date)}</span>
                          <span className="order-slot-badge">{ord.meal_type}</span>
                        </div>

                        <div className="order-qty-row">
                          <span>Meals: <strong>{ord.quantity}</strong></span>
                          <span>Extra Rotis: <strong>{ord.extra_roti_qty || 0}</strong></span>
                        </div>

                        {ord.menu_details && (
                          <div className="order-menu-preview font-menu-items">
                            <span className="msym">restaurant</span>
                            <span>{ord.menu_details}</span>
                          </div>
                        )}
                      </div>

                      <div className="order-amount-wrap">
                        <span className="amount-lbl">Amount</span>
                        <span className="amount-val">₹{ord.amount.toFixed(2)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Payment History Log Card */}
            <div className="debit-section-card">
              <div className="debit-section-header">
                <div className="debit-section-title">
                  <span className="msym">history</span>
                  <span>Payment Logs</span>
                </div>
              </div>

              {paymentsList.length === 0 ? (
                <div className="debit-empty-box">
                  <span className="msym" style={{ fontSize: 32, opacity: 0.4 }}>receipt_long</span>
                  <p>No payment logs recorded yet for this customer.</p>
                </div>
              ) : (
                <div className="debit-payments-list">
                  {paymentsList.map((p) => (
                    <div key={p.id} className="debit-payment-item">
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <span className={`pay-type-dot ${p.payment_type === 'COMPLETE' ? 'dot-complete' : 'dot-partial'}`} />
                          <strong className="pay-type-title">
                            {p.payment_type === 'COMPLETE' ? 'Complete Settlement' : 'Partial Credit'}
                          </strong>
                          <span className="pay-admin-by">({p.recorded_by_username || 'Admin'})</span>
                        </div>
                        <div className="pay-timestamp">
                          <span className="msym">schedule</span>
                          <span>{formatTime(p.date)}</span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                        <div style={{ textAlign: 'right' }}>
                          <span className="pay-amount-green">-₹{parseFloat(p.amount).toFixed(2)}</span>
                          <span className="pay-remaining">Bal: ₹{parseFloat(p.remaining_debit).toFixed(2)}</span>
                        </div>

                        <button
                          type="button"
                          className="debit-undo-btn"
                          disabled={revertingPaymentId !== null || (p.payment_type === 'PARTIAL' && p.is_settled)}
                          onClick={() => handleInitiateRevertPayment(p)}
                          title={(p.payment_type === 'PARTIAL' && p.is_settled) ? "Part of complete payment, revert complete payment instead" : "Revert payment"}
                        >
                          {revertingPaymentId === p.id ? (
                            <span className="spinner" style={{ width: 12, height: 12 }} />
                          ) : (
                            <span className="msym">undo</span>
                          )}
                          <span>Undo</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

          {/* ════ RIGHT COLUMN — Customer Overview & Payment Controls ══════ */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24, position: 'sticky', top: 'calc(var(--topbar-height) + 24px)', alignSelf: 'start' }}>

            {/* Total Balance Card */}
            <div className={`debit-balance-card ${hasDebit ? 'balance-unpaid' : 'balance-cleared'}`}>
              <div className="balance-status-icon">
                <span className="msym">{hasDebit ? 'error_outline' : 'verified'}</span>
              </div>
              <p className="balance-lbl">Total Outstanding Balance</p>
              <p className="balance-val">₹{currentDebit.toFixed(2)}</p>
              <span className="balance-tag">{hasDebit ? 'Unpaid Balance Pending' : 'All Payments Cleared'}</span>
            </div>

            {/* Customer Details Summary Card */}
            <div className="debit-section-card">
              <div className="debit-section-header" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div className="debit-section-title" style={{ fontSize: 16 }}>
                  <span className="msym">person</span>
                  <span>Customer Details</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowEditProfileModal(true)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    padding: '4px 10px', borderRadius: 8,
                    background: '#fff7ed', border: '1px solid #fed7aa',
                    color: '#ea580c', fontWeight: 700, fontSize: 12, cursor: 'pointer'
                  }}
                >
                  <span className="msym" style={{ fontSize: 16 }}>edit</span> Edit
                </button>
              </div>

              <div className="debit-user-details-list">
                <div className="detail-item">
                  <span className="detail-lbl">Customer Name</span>
                  <span className="detail-val">{customerName}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-lbl">Phone Number</span>
                  <span className="detail-val">{detailsData.profile?.phone || 'No phone number'}</span>
                </div>

                {/* Rendered ONLY if room_detail exists */}
                {detailsData.profile?.room_detail && (
                  <div className="detail-item">
                    <span className="detail-lbl">Delivery Room / Group</span>
                    <span className="detail-val">
                      {detailsData.profile.room_detail.name}, {detailsData.profile.room_detail.group_name}
                    </span>
                  </div>
                )}

                <div className="detail-item">
                  <span className="detail-lbl">Delivery Address</span>
                  <span className="detail-val" style={{ whiteSpace: 'pre-wrap' }}>
                    {detailsData.profile?.address || 'No address provided'}
                  </span>
                </div>
              </div>
            </div>

            {/* Record Payment Card */}
            <div className="debit-section-card">
              <div className="debit-section-header" style={{ marginBottom: 16 }}>
                <div className="debit-section-title" style={{ fontSize: 16 }}>
                  <span className="msym">payments</span>
                  <span>Record Payment</span>
                </div>
              </div>

              {/* Partial Payment Form */}
              <form onSubmit={handleInitiateCreditPayment} style={{ marginBottom: 16, paddingBottom: 16, borderBottom: '1px dashed var(--surface-container-highest)' }}>
                <label className="credit-input-label">Credit Partial Amount</label>
                <div className="debit-price-input-wrapper" style={{ marginBottom: 12, width: '100%' }}>
                  <span className="currency-symbol">₹</span>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={creditAmount}
                    onChange={(e) => setCreditAmount(e.target.value)}
                    required
                    className="debit-price-field"
                    disabled={submittingPayment || currentDebit <= 0}
                  />
                </div>

                <button
                  type="submit"
                  className="debit-credit-pay-btn"
                  disabled={submittingPayment || !creditAmount || currentDebit <= 0}
                >
                  {submittingPayment ? (
                    <><span className="spinner" style={{ width: 14, height: 14 }} /> Processing…</>
                  ) : (
                    <>
                      <span className="msym">add_card</span>
                      <span>Credit Partial Payment</span>
                    </>
                  )}
                </button>
              </form>

              {/* Full Settlement Button */}
              <button
                type="button"
                className="debit-complete-pay-btn"
                onClick={handleInitiateCompletePayment}
                disabled={submittingPayment || currentDebit <= 0}
              >
                <span className="msym">check_circle</span>
                <span>Complete Full Settlement</span>
              </button>
            </div>

          </div>

        </div>
      ) : null}

      {/* ── Admin Security Password Verification Modal ────────────────────── */}
      {pendingAction && (
        <div className="debit-modal-overlay">
          <div className="debit-modal-box">
            <div className="modal-icon-wrap ic-danger">
              <span className="msym">lock</span>
            </div>
            <h3 className="modal-title">Admin Password Required</h3>
            <p className="modal-text">
              {pendingAction.type === 'PARTIAL_PAYMENT' && (
                <>Record partial credit payment of <strong className="modal-amount-highlight">₹{pendingAction.amount.toFixed(2)}</strong> for <strong>{customerName}</strong>?</>
              )}
              {pendingAction.type === 'COMPLETE_PAYMENT' && (
                <>Mark full settlement of <strong className="modal-amount-highlight">₹{pendingAction.amount.toFixed(2)}</strong> for <strong>{customerName}</strong> as completely paid?</>
              )}
              {pendingAction.type === 'REVERT_PAYMENT' && (
                <>Revert payment log of <strong className="modal-amount-highlight">₹{parseFloat(pendingAction.payment.amount).toFixed(2)}</strong> for <strong>{customerName}</strong>?</>
              )}
            </p>

            <div style={{ marginBottom: 20, textAlign: 'left' }}>
              <label style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--on-surface-variant)', display: 'block', marginBottom: 6 }}>
                Admin Password
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  type="password"
                  placeholder="Enter admin password"
                  value={adminPasswordInput}
                  onChange={(e) => {
                    setAdminPasswordInput(e.target.value)
                    setPasswordError('')
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleVerifyAndExecuteAction()
                    }
                  }}
                  className="debit-password-input"
                  autoFocus
                />
              </div>
              {passwordError && (
                <div style={{ color: '#dc2626', fontSize: 13, fontWeight: 600, marginTop: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span className="msym" style={{ fontSize: 16 }}>warning</span>
                  <span>{passwordError}</span>
                </div>
              )}
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="modal-cancel-btn"
                onClick={() => {
                  setPendingAction(null)
                  setAdminPasswordInput('')
                  setPasswordError('')
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="modal-confirm-danger-btn"
                onClick={handleVerifyAndExecuteAction}
              >
                Verify & Authorize
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Bulk Reminder Confirmation Popup Box ────────────────────────────── */}
      {renderReminderPopupModal()}

      {/* Customer Profile Edit Modal for Admin */}
      {showEditProfileModal && detailsData?.profile && (
        <CustomerProfileModal
          show={showEditProfileModal}
          onClose={() => setShowEditProfileModal(false)}
          profile={detailsData.profile}
          user={detailsData.profile?.user_detail}
          isAdminEdit={true}
          onProfileUpdated={(updatedProfile) => {
            setDetailsData(prev => prev ? {
              ...prev,
              profile: { ...prev.profile, ...updatedProfile }
            } : null)
            fetchDebitDetails(selectedProfileId, filterType)
            fetchProfiles()
          }}
        />
      )}

    </div>
  )
}
