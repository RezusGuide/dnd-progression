import { createContext, useContext, useEffect, useState } from 'react'
import api from '../api/axios'
import { startupVerdict } from '../api/session'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
    const [user, setUser] = useState(() => {
        try {
            const stored = localStorage.getItem('user')
            return stored ? JSON.parse(stored) : null
        } catch {
            return null
        }
    })

    // On load, ask the server whether the stored pass still works. A 401
    // is handled by the axios interceptor (gate, «Пропуск просрочен»);
    // a closed office keeps the session and shows its banner.
    useEffect(() => {
        let token = null
        try { token = localStorage.getItem('token') } catch { /* no storage */ }
        if (!token) return
        api.get('/api/auth/me')
            .then((res) => {
                const fresh = { username: res.data.username, userId: res.data.userId, roles: res.data.roles, gm: res.data.gm }
                try { localStorage.setItem('user', JSON.stringify(fresh)) } catch { /* keep in memory only */ }
                setUser(fresh)
            })
            .catch((err) => { if (startupVerdict(err) === 'expired') setUser(null) })
    }, [])

    const login = (userData, token) => {
        localStorage.setItem('token', token)
        localStorage.setItem('user', JSON.stringify(userData))
        setUser(userData)
    }

    const logout = () => {
        localStorage.removeItem('token')
        localStorage.removeItem('user')
        setUser(null)
    }

    // The GM holds OWNER (userData.gm from the backend). Logins stored
    // before roles were simplified carry sections ["*"] or roles instead.
    const isGm = !!user && (user.gm === true || !!user.roles?.includes('OWNER') || !!user.sections?.includes('*'))

    return (
        <AuthContext.Provider value={{ user, login, logout, isGm }}>
            {children}
        </AuthContext.Provider>
    )
}

export function useAuth() {
    return useContext(AuthContext)
}
