// src/components/StatusBadge.jsx
// Renders a coloured pill badge for Order status.

const MAP = {
  PENDING:    { label: 'Pending',    cls: 'badge-pending',    icon: '⏳' },
  DISPATCHED: { label: 'Dispatched', cls: 'badge-dispatched', icon: '🚴' },
  REACHED:    { label: 'Reached',    cls: 'badge-reached',    icon: '✅' },
}

export default function StatusBadge({ status }) {
  const { label, cls, icon } = MAP[status] ?? { label: status, cls: '', icon: '' }
  return (
    <span className={`badge ${cls}`}>
      {icon} {label}
    </span>
  )
}
