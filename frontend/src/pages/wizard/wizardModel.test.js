import { describe, expect, it } from 'vitest'
import racesFile from '../../../../backend/src/main/resources/data/races.json'
import { emptyDraft, raceBonuses, raceReady, raceTitle, selectedRace, subracesOf, toPayload } from './wizardModel'

const races = racesFile.map((r) => ({ ...r, status: r.status || 'allowed' }))
const tiefling = races.find((r) => r.key === 'Tiefling')

describe('tiefling heritages', () => {
    it('lists nine heritages from MTF, marked to check with the book', () => {
        expect(subracesOf(tiefling)).toHaveLength(9)
        expect(subracesOf(tiefling).every((s) => s.source === 'MTF' && s.verify)).toBe(true)
    })

    it('takes the bonuses of the chosen heritage', () => {
        const draft = { ...emptyDraft(), raceKey: 'Tiefling', raceSubrace: 'LEVISTUS' }
        expect(raceBonuses(draft, races)).toEqual({ CHA: 2, CON: 1 })
        expect(raceTitle(draft, selectedRace(draft, races))).toBe('Тифлинг (Левистус)')
        expect(toPayload(draft, races, []).raceSubrace).toBe('LEVISTUS')
    })

    it('needs a heritage before going on; a closed one cannot be picked', () => {
        expect(raceReady({ ...emptyDraft(), raceKey: 'Tiefling', raceSubrace: '' }, races)).toBe(false)
        expect(raceReady({ ...emptyDraft(), raceKey: 'Tiefling', raceSubrace: 'ZARIEL' }, races)).toBe(true)
        const closed = races.map((r) => (r.key === 'Tiefling'
            ? { ...r, subraces: r.subraces.map((s) => (s.key === 'ZARIEL' ? { ...s, status: 'closed' } : s)) } : r))
        expect(raceReady({ ...emptyDraft(), raceKey: 'Tiefling', raceSubrace: 'ZARIEL' }, closed)).toBe(false)
    })

    it('keeps flexible bonuses available', () => {
        const draft = { ...emptyDraft(), raceKey: 'Tiefling', raceSubrace: 'LEVISTUS', flexible: true, flexibleBonuses: { STR: 2, DEX: 1, CON: 0, INT: 0, WIS: 0, CHA: 0 } }
        expect(raceBonuses(draft, races)).toEqual({ STR: 2, DEX: 1 })
    })
})
