// src/components/CalendarPickerModal.jsx
import React, { useState } from 'react'

export default function CalendarPickerModal({ show, onClose, onSelectRange, initialStartDate = null, initialEndDate = null }) {
  if (!show) return null

  const today = new Date()
  const [currentMonth, setCurrentMonth] = useState(() => {
    if (initialStartDate) return new Date(initialStartDate)
    return new Date(today.getFullYear(), today.getMonth(), 1)
  })

  const [startDate, setStartDate] = useState(initialStartDate) // 'YYYY-MM-DD'
  const [endDate, setEndDate] = useState(initialEndDate)   // 'YYYY-MM-DD'

  const year = currentMonth.getFullYear()
  const month = currentMonth.getMonth()

  // First day of current month & total days
  const firstDayIndex = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  const handlePrevMonth = () => {
    setCurrentMonth(new Date(year, month - 1, 1))
  }

  const handleNextMonth = () => {
    setCurrentMonth(new Date(year, month + 1, 1))
  }

  const toDateString = (y, m, d) => {
    const mm = String(m + 1).padStart(2, '0')
    const dd = String(d).padStart(2, '0')
    return `${y}-${mm}-${dd}`
  }

  const handleDateClick = (dayStr) => {
    if (!startDate || (startDate && endDate)) {
      // Start new selection
      setStartDate(dayStr)
      setEndDate(null)
    } else if (startDate && !endDate) {
      if (dayStr < startDate) {
        setStartDate(dayStr)
        setEndDate(startDate)
      } else if (dayStr === startDate) {
        setEndDate(dayStr)
      } else {
        setEndDate(dayStr)
      }
    }
  }

  const handleApply = () => {
    if (!startDate) return
    const finalEnd = endDate || startDate
    const startObj = new Date(startDate + 'T00:00:00')
    const endObj = new Date(finalEnd + 'T00:00:00')

    const startLabel = startObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    const endLabel = endObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

    const label = startDate === finalEnd ? startLabel : `${startLabel} - ${endLabel}`

    onSelectRange({
      startDate,
      endDate: finalEnd,
      label,
    })
    onClose()
  }

  const handleQuickPreset = (presetKey) => {
    const now = new Date()
    let start, end

    if (presetKey === 'today') {
      const s = toDateString(now.getFullYear(), now.getMonth(), now.getDate())
      start = s
      end = s
    } else if (presetKey === '7days') {
      end = toDateString(now.getFullYear(), now.getMonth(), now.getDate())
      const prev7 = new Date(now)
      prev7.setDate(prev7.getDate() - 6)
      start = toDateString(prev7.getFullYear(), prev7.getMonth(), prev7.getDate())
    } else if (presetKey === '30days') {
      end = toDateString(now.getFullYear(), now.getMonth(), now.getDate())
      const prev30 = new Date(now)
      prev30.setDate(prev30.getDate() - 29)
      start = toDateString(prev30.getFullYear(), prev30.getMonth(), prev30.getDate())
    } else if (presetKey === 'thisMonth') {
      start = toDateString(now.getFullYear(), now.getMonth(), 1)
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
      end = toDateString(now.getFullYear(), now.getMonth(), lastDay)
    }

    if (start && end) {
      setStartDate(start)
      setEndDate(end)
    }
  }

  const handleClear = () => {
    setStartDate(null)
    setEndDate(null)
    onSelectRange(null)
    onClose()
  }

  // Generate day grid cells
  const daysGrid = []
  for (let i = 0; i < firstDayIndex; i++) {
    daysGrid.push(null)
  }
  for (let d = 1; d <= daysInMonth; d++) {
    daysGrid.push(toDateString(year, month, d))
  }

  const monthTitle = currentMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })

  return (
    <div
      style={{
        position: 'fixed', inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 9999, padding: '1rem',
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%', maxWidth: '420px',
          background: '#ffffff', borderRadius: '24px',
          boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
          padding: '24px', color: '#1e293b',
          animation: 'popupScaleIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>
              Select Date Range
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
              Pick a date or drag a multi-select range
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: '#f1f5f9', border: 'none', borderRadius: '50%',
              width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', color: '#64748b',
            }}
          >
            <span className="msym" style={{ fontSize: 18 }}>close</span>
          </button>
        </div>

        {/* Quick presets */}
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '16px' }}>
          <button
            type="button"
            onClick={() => handleQuickPreset('today')}
            style={{
              padding: '6px 12px', borderRadius: '16px', border: '1px solid #e2e8f0',
              background: '#f8fafc', fontSize: '0.75rem', fontWeight: 600, color: '#334155', cursor: 'pointer',
            }}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => handleQuickPreset('7days')}
            style={{
              padding: '6px 12px', borderRadius: '16px', border: '1px solid #e2e8f0',
              background: '#f8fafc', fontSize: '0.75rem', fontWeight: 600, color: '#334155', cursor: 'pointer',
            }}
          >
            Last 7 Days
          </button>
          <button
            type="button"
            onClick={() => handleQuickPreset('30days')}
            style={{
              padding: '6px 12px', borderRadius: '16px', border: '1px solid #e2e8f0',
              background: '#f8fafc', fontSize: '0.75rem', fontWeight: 600, color: '#334155', cursor: 'pointer',
            }}
          >
            Last 30 Days
          </button>
          <button
            type="button"
            onClick={() => handleQuickPreset('thisMonth')}
            style={{
              padding: '6px 12px', borderRadius: '16px', border: '1px solid #e2e8f0',
              background: '#f8fafc', fontSize: '0.75rem', fontWeight: 600, color: '#334155', cursor: 'pointer',
            }}
          >
            This Month
          </button>
        </div>

        {/* Month selector bar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', padding: '0 4px' }}>
          <button
            type="button"
            onClick={handlePrevMonth}
            style={{
              background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px',
              width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', color: '#475569',
            }}
          >
            <span className="msym">chevron_left</span>
          </button>
          <span style={{ fontWeight: 700, fontSize: '0.95rem', color: '#1e293b' }}>
            {monthTitle}
          </span>
          <button
            type="button"
            onClick={handleNextMonth}
            style={{
              background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px',
              width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', color: '#475569',
            }}
          >
            <span className="msym">chevron_right</span>
          </button>
        </div>

        {/* Weekday headers */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', textAlign: 'center', marginBottom: '6px' }}>
          {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(w => (
            <span key={w} style={{ fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8' }}>
              {w}
            </span>
          ))}
        </div>

        {/* Days Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', textAlign: 'center', marginBottom: '20px' }}>
          {daysGrid.map((dayStr, idx) => {
            if (!dayStr) return <div key={`empty_${idx}`} />

            const dayNum = parseInt(dayStr.split('-')[2], 10)
            const isStart = startDate === dayStr
            const isEnd = endDate === dayStr
            const inRange = startDate && endDate && dayStr >= startDate && dayStr <= endDate

            let bg = 'transparent'
            let color = '#1e293b'
            let borderRadius = '8px'
            let fontWeight = 500

            if (isStart || isEnd) {
              bg = 'linear-gradient(135deg, #944a00, #b45309)'
              color = '#ffffff'
              fontWeight = 700
            } else if (inRange) {
              bg = '#ffedd5'
              color = '#944a00'
              fontWeight = 600
            }

            return (
              <button
                key={dayStr}
                type="button"
                onClick={() => handleDateClick(dayStr)}
                style={{
                  border: 'none', background: bg, color: color,
                  height: '36px', borderRadius: borderRadius,
                  fontSize: '0.85rem', fontWeight: fontWeight,
                  cursor: 'pointer', transition: 'all 0.15s ease',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
              >
                {dayNum}
              </button>
            )
          })}
        </div>

        {/* Selection Status Summary */}
        <div style={{ background: '#f8fafc', borderRadius: '12px', padding: '10px 14px', marginBottom: '16px', fontSize: '0.8rem', color: '#475569' }}>
          {startDate ? (
            <span>
              <strong>Selected:</strong> {startDate} {endDate && endDate !== startDate ? ` → ${endDate}` : ''}
            </span>
          ) : (
            <span style={{ fontStyle: 'italic', color: '#94a3b8' }}>
              Click dates above to select range
            </span>
          )}
        </div>

        {/* Action buttons */}
        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            type="button"
            onClick={handleClear}
            style={{
              flex: 1, padding: '10px', borderRadius: '12px',
              border: '1px solid #cbd5e1', background: '#ffffff',
              color: '#64748b', fontWeight: 700, fontSize: '0.85rem',
              cursor: 'pointer',
            }}
          >
            Reset
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={!startDate}
            style={{
              flex: 2, padding: '10px', borderRadius: '12px',
              border: 'none', background: startDate ? 'linear-gradient(135deg, #944a00, #b45309)' : '#cbd5e1',
              color: '#ffffff', fontWeight: 700, fontSize: '0.85rem',
              cursor: startDate ? 'pointer' : 'not-allowed',
              boxShadow: startDate ? '0 4px 12px rgba(148, 74, 0, 0.25)' : 'none',
            }}
          >
            Apply Filter
          </button>
        </div>
      </div>
    </div>
  )
}
