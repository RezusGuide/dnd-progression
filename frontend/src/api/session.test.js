import { describe, expect, it } from 'vitest'
import { expireSession, expiredUrl, isStalePass, safeNext, startupVerdict } from './session'

function memoryStorage(initial = {}) {
    const data = { ...initial }
    return {
        data,
        getItem: (k) => (k in data ? data[k] : null),
        setItem: (k, v) => { data[k] = String(v) },
        removeItem: (k) => { delete data[k] },
    }
}

const error401 = (url = '/api/characters', auth = 'Bearer old') => ({
    response: { status: 401 },
    config: { url, headers: auth ? { Authorization: auth } : {} },
})

describe('expired pass', () => {
    it('treats a 401 on a request with a pass as expired', () => {
        expect(isStalePass(error401())).toBe(true)
        expect(isStalePass(error401('/api/auth/me'))).toBe(true)
    })

    it('ignores the login itself, requests without a pass and other errors', () => {
        expect(isStalePass(error401('/api/auth/login'))).toBe(false)
        expect(isStalePass(error401('/api/characters', null))).toBe(false)
        expect(isStalePass({ response: { status: 403 }, config: { headers: { Authorization: 'Bearer x' } } })).toBe(false)
        expect(isStalePass({ code: 'ERR_NETWORK', config: { headers: { Authorization: 'Bearer x' } } })).toBe(false)
    })

    it('a 401 clears the session and sends to the gate with the way back', () => {
        const storage = memoryStorage({ token: 'old', user: '{"username":"a"}', other: 'keep' })
        const url = expireSession(storage, { pathname: '/characters/5', search: '?tab=magic' })
        expect(storage.data).toEqual({ other: 'keep' })
        expect(url).toBe('/login?expired=1&next=%2Fcharacters%2F5%3Ftab%3Dmagic')
    })

    it('does not loop on the gate itself', () => {
        const storage = memoryStorage({ token: 'old' })
        expect(expireSession(storage, { pathname: '/login', search: '?expired=1' })).toBeNull()
        expect(storage.data).toEqual({})
    })

    it('a network error or a server failure on load keeps the session', () => {
        expect(startupVerdict({ code: 'ERR_NETWORK' })).toBe('keep')
        expect(startupVerdict({ response: { status: 503 } })).toBe('keep')
        expect(startupVerdict({ response: { status: 500 } })).toBe('keep')
        expect(startupVerdict({ response: { status: 401 } })).toBe('expired')
    })

    it('only returns to paths inside the site', () => {
        expect(safeNext('/world')).toBe('/world')
        expect(safeNext('//evil.example')).toBe('/')
        expect(safeNext('https://evil.example')).toBe('/')
        expect(safeNext('/login?expired=1')).toBe('/')
        expect(safeNext(null)).toBe('/')
        expect(expiredUrl('/')).toBe('/login?expired=1')
    })
})
