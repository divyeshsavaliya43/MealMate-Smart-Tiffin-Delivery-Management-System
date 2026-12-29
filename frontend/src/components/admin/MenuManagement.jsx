// src/components/admin/MenuManagement.jsx
// Daily Menu builder — MealMate themed
// New chip-based UI matching MenuManagement.html design
// ALL data logic, API calls, and state management preserved exactly.

import { useCallback, useEffect, useState } from 'react'
import { menuApi } from '../../api/client'

// ── Preset data (mirrors backend choices) ────────────────────────────────────
const MAIN_COURSE_OPTIONS = [
  { value: 'none',         label: '-' },
  { value: 'shahi_paneer', label: 'Shahi Paneer' },
  { value: 'bhida_shaak',  label: 'Bhida Nu Shaak' },
  { value: 'bataka_shaak', label: 'Bataka Nu Shaak' },
  { value: 'sev_tamatar',  label: 'Sev Tamatar' },
  { value: 'tuver_ringer', label: 'Tuver Ringer' },
  { value: 'dudhi_shaak',  label: 'Dudhi Nu Shaak' },
  { value: 'gawar_shaak',  label: 'Gawar Nu Shaak' },
  { value: 'other',        label: '✏️ Other (type below)' },
]
const MAIN_COURSE_ITEMS = [
  'Shahi Paneer','Bhida Nu Shaak','Bataka Nu Shaak','Sev Tamatar',
  'Tuver Ringer','Dudhi Nu Shaak','Gawar Nu Shaak',
]
const BREAD_OPTIONS = [
  { value: 'none',        label: '-' },
  { value: 'roti',        label: 'Roti' },
  { value: 'butter_roti', label: 'Butter Roti' },
  { value: 'thepala',     label: 'Thepala' },
]
const RICE_OPTIONS = [
  { value: 'none',       label: '-' },
  { value: 'veg_pulav',  label: 'Veg Pulav' },
  { value: 'biryani',    label: 'Biryani' },
  { value: 'khichdi',    label: 'Khichdi' },
  { value: 'jeera_rice', label: 'Jeera Rice' },
  { value: 'plain_rice', label: 'Plain Rice' },
  { value: 'other',      label: '✏️ Other (type below)' },
]
const DAL_OPTIONS = [
  { value: 'none',       label: '-' },
  { value: 'dal',        label: 'Dal' },
  { value: 'dal_makhni', label: 'Dal Makhni' },
  { value: 'mung_dal',   label: 'Mung Dal' },
  { value: 'mix_dal',    label: 'Mix Dal' },
  { value: 'other',      label: '✏️ Other (type below)' },
]
const BREAD_ITEMS    = ['Roti', 'Butter Roti', 'Thepala']
const RICE_ITEMS     = ['Veg Pulav', 'Biryani', 'Khichdi', 'Jeera Rice', 'Plain Rice']
const DAL_ITEMS      = ['Dal', 'Dal Makhni', 'Mung Dal', 'Mix Dal']
const STARTER_OPTIONS  = ['Green Salad','Roasted Papad','Masala Papad','Sprouts Salad']
const BEVERAGE_OPTIONS = ['Masala Chaas','Mango Ras','Sweet Lassi','Mango Lassi','Jaljeera']
const DESSERT_OPTIONS  = ['Rasmalai','Moong Dal Halwa','Gajar Halwa','Shrikhand','Ice Cream']

// ── Blank form factory ────────────────────────────────────────────────────────
const blankForm = () => ({
  price:                     '',
  extra_roti_price:          '',
  cut_off_time:              '',
  cancellation_cut_off_time: '',
  main_course_items:         [],
  main_course_custom:        '',
  bread_items:               [],
  bread_custom:              '',
  rice_items:                [],
  rice_custom:               '',
  dal_items:                 [],
  dal_custom:                '',
  starter:                   [],
  beverage:                  [],
  dessert:                   [],
  is_active:                 true,
})

// ── Chip group — multi-select ─────────────────────────────────────────────────
function ChipGroup({ options, selected, onChange }) {
  const toggle = (item) =>
    onChange(selected.includes(item)
      ? selected.filter(i => i !== item)
      : [...selected, item]
    )
  return (
    <div className="menu-chips-wrap">
      {options.map(opt => (
        <button
          key={opt}
          type="button"
          className={`menu-chip ${selected.includes(opt) ? 'selected' : ''}`}
          onClick={() => toggle(opt)}
        >
          {opt}
        </button>
      ))}
    </div>
  )
}

// ── Custom Item Adder Input ───────────────────────────────────────────────────
function CustomItemInput({ placeholder, selected = [], onChange }) {
  const [text, setText] = useState('')
  const handleAdd = () => {
    const trimmed = text.trim()
    if (trimmed && !selected.includes(trimmed)) {
      onChange([...selected, trimmed])
      setText('')
    }
  }
  return (
    <input
      type="text"
      className="menu-custom-input"
      placeholder={placeholder}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          handleAdd()
        }
      }}
      onBlur={handleAdd}
    />
  )
}

// ── Category card ─────────────────────────────────────────────────────────────
function MenuCatCard({ icon, title, hint, children, fullWidth }) {
  return (
    <div className={`menu-cat-card ${fullWidth ? 'full-width' : ''}`}>
      <div className="menu-cat-header">
        <div className="menu-cat-title">
          <span className="msym">{icon}</span>
          {title}
        </div>
        {hint && <span className="menu-cat-hint">{hint}</span>}
      </div>
      {children}
    </div>
  )
}

// ── Popup overlay ─────────────────────────────────────────────────────────────
function PopupBox({ popup, onClose }) {
  if (!popup.show) return null
  const themes = {
    success: {
      iconBg: '#dcfce7', iconColor: '#16a34a', icon: 'check_circle',
      titleColor: '#14532d', btnBg: 'linear-gradient(135deg, #16a34a, #15803d)',
      btnShadow: '0 4px 14px rgba(22, 163, 74, 0.25)',
    },
    error: {
      iconBg: '#fee2e2', iconColor: '#dc2626', icon: 'error',
      titleColor: '#7f1d1d', btnBg: 'linear-gradient(135deg, #ef4444, #dc2626)',
      btnShadow: '0 4px 14px rgba(239, 68, 68, 0.25)',
    },
    info: {
      iconBg: '#dbeafe', iconColor: '#2563eb', icon: 'info',
      titleColor: '#1e3a8a', btnBg: 'linear-gradient(135deg, #3b82f6, #2563eb)',
      btnShadow: '0 4px 14px rgba(37, 99, 235, 0.25)',
    },
  }
  const t = themes[popup.type] || themes.info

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
          width: '100%', maxWidth: '420px', padding: '2rem 1.75rem',
          background: '#ffffff', borderRadius: '24px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          textAlign: 'center', color: '#1e293b',
          animation: 'popupScaleIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{
          width: 64, height: 64, borderRadius: '50%',
          background: t.iconBg, color: t.iconColor,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 1.25rem auto',
          boxShadow: `0 8px 20px -4px ${t.iconBg}`,
        }}>
          <span className="msym filled" style={{ fontSize: 36 }}>{t.icon}</span>
        </div>

        <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1.35rem', fontWeight: 800, color: t.titleColor }}>
          {popup.title}
        </h3>

        <p style={{ margin: '0 0 1.75rem 0', fontSize: '0.92rem', color: '#64748b', lineHeight: 1.55 }}>
          {popup.message}
        </p>

        <button
          onClick={onClose}
          style={{
            width: '100%',
            padding: '13px 20px',
            borderRadius: 14,
            border: 'none',
            background: t.btnBg,
            color: '#ffffff',
            fontWeight: 700,
            fontSize: 15,
            cursor: 'pointer',
            boxShadow: t.btnShadow,
            transition: 'all 0.15s ease',
          }}
        >
          OK, Got It
        </button>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────
export default function MenuManagement() {
  const [mealType, setMealType] = useState('MORNING')
  const [forms,    setForms]    = useState({ MORNING: blankForm(), EVENING: blankForm() })
  const [menuIds,  setMenuIds]  = useState({ MORNING: null, EVENING: null })
  const [loading,  setLoading]  = useState(false)
  const [saving,   setSaving]   = useState(false)
  const [success,  setSuccess]  = useState('')
  const [error,    setError]    = useState('')
  const [popup,    setPopup]    = useState({ show: false, type: 'success', title: '', message: '' })

  const todayStr = new Date().toLocaleDateString('en-CA')
  const displayDateStr = new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  })

  // ── Digital clock hook ───────────────────────────────────────────────────
  const [currentTime, setCurrentTime] = useState(() =>
    new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })
  )
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }))
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  // ── Load today's existing menus ────────────────────────────────────────────
  const loadMenus = useCallback(async () => {
    setLoading(true)
    try {
      const data = await menuApi.list()
      const all  = Array.isArray(data) ? data : (data.results ?? [])
      const todayMenus = all.filter(m => m.date === todayStr)

      const newForms = { MORNING: blankForm(), EVENING: blankForm() }
      const newIds   = { MORNING: null,        EVENING: null }

      todayMenus.forEach(m => {
        const slot = m.meal_type

        // Main Course
        let savedMain = [], customMain = ''
        if (m.main_course_custom) {
          m.main_course_custom.split(',').map(s => s.trim()).filter(Boolean).forEach(part => {
            if (MAIN_COURSE_ITEMS.includes(part)) savedMain.push(part)
            else customMain = customMain ? `${customMain}, ${part}` : part
          })
        } else if (m.main_course && m.main_course !== 'none' && m.main_course !== 'other') {
          const found = MAIN_COURSE_OPTIONS.find(o => o.value === m.main_course)
          if (found && found.label !== '-') {
            if (MAIN_COURSE_ITEMS.includes(found.label)) savedMain.push(found.label)
            else customMain = found.label
          }
        }

        // Bread
        let savedBread = [], customBread = ''
        if (m.bread_custom) {
          m.bread_custom.split(',').map(s => s.trim()).filter(Boolean).forEach(part => {
            if (BREAD_ITEMS.includes(part)) savedBread.push(part)
            else customBread = customBread ? `${customBread}, ${part}` : part
          })
        } else if (m.bread && m.bread !== 'none' && m.bread !== 'other') {
          const found = BREAD_OPTIONS.find(o => o.value === m.bread)
          if (found && found.label !== '-') {
            if (BREAD_ITEMS.includes(found.label)) savedBread.push(found.label)
            else customBread = found.label
          }
        }

        // Rice
        let savedRice = [], customRice = ''
        if (m.rice_custom) {
          m.rice_custom.split(',').map(s => s.trim()).filter(Boolean).forEach(part => {
            if (RICE_ITEMS.includes(part)) savedRice.push(part)
            else customRice = customRice ? `${customRice}, ${part}` : part
          })
        } else if (m.rice && m.rice !== 'none' && m.rice !== 'other') {
          const found = RICE_OPTIONS.find(o => o.value === m.rice)
          if (found && found.label !== '-') {
            if (RICE_ITEMS.includes(found.label)) savedRice.push(found.label)
            else customRice = found.label
          }
        }

        // Dal
        let savedDal = [], customDal = ''
        if (m.dal_custom) {
          m.dal_custom.split(',').map(s => s.trim()).filter(Boolean).forEach(part => {
            if (DAL_ITEMS.includes(part)) savedDal.push(part)
            else customDal = customDal ? `${customDal}, ${part}` : part
          })
        } else if (m.dal && m.dal !== 'none' && m.dal !== 'other') {
          const found = DAL_OPTIONS.find(o => o.value === m.dal)
          if (found && found.label !== '-') {
            if (DAL_ITEMS.includes(found.label)) savedDal.push(found.label)
            else customDal = found.label
          }
        }

        newForms[slot] = {
          price:                     m.price,
          extra_roti_price:          m.extra_roti_price || '',
          cut_off_time:              m.cut_off_time ? m.cut_off_time.slice(0, 5) : '',
          cancellation_cut_off_time: m.cancellation_cut_off_time ? m.cancellation_cut_off_time.slice(0, 5) : '',
          main_course_items:         savedMain,
          main_course_custom:        customMain,
          bread_items:               savedBread,
          bread_custom:              customBread,
          rice_items:                savedRice,
          rice_custom:               customRice,
          dal_items:                 savedDal,
          dal_custom:                customDal,
          starter:                   m.starter  || [],
          beverage:                  m.beverage || [],
          dessert:                   m.dessert  || [],
          is_active:                 m.is_active,
        }
        newIds[slot] = m.id
      })
      setForms(newForms)
      setMenuIds(newIds)
    } catch (e) {
      setError("Failed to load today's menu data.")
    } finally {
      setLoading(false)
    }
  }, [todayStr])

  useEffect(() => { loadMenus() }, [loadMenus])

  // ── Field helpers ──────────────────────────────────────────────────────────
  const setField = (slot, key, val) =>
    setForms(f => ({ ...f, [slot]: { ...f[slot], [key]: val } }))

  const handleClear = () => {
    setForms(f => ({ ...f, [mealType]: blankForm() }))
    setPopup({
      show: true, type: 'info',
      title: 'Menu Cleared',
      message: `All fields for the ${mealType === 'MORNING' ? 'Morning' : 'Evening'} Meal menu have been reset.`,
    })
  }

  const form = forms[mealType]

  // ── Save / Update ──────────────────────────────────────────────────────────
  const handleSave = async () => {
    setError(''); setSuccess(''); setSaving(true)
    if (!form.price || parseFloat(form.price) <= 0) {
      setPopup({ show: true, type: 'error', title: 'Validation Error', message: 'Please set a valid price (greater than 0) before saving the menu.' })
      setSaving(false); return
    }
    try {
      const allMainItems  = [...form.main_course_items, ...(form.main_course_custom.trim() ? [form.main_course_custom.trim()] : [])]
      const allBreadItems = [...form.bread_items,       ...(form.bread_custom.trim()       ? [form.bread_custom.trim()]       : [])]
      const allRiceItems  = [...form.rice_items,        ...(form.rice_custom.trim()        ? [form.rice_custom.trim()]        : [])]
      const allDalItems   = [...form.dal_items,         ...(form.dal_custom.trim()         ? [form.dal_custom.trim()]         : [])]

      const payload = {
        meal_type:                 mealType,
        date:                      todayStr,
        price:                     parseFloat(form.price) || 0,
        extra_roti_price:          parseFloat(form.extra_roti_price) || 0,
        is_active:                 form.is_active,
        cut_off_time:              form.cut_off_time.trim() || null,
        cancellation_cut_off_time: form.cancellation_cut_off_time.trim() || null,
        main_course:               allMainItems.length  === 0 ? 'none' : 'other',
        main_course_custom:        allMainItems.join(', '),
        bread:                     allBreadItems.length === 0 ? 'none' : 'other',
        bread_custom:              allBreadItems.join(', '),
        rice:                      allRiceItems.length  === 0 ? 'none' : 'other',
        rice_custom:               allRiceItems.join(', '),
        dal:                       allDalItems.length   === 0 ? 'none' : 'other',
        dal_custom:                allDalItems.join(', '),
        starter:  form.starter,
        beverage: form.beverage,
        dessert:  form.dessert,
      }

      let saved
      if (menuIds[mealType]) {
        saved = await menuApi.update(menuIds[mealType], payload)
      } else {
        saved = await menuApi.create(payload)
        setMenuIds(ids => ({ ...ids, [mealType]: saved.id }))
      }

      const label = mealType === 'MORNING' ? 'Morning' : 'Evening'
      setSuccess(`${label} menu saved!`)
      setPopup({ show: true, type: 'success', title: 'Menu Saved Successfully', message: `The ${label} Meal menu for today has been published and updated.` })
      setTimeout(() => setSuccess(''), 3000)
    } catch (e) {
      setError(e.message || 'Failed to save menu.')
      setPopup({ show: true, type: 'error', title: 'Save Failed', message: e.message || 'Failed to save daily menu data. Please try again.' })
    } finally {
      setSaving(false)
    }
  }

  // ── Cancel Menu Modal State ───────────────────────────────────────────────
  const [cancelModal, setCancelModal] = useState({ show: false, reason: '' })

  // ── Remove/Cancel Menu ───────────────────────────────────────────────────
  const triggerCancelMenu = () => {
    setCancelModal({ show: true, reason: '' })
  }

  const handleConfirmCancelMenu = async () => {
    const reasonText = cancelModal.reason.trim()
    setCancelModal({ show: false, reason: '' })
    setSaving(true)
    try {
      await menuApi.removeMenu({ date: todayStr, meal_type: mealType, reason: reasonText })
      setForms(f => ({ ...f, [mealType]: blankForm() }))
      setMenuIds(m => ({ ...m, [mealType]: null }))
      setPopup({
        show: true,
        type: 'success',
        title: 'Menu Cancelled',
        message: `${mealType === 'MORNING' ? 'Morning' : 'Evening'} menu cancelled. Reason message will be displayed in customer panel.`
      })
      loadMenus()
    } catch (err) {
      console.error('Failed to cancel menu:', err)
      setPopup({ show: true, type: 'error', title: 'Error', message: err?.message || 'Could not cancel menu.' })
    } finally {
      setSaving(false)
    }
  }

  // ── Preview helpers ────────────────────────────────────────────────────────
  const allMainItems  = [...form.main_course_items,  ...(form.main_course_custom.trim() ? [form.main_course_custom.trim()] : [])]
  const allBreadItems = [...form.bread_items,        ...(form.bread_custom.trim()       ? [form.bread_custom.trim()]       : [])]
  const allRiceItems  = [...form.rice_items,         ...(form.rice_custom.trim()        ? [form.rice_custom.trim()]        : [])]
  const allDalItems   = [...form.dal_items,          ...(form.dal_custom.trim()         ? [form.dal_custom.trim()]         : [])]
  const basePrice = parseFloat(form.price) || 0
  const extraPrice = parseFloat(form.extra_roti_price) || 0

  // ─── Render ───────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '80px 24px' }}>
        <span className="spinner" style={{ width: 40, height: 40 }} />
        <p style={{ marginTop: 16, color: 'var(--on-surface-variant)', fontSize: 14 }}>Loading today's menu…</p>
      </div>
    )
  }

  return (
    <div>
      {/* ── Page Header ─────────────────────────────────────────────────────── */}
      <div className="admin-page-header">
        <h2 className="admin-page-title">Menu Management</h2>
        <p className="admin-page-subtitle">Configure daily meal options, pricing, and availability.</p>
      </div>

      {/* ── Control Bar ─────────────────────────────────────────────────────── */}
      <div className="menu-control-bar">
        <div className="menu-control-left" style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'nowrap' }}>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'nowrap' }}>
            {/* Date chip */}
            <div className="menu-date-chip">
              <span className="msym">calendar_today</span>
              <span>{displayDateStr}</span>
            </div>

            {/* Digital Clock chip (matching date chip style & background) */}
            <div className="menu-date-chip" style={{ fontFamily: 'monospace', fontWeight: 700 }}>
              <span className="msym">schedule</span>
              <span>{currentTime}</span>
            </div>

            {/* Morning / Evening toggle */}
            <div className="menu-meal-toggle">
              {['MORNING', 'EVENING'].map(slot => (
                <button
                  key={slot}
                  id={`menu-slot-${slot.toLowerCase()}`}
                  type="button"
                  className={`menu-meal-btn ${mealType === slot ? 'active' : ''}`}
                  onClick={() => { setMealType(slot); setError(''); setSuccess('') }}
                >
                  {slot === 'MORNING' ? 'Morning Meal' : 'Evening Meal'}
                  {menuIds[slot] && (
                    <span className="menu-slot-dot" />
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Status toggle - aligned on the same line */}
          <div className={`menu-status-chip ${form.is_active ? 'is-published' : 'is-hidden'}`}>
            <div className="menu-status-badge">
              <span className={`status-dot ${form.is_active ? 'dot-active' : 'dot-inactive'}`} />
              <span className="menu-status-label">Status:</span>
              <span className="menu-status-value">{form.is_active ? 'Published' : 'Hidden'}</span>
            </div>
            <button
              type="button"
              className={`menu-status-toggle ${form.is_active ? 'on' : 'off'}`}
              onClick={() => setField(mealType, 'is_active', !form.is_active)}
              title={form.is_active ? 'Click to hide menu' : 'Click to publish menu'}
            />
          </div>

        </div>
      </div>

      {/* Alerts */}
      {error   && <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', borderRadius: 12, padding: '12px 20px', marginBottom: 24, fontSize: 14 }}>{error}</div>}
      {success && <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', color: '#166534', borderRadius: 12, padding: '12px 20px', marginBottom: 24, fontSize: 14 }}>{success}</div>}

      {/* ── Two-column layout ────────────────────────────────────────────────── */}
      <div className="menu-layout">

        {/* ════ LEFT COLUMN — Configuration ════════════════════════════════ */}
        <div>
          {/* Global settings */}
          <div className="menu-settings-grid">
            {/* Base Price */}
            <div className="menu-setting-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className="menu-setting-icon-wrap ic-primary">
                  <span className="msym">payments</span>
                </div>
                <div>
                  <p className="menu-setting-lbl">Base Price</p>
                  <p className="menu-setting-sub">Per meal price</p>
                </div>
              </div>
              <div className="menu-price-input-wrapper">
                <span className="currency-symbol">₹</span>
                <input
                  id={`menu-price-${mealType.toLowerCase()}`}
                  type="number"
                  min="0"
                  step="0.5"
                  placeholder="100"
                  value={form.price}
                  onChange={e => setField(mealType, 'price', e.target.value)}
                  className="menu-price-input"
                />
              </div>
            </div>

            {/* Order Cut-off */}
            <div className="menu-setting-card">
              <div
                style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}
                onClick={() => {
                  const el = document.getElementById(`menu-cutoff-${mealType.toLowerCase()}`)
                  if (el) {
                    if (typeof el.showPicker === 'function') el.showPicker()
                    else el.focus()
                  }
                }}
                title="Click to select order cut-off time"
              >
                <div className="menu-setting-icon-wrap ic-secondary" style={{ cursor: 'pointer' }}>
                  <span className="msym">alarm_on</span>
                </div>
                <div>
                  <p className="menu-setting-lbl">Order Cut-off</p>
                  <p className="menu-setting-val">{form.cut_off_time || 'No limit'}</p>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
                <input
                  id={`menu-cutoff-${mealType.toLowerCase()}`}
                  type="time"
                  value={form.cut_off_time}
                  onChange={e => setField(mealType, 'cut_off_time', e.target.value)}
                  style={{
                    background: '#ffffff',
                    border: '1px solid #cbd5e1',
                    borderRadius: 10,
                    padding: '6px 12px',
                    fontSize: 14,
                    fontWeight: 700,
                    fontFamily: 'inherit',
                    color: '#1e293b',
                    outline: 'none',
                    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.04)',
                    cursor: 'pointer',
                  }}
                />
                {form.cut_off_time && (
                  <button
                    type="button"
                    onClick={() => setField(mealType, 'cut_off_time', '')}
                    style={{ background: 'none', border: 'none', fontSize: 11, fontWeight: 700, color: 'var(--error)', cursor: 'pointer', fontFamily: 'inherit' }}
                  >
                    ✕ Clear
                  </button>
                )}
              </div>
            </div>

            {/* Cancel Cut-off */}
            <div className="menu-setting-card">
              <div
                style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}
                onClick={() => {
                  const el = document.getElementById(`menu-cancel-cutoff-${mealType.toLowerCase()}`)
                  if (el) {
                    if (typeof el.showPicker === 'function') el.showPicker()
                    else el.focus()
                  }
                }}
                title="Click to select cancel cut-off time"
              >
                <div className="menu-setting-icon-wrap ic-secondary" style={{ background: '#fef2f2', color: '#dc2626', cursor: 'pointer' }}>
                  <span className="msym">do_not_disturb_on</span>
                </div>
                <div>
                  <p className="menu-setting-lbl">Cancel Cut-off</p>
                  <p className="menu-setting-val">{form.cancellation_cut_off_time || 'No limit'}</p>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
                <input
                  id={`menu-cancel-cutoff-${mealType.toLowerCase()}`}
                  type="time"
                  value={form.cancellation_cut_off_time}
                  onChange={e => setField(mealType, 'cancellation_cut_off_time', e.target.value)}
                  style={{
                    background: '#ffffff',
                    border: '1px solid #cbd5e1',
                    borderRadius: 10,
                    padding: '6px 12px',
                    fontSize: 14,
                    fontWeight: 700,
                    fontFamily: 'inherit',
                    color: '#1e293b',
                    outline: 'none',
                    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.04)',
                    cursor: 'pointer',
                  }}
                />
                {form.cancellation_cut_off_time && (
                  <button
                    type="button"
                    onClick={() => setField(mealType, 'cancellation_cut_off_time', '')}
                    style={{ background: 'none', border: 'none', fontSize: 11, fontWeight: 700, color: 'var(--error)', cursor: 'pointer', fontFamily: 'inherit' }}
                  >
                    ✕ Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Category grid */}
          <div className="menu-cats-grid">

            {/* Starter */}
            <MenuCatCard icon="eco" title="Starter">
              <ChipGroup
                options={STARTER_OPTIONS}
                selected={form.starter}
                onChange={v => setField(mealType, 'starter', v)}
              />
              <CustomItemInput
                placeholder="+ Add Custom Starter"
                selected={form.starter}
                onChange={v => setField(mealType, 'starter', v)}
              />
            </MenuCatCard>

            {/* Beverage */}
            <MenuCatCard icon="local_bar" title="Beverage">
              <ChipGroup
                options={BEVERAGE_OPTIONS}
                selected={form.beverage}
                onChange={v => setField(mealType, 'beverage', v)}
              />
              <CustomItemInput
                placeholder="+ Add Custom Beverage"
                selected={form.beverage}
                onChange={v => setField(mealType, 'beverage', v)}
              />
            </MenuCatCard>

            {/* Main Course — full width */}
            <MenuCatCard icon="restaurant_menu" title="Main Course" fullWidth>
              <ChipGroup
                options={MAIN_COURSE_ITEMS}
                selected={form.main_course_items}
                onChange={v => setField(mealType, 'main_course_items', v)}
              />
              <input
                className="menu-custom-input"
                placeholder="+ Add Custom Main Course"
                value={form.main_course_custom}
                onChange={e => setField(mealType, 'main_course_custom', e.target.value)}
              />
            </MenuCatCard>

            {/* Bread */}
            <MenuCatCard icon="flatware" title="Bread">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, padding: '4px 8px', background: 'var(--surface-container-low, #f8fafc)', borderRadius: 8, border: '1px solid var(--outline-variant, #e2e8f0)' }}>
                <span style={{ fontSize: 12, color: 'var(--on-surface-variant)', fontWeight: 600 }}>Extra Roti ₹:</span>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  placeholder="0"
                  value={form.extra_roti_price}
                  onChange={e => setField(mealType, 'extra_roti_price', e.target.value)}
                  style={{
                    width: 54, background: '#ffffff', border: '1px solid var(--outline-variant, #cbd5e1)', borderRadius: 6,
                    padding: '2px 4px', fontSize: 13, fontWeight: 700, color: 'var(--primary)',
                    fontFamily: 'inherit', textAlign: 'center', outline: 'none',
                  }}
                />
              </div>
              <ChipGroup
                options={BREAD_ITEMS}
                selected={form.bread_items}
                onChange={v => setField(mealType, 'bread_items', v)}
              />
              <input
                className="menu-custom-input"
                placeholder="+ Add Custom Bread"
                value={form.bread_custom}
                onChange={e => setField(mealType, 'bread_custom', e.target.value)}
              />
            </MenuCatCard>

            {/* Rice / Dal */}
            <MenuCatCard icon="rice_bowl" title="Rice / Dal">
              <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--on-surface-variant)', marginBottom: 6 }}>Rice</p>
              <ChipGroup
                options={RICE_ITEMS}
                selected={form.rice_items}
                onChange={v => setField(mealType, 'rice_items', v)}
              />
              <input
                className="menu-custom-input"
                placeholder="+ Add Custom Rice"
                value={form.rice_custom}
                onChange={e => setField(mealType, 'rice_custom', e.target.value)}
                style={{ marginBottom: 12 }}
              />
              <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--on-surface-variant)', marginBottom: 6 }}>Dal</p>
              <ChipGroup
                options={DAL_ITEMS}
                selected={form.dal_items}
                onChange={v => setField(mealType, 'dal_items', v)}
              />
              <input
                className="menu-custom-input"
                placeholder="+ Add Custom Dal"
                value={form.dal_custom}
                onChange={e => setField(mealType, 'dal_custom', e.target.value)}
              />
            </MenuCatCard>

            {/* Dessert — full width */}
            <MenuCatCard icon="icecream" title="Dessert" fullWidth>
              <ChipGroup
                options={DESSERT_OPTIONS}
                selected={form.dessert}
                onChange={v => setField(mealType, 'dessert', v)}
              />
              <CustomItemInput
                placeholder="+ Add Custom Dessert"
                selected={form.dessert}
                onChange={v => setField(mealType, 'dessert', v)}
              />
            </MenuCatCard>

          </div>
        </div>

        {/* ════ RIGHT COLUMN — Preview & Actions ═══════════════════════════ */}
        <div className="menu-preview-sticky">
          <div className="menu-preview-card">

            {/* Header */}
            <div className="menu-preview-header">
              <div className="menu-preview-header-overlay" />
              <div className="menu-preview-header-text">
                <p className="menu-preview-title">Menu Preview</p>
                <p className="menu-preview-subtitle">
                  {new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric' })} &bull; {mealType === 'MORNING' ? 'Morning Meal' : 'Evening Meal'}
                </p>
              </div>
            </div>

            <div className="menu-preview-body">
              {/* Selections */}
              <div style={{ marginBottom: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 8, borderBottom: '1px solid var(--surface-container-high)', marginBottom: 16 }}>
                  <span className="menu-preview-section-label">Current Selections</span>
                  <span className="menu-preview-verified">Verified</span>
                </div>
                <div style={{ display: 'flex', gap: 12 }}>
                  <span className="msym" style={{ color: 'var(--primary)', fontSize: 20, flexShrink: 0 }}>check_circle</span>
                  <div className="menu-preview-selections">
                    {allMainItems.length > 0  && <><strong>Main:</strong> {allMainItems.join(', ')}<br /></>}
                    {(allBreadItems.length > 0 || allRiceItems.length > 0 || allDalItems.length > 0) && (
                      <><strong>Sides:</strong> {[...allBreadItems, ...allRiceItems, ...allDalItems].join(', ')}<br /></>
                    )}
                    {(form.starter.length > 0 || form.beverage.length > 0) && (
                      <><strong>Add-ons:</strong> {[...form.starter, ...form.beverage].join(', ')}<br /></>
                    )}
                    {form.dessert.length > 0 && (
                      <><strong style={{ color: 'var(--primary)' }}>Sweet:</strong> {form.dessert.join(', ')}</>
                    )}
                    {allMainItems.length === 0 && allBreadItems.length === 0 && form.starter.length === 0 && form.dessert.length === 0 && (
                      <span style={{ color: 'var(--on-surface-variant)', fontStyle: 'italic' }}>No items selected yet</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Price breakdown */}
              <div className="menu-price-breakdown">
                <div className="menu-price-row">
                  <span>Base Meal Cost</span>
                  <span>₹{basePrice.toFixed(2)}</span>
                </div>
                {extraPrice > 0 && (
                  <div className="menu-price-row">
                    <span>Extra Roti Price</span>
                    <span>₹{extraPrice.toFixed(2)}</span>
                  </div>
                )}
                <div className="menu-price-total">
                  <span>Total Price</span>
                  <span>₹{basePrice.toFixed(2)}</span>
                </div>
              </div>

              {/* Action buttons */}
              <button
                id="menu-save-btn"
                className="menu-publish-btn"
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <><span className="spinner" style={{ width: 16, height: 16 }} /> Saving…</>
                ) : (
                  <>
                    <span className="msym">publish</span>
                    {menuIds[mealType]
                      ? `Update ${mealType === 'MORNING' ? 'Morning' : 'Evening'} Menu`
                      : `Publish ${mealType === 'MORNING' ? 'Morning' : 'Evening'} Menu`}
                  </>
                )}
              </button>
              <button
                id="menu-remove-btn"
                onClick={triggerCancelMenu}
                type="button"
                disabled={saving}
                style={{
                  width: '100%',
                  marginTop: 10,
                  padding: '10px 16px',
                  borderRadius: 12,
                  border: '1px solid #fecaca',
                  background: '#fef2f2',
                  color: '#dc2626',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  transition: 'all 0.15s ease',
                }}
              >
                <span className="msym">cancel</span>
                Cancel {mealType === 'MORNING' ? 'Morning' : 'Evening'} Menu
              </button>

              <button
                id="menu-clear-btn"
                className="menu-clear-btn"
                onClick={handleClear}
                type="button"
              >
                <span className="msym">delete_sweep</span>
                Clear Selections
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Cancel Menu Reason Modal ────────────────────────────────────── */}
      {cancelModal.show && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(6px)',
          display: 'flex', justifyContent: 'center', alignItems: 'center',
          zIndex: 9999,
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: 20,
            padding: '28px 24px',
            width: '100%',
            maxWidth: 420,
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.2)',
          }}>
            <h3 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 800, color: '#1e293b' }}>
              Cancel {mealType === 'MORNING' ? 'Morning' : 'Evening'} Menu
            </h3>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: '#64748b' }}>
              Write a cancellation message / reason to inform customers in their order portal.
            </p>
            <textarea
              placeholder="e.g. Kitchen closed today due to maintenance..."
              value={cancelModal.reason}
              onChange={e => setCancelModal(m => ({ ...m, reason: e.target.value }))}
              rows={3}
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: 10,
                border: '1px solid #cbd5e1',
                fontSize: 14,
                marginBottom: 20,
                outline: 'none',
                resize: 'none',
                fontFamily: 'inherit',
              }}
            />
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setCancelModal({ show: false, reason: '' })}
                style={{
                  padding: '10px 18px',
                  borderRadius: 10,
                  border: '1px solid #cbd5e1',
                  background: '#f8fafc',
                  color: '#475569',
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                Go Back
              </button>
              <button
                type="button"
                onClick={handleConfirmCancelMenu}
                style={{
                  padding: '10px 18px',
                  borderRadius: 10,
                  border: 'none',
                  background: '#dc2626',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: 'pointer',
                  boxShadow: '0 4px 12px rgba(220, 38, 38, 0.25)',
                }}
              >
                Confirm Cancellation
              </button>
            </div>
          </div>
        </div>
      )}

      <PopupBox popup={popup} onClose={() => setPopup(p => ({ ...p, show: false }))} />
    </div>
  )
}
