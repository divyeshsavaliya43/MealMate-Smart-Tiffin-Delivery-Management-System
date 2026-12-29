// src/hooks/useWebSocket.js
// Reusable WebSocket client hook with:
//  - auto JWT token injection via ?token= query param
//  - auto reconnect on unexpected close (exponential backoff)
//  - connection guard (connectingRef) to prevent duplicate simultaneous connections
//  - message handler registration
//  - connection status tracking

import { useEffect, useRef, useState, useCallback } from 'react'
import { tryRefresh } from '../api/client'

// Determine correct WS protocol (ws:// for HTTP, wss:// for HTTPS)
function getWsBase() {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}`  // Vite proxies /ws to backend
}

export function useWebSocket(path, { onMessage, enabled = true } = {}) {
  const [status, setStatus] = useState('disconnected') // 'connecting' | 'connected' | 'disconnected' | 'error'
  const wsRef          = useRef(null)
  const reconnectTimer = useRef(null)
  const retryCount     = useRef(0)
  const onMessageRef   = useRef(onMessage)
  const isMounted      = useRef(true)
  // Guard: prevents a second connection attempt while one is already in progress
  const connectingRef  = useRef(false)
  // Keep a ref to the connect function so the onclose closure always calls the latest version
  const connectRef     = useRef(null)

  useEffect(() => { onMessageRef.current = onMessage }, [onMessage])

  const connect = useCallback(() => {
    if (!enabled || !path) return
    // Guard against duplicate simultaneous connection attempts
    if (connectingRef.current) return
    const token = localStorage.getItem('access_token')
    if (!token) { setStatus('error'); return }

    connectingRef.current = true
    const url = `${getWsBase()}${path}?token=${encodeURIComponent(token)}`
    setStatus('connecting')

    // Close any existing connection before opening a new one
    if (wsRef.current && wsRef.current.readyState !== WebSocket.CLOSED) {
      wsRef.current.onclose = null  // Prevent old onclose from triggering reconnect
      wsRef.current.close(1000)
    }

    const ws = new WebSocket(url)
    wsRef.current = ws

    ws.onopen = () => {
      connectingRef.current = false
      if (isMounted.current) {
        setStatus('connected')
        retryCount.current = 0
      }
    }

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        if (isMounted.current && onMessageRef.current) onMessageRef.current(data)
      } catch (e) {
        console.error('[WS] Failed to parse message', e)
      }
    }

    ws.onerror = () => {
      connectingRef.current = false
      if (isMounted.current) setStatus('error')
    }

    ws.onclose = async (ev) => {
      connectingRef.current = false
      if (!isMounted.current) return
      setStatus('disconnected')

      // If closed due to invalid or expired token (4001), try refreshing it
      if (ev.code === 4001) {
        console.warn('[WS] Unauthorized connection (4001). Attempting token refresh...')
        try {
          const refreshed = await tryRefresh()
          if (refreshed && isMounted.current) {
            console.log('[WS] Token refreshed successfully. Reconnecting WebSocket...')
            // Wait 500ms before reconnecting to let states settle
            setTimeout(() => {
              if (connectRef.current) connectRef.current()
            }, 500)
            return
          }
        } catch (err) {
          console.error('[WS] Failed to refresh token during auto-reconnect:', err)
        }
      }

      // Auto-reconnect unless it was a clean intentional close or unauthorized
      if (ev.code !== 1000 && ev.code !== 4001) {
        const delay = Math.min(1000 * Math.pow(2, retryCount.current), 30000)
        reconnectTimer.current = setTimeout(() => {
          retryCount.current += 1
          // Use connectRef.current so we always call the latest version of connect
          if (connectRef.current) connectRef.current()
        }, delay)
      }
    }
  }, [path, enabled])

  // Keep the ref updated with the latest connect function
  useEffect(() => { connectRef.current = connect }, [connect])

  useEffect(() => {
    isMounted.current = true

    if (!path || !enabled) {
      // If path becomes null (e.g. adminId not yet loaded), close any open socket
      clearTimeout(reconnectTimer.current)
      connectingRef.current = false
      if (wsRef.current && wsRef.current.readyState !== WebSocket.CLOSED) {
        wsRef.current.onclose = null
        wsRef.current.close(1000)
      }
      setStatus('disconnected')
      return
    }

    connect()
    return () => {
      isMounted.current = false
      connectingRef.current = false
      clearTimeout(reconnectTimer.current)
      if (wsRef.current) {
        wsRef.current.onclose = null  // prevent reconnect on unmount
        wsRef.current.close(1000)
      }
    }
  }, [connect, path, enabled])

  const send = useCallback((data) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data))
    } else {
      console.warn('[WS] Cannot send — not connected', wsRef.current?.readyState)
    }
  }, [])

  return { send, status }
}
