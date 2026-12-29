// src/components/customer/CustomerLedgerTab.jsx
import { useMemo, useState } from 'react'
import CalendarPickerModal from '../CalendarPickerModal'

export default function CustomerLedgerTab({ orders, payments, currentDebit, onShowReminder }) {
  const [period, setPeriod]               = useState('total') // 'today' | 'month' | 'total' | 'custom'
  const [calendarRange, setCalendarRange] = useState(null)    // { startDate, endDate, label }
  const [showCalendar, setShowCalendar]   = useState(false)

  // Combine orders (REACHED) and payments into a unified ledger list
  const ledgerEntries = useMemo(() => {
    const entries = []

    // 1. Add REACHED orders as DEBITS
    if (Array.isArray(orders)) {
      orders.forEach(o => {
        if (o.status === 'REACHED') {
          entries.push({
            id: `order_${o.id}`,
            rawDate: o.date,
            date: new Date(o.date),
            type: 'DEBIT',
            title: o.meal_type === 'MORNING' ? 'Morning Meal Delivered' : 'Evening Meal Delivered',
            icon: o.meal_type === 'MORNING' ? 'wb_twilight' : 'nights_stay',
            description: `Qty: ${o.quantity || 1} ${o.extra_roti_qty > 0 ? `(+${o.extra_roti_qty} extra rotis)` : ''} ${o.menu_details ? `| ${o.menu_details}` : ''}`,
            amount: parseFloat(o.total_price || o.price_charged || 0),
            status: o.debit_paid ? 'Settled' : 'Unpaid'
          })
        }
      })
    }

    // 2. Add payments as CREDITS
    if (Array.isArray(payments)) {
      payments.forEach(p => {
        entries.push({
          id: `payment_${p.id}`,
          rawDate: p.date,
          date: new Date(p.date),
          type: 'CREDIT',
          title: p.payment_type === 'COMPLETE' ? 'Full Settlement Payment' : 'Partial Payment Credit',
          icon: 'payments',
          description: `Recorded by: ${p.recorded_by_username || 'Admin'}`,
          amount: parseFloat(p.amount || 0),
          status: 'Cleared'
        })
      })
    }

    // Sort descending chronologically
    return entries.sort((a, b) => b.date - a.date)
  }, [orders, payments])

  // Filter entries based on period / calendarRange
  const filteredEntries = useMemo(() => {
    const todayStr = new Date().toLocaleDateString('en-CA')
    const currentMonthStr = todayStr.slice(0, 7)

    return ledgerEntries.filter(e => {
      if (period === 'today') {
        return e.rawDate === todayStr
      }
      if (period === 'month') {
        return e.rawDate && e.rawDate.startsWith(currentMonthStr)
      }
      if (period === 'custom' && calendarRange?.startDate) {
        const start = calendarRange.startDate
        const end = calendarRange.endDate || calendarRange.startDate
        return e.rawDate >= start && e.rawDate <= end
      }
      return true
    })
  }, [ledgerEntries, period, calendarRange])

  // Summaries based on filtered entries
  const totalCharged = useMemo(() => {
    return filteredEntries
      .filter(e => e.type === 'DEBIT')
      .reduce((sum, e) => sum + e.amount, 0)
  }, [filteredEntries])

  const totalPaid = useMemo(() => {
    return filteredEntries
      .filter(e => e.type === 'CREDIT')
      .reduce((sum, e) => sum + e.amount, 0)
  }, [filteredEntries])

  // CSV Downloader
  const downloadCSV = () => {
    const csvRows = []
    
    // Headers
    csvRows.push(['Date', 'Transaction Type', 'Description', 'Amount (INR)', 'Status'])
    
    // Data rows
    filteredEntries.forEach(entry => {
      const dateStr = entry.date.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' })
      const typeStr = entry.type === 'DEBIT' ? 'Meal Delivered (Charge)' : 'Payment Received (Credit)'
      const amountStr = `${entry.type === 'DEBIT' ? '+' : '-'}₹${entry.amount.toFixed(2)}`
      const descCleaned = entry.description.replace(/"/g, '""')
      
      csvRows.push([
        dateStr,
        typeStr,
        `"${descCleaned}"`,
        amountStr,
        entry.status
      ])
    })

    // Create CSV content
    const csvContent = "\uFEFF" + csvRows.map(e => e.join(',')).join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    
    const link = document.createElement("a")
    link.setAttribute("href", url)
    link.setAttribute("download", `mealmate_billing_statement_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const handleSelectCalendarRange = (range) => {
    if (range) {
      setCalendarRange(range)
      setPeriod('custom')
    } else {
      setCalendarRange(null)
      setPeriod('total')
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      {/* ── Summary Cards Grid with Hover Animations ── */}
      <div className="sub-stats-grid">
        {/* Total Cost Card */}
        <div className="sub-stat-card animated-card">
          <div className="sub-stat-top">
            <span className="sub-stat-icon icon-meals">
              <span className="msym filled">restaurant</span>
            </span>
            <span className="sub-stat-trend">Total Billed</span>
          </div>
          <p className="sub-stat-label">Total Meal Charges</p>
          <p className="sub-stat-value">₹{totalCharged.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p>
        </div>

        {/* Total Paid Card */}
        <div className="sub-stat-card animated-card">
          <div className="sub-stat-top">
            <span className="sub-stat-icon icon-revenue">
              <span className="msym filled">verified</span>
            </span>
            <span className="sub-stat-trend">Total Settled</span>
          </div>
          <p className="sub-stat-label">Total Payments Made</p>
          <p className="sub-stat-value" style={{ color: '#16a34a' }}>₹{totalPaid.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p>
        </div>

        {/* Outstanding Debit Card */}
        <div className="sub-stat-card animated-card">
          <div className="sub-stat-top">
            <span className="sub-stat-icon icon-completion" style={{ background: '#fef2f2', color: '#dc2626' }}>
              <span className="msym filled">account_balance_wallet</span>
            </span>
            <span className="sub-stat-trend" style={{ color: '#dc2626' }}>Current Balance</span>
          </div>
          <p className="sub-stat-label">Outstanding Debit</p>
          <div style={{ marginTop: 4 }}>
            <p className="sub-stat-value" style={{ color: '#dc2626', margin: 0 }}>
              ₹{parseFloat(currentDebit || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </p>
          </div>
        </div>
      </div>

      {/* ── Ledger Details Card ── */}
      <div className="orders-panel-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--on-surface)' }}>Account Statement & Ledger</h3>
            <p style={{ margin: '4px 0 0 0', fontSize: 13, color: 'var(--on-surface-variant)' }}>
              Complete chronological breakdown of charges and credits.
            </p>
          </div>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            {/* Filter Bar with Calendar button to the left */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', padding: '4px', borderRadius: '20px' }}>
              <button
                type="button"
                onClick={() => setShowCalendar(true)}
                title="Select Date or Date Range"
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  padding: '6px 10px', borderRadius: '16px', border: 'none',
                  background: period === 'custom' ? 'linear-gradient(135deg, #944a00, #b45309)' : '#ffffff',
                  color: period === 'custom' ? '#ffffff' : '#944a00',
                  fontWeight: 700, fontSize: 12, cursor: 'pointer',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.08)',
                }}
              >
                <span className="msym" style={{ fontSize: 16 }}>calendar_month</span>
              </button>
              {[
                { key: 'today', label: 'Today' },
                { key: 'month', label: 'Month' },
                { key: 'total', label: 'Total' },
              ].map(p => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => { setPeriod(p.key); setCalendarRange(null) }}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '16px',
                    border: 'none',
                    background: period === p.key ? '#ffffff' : 'transparent',
                    color: period === p.key ? '#0f172a' : '#64748b',
                    fontWeight: period === p.key ? 700 : 600,
                    fontSize: 12,
                    cursor: 'pointer',
                    boxShadow: period === p.key ? '0 2px 6px rgba(0,0,0,0.08)' : 'none',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {filteredEntries.length > 0 && (
              <button
                onClick={downloadCSV}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  padding: '8px 16px',
                  borderRadius: 10,
                  border: '1px solid var(--outline-variant, #cbd5e1)',
                  background: '#ffffff',
                  color: 'var(--on-surface)',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <span className="msym" style={{ fontSize: 18 }}>download</span>
                Download CSV
              </button>
            )}
          </div>
        </div>

        {/* Custom Range Indicator Pill */}
        {period === 'custom' && calendarRange && (
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 8,
            padding: '6px 14px', background: '#fff7ed', border: '1px solid #ffedd5',
            borderRadius: 20, fontSize: 13, color: '#c2410c', fontWeight: 600,
            width: 'fit-content',
          }}>
            <span className="msym" style={{ fontSize: 16 }}>date_range</span>
            <span>Range: {calendarRange.label}</span>
            <button
              type="button"
              onClick={() => { setPeriod('total'); setCalendarRange(null) }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#c2410c', display: 'flex' }}
            >
              <span className="msym" style={{ fontSize: 16 }}>close</span>
            </button>
          </div>
        )}

        {filteredEntries.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 24px', border: '1px dashed var(--outline-variant, #cbd5e1)', borderRadius: 12, color: 'var(--on-surface-variant)', background: 'var(--surface-container-lowest, #ffffff)' }}>
            <span className="msym" style={{ fontSize: 40, opacity: 0.4, marginBottom: 8, display: 'block' }}>payments</span>
            No transaction records found for the selected period.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {filteredEntries.map((entry) => {
              const isDebit = entry.type === 'DEBIT'
              return (
                <div 
                  key={entry.id}
                  className="ledger-row-card"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '16px 20px',
                    background: '#ffffff',
                    border: '1px solid var(--outline-variant, #e2e8f0)',
                    borderRadius: 14,
                    borderLeft: `4px solid ${isDebit ? 'var(--primary, #944a00)' : '#16a34a'}`,
                    transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.02)'
                  }}
                >
                  <div style={{ flex: 1, paddingRight: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                      <span className="msym" style={{ fontSize: 20, color: isDebit ? 'var(--primary)' : '#16a34a' }}>
                        {entry.icon}
                      </span>
                      <strong style={{ fontSize: 14, color: '#1e293b' }}>
                        {entry.title}
                      </strong>
                      <span style={{
                        fontSize: 11,
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: 6,
                        background: isDebit 
                          ? (entry.status === 'Settled' ? '#f1f5f9' : '#fef2f2')
                          : '#f0fdf4',
                        color: isDebit 
                          ? (entry.status === 'Settled' ? '#64748b' : '#dc2626')
                          : '#16a34a'
                      }}>
                        {entry.status}
                      </span>
                    </div>
                    
                    <span style={{ display: 'block', fontSize: 13, color: '#64748b', marginBottom: 4 }}>
                      {entry.description}
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#94a3b8' }}>
                      <span className="msym" style={{ fontSize: 14 }}>calendar_today</span>
                      {entry.date.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <span style={{ 
                      fontSize: 18, 
                      fontWeight: 800, 
                      color: isDebit ? '#1e293b' : '#16a34a' 
                    }}>
                      {isDebit ? '+' : '-'}₹{entry.amount.toFixed(2)}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <CalendarPickerModal
        show={showCalendar}
        onClose={() => setShowCalendar(false)}
        onSelectRange={handleSelectCalendarRange}
        initialStartDate={calendarRange?.startDate}
        initialEndDate={calendarRange?.endDate}
      />
    </div>
  )
}
