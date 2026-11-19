import axios from 'axios'
import { announceApiError, classifyApiError } from './apiErrors'
import { expireSession, isStalePass } from './session'

// VITE_API_URL in Vercel's project settings is the backend's public address
// (the Tailscale Funnel of the GM's PC, see docs/zlatopryady/HOME-HOSTING.md).
// Falls back to local dev.
export const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8080'

const api = axios.create({ baseURL: API_BASE })

api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token')
    if (token) {
        config.headers = config.headers || {}
        config.headers.Authorization = `Bearer ${token}`
    }
    return config
})

// A 401 on a request that carried a pass: the pass expired. Forget it and
// go to the gate («Пропуск просрочен»), coming back here after login. Once
// per page load, however many requests fail at the same time.
let expiring = false
function onStalePass() {
    if (expiring) return
    const url = expireSession(localStorage, window.location)
    if (url) {
        expiring = true
        window.location.assign(url)
    }
}

// 5xx / 503 / no response at all -> a banner at the top of the page (see
// ErrorBanner.jsx). The error is still rejected so each caller keeps its
// own handling; other 4xx are left entirely to the callers.
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (isStalePass(error)) onStalePass()
        const kind = classifyApiError(error)
        if (kind) announceApiError(kind)
        return Promise.reject(error)
    },
)

export default api
