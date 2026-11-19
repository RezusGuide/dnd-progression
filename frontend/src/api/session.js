// The pass (JWT) in localStorage, and what happens when the server stops
// accepting it. Pure functions with the storage and the page address
// passed in, so they are tested without a browser.

export const TOKEN_KEY = 'token'
export const USER_KEY = 'user'

/** A 401 on a request that carried a pass, except the login itself. */
export function isStalePass(error) {
    if (error?.response?.status !== 401) return false
    const config = error.config || {}
    const auth = config.headers?.Authorization ?? config.headers?.authorization
    if (!auth) return false
    return !String(config.url || '').includes('/api/auth/login')
}

/** Only paths inside the site come back after login. */
export function safeNext(next) {
    if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//')) return '/'
    if (next.startsWith('/login')) return '/'
    return next
}

/** Where to send someone whose pass expired: the gate, then back here. */
export function expiredUrl(currentPath) {
    const next = safeNext(currentPath)
    return next === '/' ? '/login?expired=1' : `/login?expired=1&next=${encodeURIComponent(next)}`
}

/**
 * Forgets the pass and returns the address of the gate, or null when we
 * are on the gate already (no loop).
 */
export function expireSession(storage, location) {
    try {
        storage.removeItem(TOKEN_KEY)
        storage.removeItem(USER_KEY)
    } catch { /* storage unavailable: nothing to forget */ }
    const path = `${location.pathname || '/'}${location.search || ''}`
    if ((location.pathname || '').startsWith('/login')) return null
    return expiredUrl(path)
}

/**
 * The check on load (GET /api/auth/me): 'expired' only for a 401; the
 * server being down or failing keeps the session ('keep') - the banner
 * «Контора закрыта» explains it instead.
 */
export function startupVerdict(error) {
    return error?.response?.status === 401 ? 'expired' : 'keep'
}
