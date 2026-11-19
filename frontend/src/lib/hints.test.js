import { describe, expect, it } from 'vitest'
import { dismissHint, isHintDismissed } from './hints'
import { myCharacterLink } from './myCharacter'

describe('cat hints', () => {
    it('stay closed once dismissed', () => {
        const data = {}
        const storage = { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v } }
        expect(isHintDismissed('research-rule', storage)).toBe(false)
        dismissHint('research-rule', storage)
        expect(isHintDismissed('research-rule', storage)).toBe(true)
        expect(isHintDismissed('wizard-class', storage)).toBe(false)
    })

    it('survive storage that throws', () => {
        const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
        expect(isHintDismissed('x', broken)).toBe(false)
        expect(() => dismissHint('x', broken)).not.toThrow()
    })
})

describe('«Мой персонаж»', () => {
    it('opens the sheet when there is one character, the list otherwise', () => {
        expect(myCharacterLink([{ id: 7 }])).toBe('/characters/7')
        expect(myCharacterLink([{ id: 7 }, { id: 8 }])).toBe('/characters')
        expect(myCharacterLink([])).toBe('/characters')
        expect(myCharacterLink(null)).toBe('/characters')
    })
})
