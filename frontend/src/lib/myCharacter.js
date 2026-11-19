import { useEffect, useState } from 'react'
import api from '../api/axios'

/** «Мой персонаж»: straight to the sheet when there is one, else «Личные дела». */
export function myCharacterLink(mine) {
    return mine?.length === 1 ? `/characters/${mine[0].id}` : '/characters'
}

/**
 * The signed-in user's own characters, asked again whenever `refreshKey`
 * changes (the header passes the page address, so a new character shows
 * up after creation). null while unknown.
 */
export function useMyCharacters(user, refreshKey) {
    const [mine, setMine] = useState(null)
    const userId = user?.userId
    useEffect(() => {
        if (!userId) return undefined
        let alive = true
        api.get('/api/characters')
            .then((res) => {
                if (!alive) return
                const list = Array.isArray(res.data) ? res.data : []
                setMine(list.filter((c) => c.ownerId === userId || c.ownerId == null))
            })
            .catch(() => { if (alive) setMine(null) })
        return () => { alive = false }
    }, [userId, refreshKey])
    return userId ? mine : null
}
