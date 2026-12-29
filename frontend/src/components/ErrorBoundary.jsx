// src/components/ErrorBoundary.jsx
import React from 'react'

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    console.error('Unhandled React Error:', error, errorInfo)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#f8f9fa',
          color: '#191c1d',
          padding: '32px',
          fontFamily: "'Plus Jakarta Sans', sans-serif",
          textAlign: 'center',
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: 24,
            padding: '40px',
            maxWidth: 480,
            width: '100%',
            boxShadow: '0 8px 32px rgba(0,0,0,0.08)',
            border: '1px solid #dcc1b1',
          }}>
            <div style={{
              width: 56, height: 56, borderRadius: 16,
              background: '#ffdad6', color: '#ba1a1a',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 20px', fontSize: 28, fontWeight: 'bold'
            }}>
              ⚠️
            </div>
            <h2 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 10px', color: '#191c1d' }}>
              Something went wrong
            </h2>
            <p style={{ fontSize: 14, color: '#564337', margin: '0 0 24px', lineHeight: 1.5 }}>
              {this.state.error?.message || 'An unexpected error occurred in the application view.'}
            </p>
            <button
              onClick={() => {
                this.setState({ hasError: false, error: null })
                window.location.reload()
              }}
              style={{
                background: '#944a00',
                color: '#ffffff',
                border: 'none',
                borderRadius: 12,
                padding: '12px 24px',
                fontSize: 14,
                fontWeight: 700,
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              Reload Page
            </button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
