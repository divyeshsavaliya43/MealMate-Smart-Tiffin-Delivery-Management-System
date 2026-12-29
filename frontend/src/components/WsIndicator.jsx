// src/components/WsIndicator.jsx
// Small connection status dot for the WebSocket.

export default function WsIndicator({ status }) {
  const labels = {
    connected:    'Live',
    connecting:   'Connecting…',
    disconnected: 'Offline',
    error:        'Error',
  }
  return (
    <span className="ws-indicator">
      <span className={`ws-dot ${status === 'connected' ? 'connected' : status === 'error' ? 'error' : ''}`} />
      {labels[status] ?? status}
    </span>
  )
}
