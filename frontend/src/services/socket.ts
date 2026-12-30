import { io, Socket } from 'socket.io-client'
import { isDemo } from './api'

const SOCKET_URL = (import.meta as any).env.VITE_API_URL || 'http://localhost:3001'

let socket: Socket | null = null

export function getSocket(): Socket {
  if (!socket) {
    socket = io(SOCKET_URL, {
      autoConnect: false,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000
    })
  }
  return socket
}

export function connectSocket() {
  if (isDemo) return
  const s = getSocket()
  if (!s.connected) {
    s.connect()
  }
}

export function disconnectSocket() {
  if (socket && socket.connected) {
    socket.disconnect()
  }
}
