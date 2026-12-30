import { demoRequest } from './demo'

const env = (import.meta as any).env
const BASE_URL = env.VITE_API_URL || 'http://localhost:3001'

/** A production build with no backend address runs on demo data. */
export const isDemo: boolean = env.VITE_DEMO === 'true' || (env.PROD && !env.VITE_API_URL)

async function request(path: string, options: RequestInit = {}) {
  if (isDemo) return demoRequest(path, options.method || 'GET', options.body ? JSON.parse(String(options.body)) : {})

  const token = localStorage.getItem('infratel_token')
  
  const headers = new Headers(options.headers || {})
  headers.set('Content-Type', 'application/json')
  
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers
  })

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}))
    throw new Error(errorData.error || `HTTP error! status: ${response.status}`)
  }

  return response.json()
}

export const api = {
  get: (path: string) => request(path, { method: 'GET' }),
  post: (path: string, body: any) => request(path, { method: 'POST', body: JSON.stringify(body) }),
  patch: (path: string, body: any) => request(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: (path: string) => request(path, { method: 'DELETE' })
}
