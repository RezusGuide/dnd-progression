// D&D 5e rules used by the character sheet. Pure functions only, no React,
// so every number the sheet shows can be unit-tested (dnd-rules.test.js).
//
// Source for every table here: System Reference Document 5.1 (2014 rules),
// Wizards of the Coast, CC-BY-4.0 - "Character Advancement" (XP, proficiency
// bonus) and the class tables (Bard/Cleric/Druid/Sorcerer/Wizard spell slots,
// Paladin/Ranger spell slots, Warlock Pact Magic).

// ── Abilities and proficiency ──

export const ABILITY_FIELDS = {
    STR: 'strength',
    DEX: 'dexterity',
    CON: 'constitution',
    INT: 'intelligence',
    WIS: 'wisdom',
    CHA: 'charisma',
}

export function abilityMod(score) {
    return Math.floor(((score ?? 10) - 10) / 2)
}

export function formatMod(n) {
    return n >= 0 ? `+${n}` : `${n}`
}

export function clampLevel(level) {
    const n = Math.round(Number(level) || 1)
    return Math.min(20, Math.max(1, n))
}

// SRD 5.1 "Character Advancement": +2 at 1-4, +3 at 5-8, ... +6 at 17-20.
export function proficiencyBonus(level) {
    return Math.ceil(clampLevel(level) / 4) + 1
}

export function saveBonus({ score, proficient, prof }) {
    return abilityMod(score) + (proficient ? prof : 0)
}

export function skillBonus({ score, proficient, expertise, prof }) {
    if (expertise) return abilityMod(score) + prof * 2
    return abilityMod(score) + (proficient ? prof : 0)
}

export function passivePerception(perceptionBonus) {
    return 10 + perceptionBonus
}

// ── Spellcasting ──

const SPELL_ABILITY = {
    BARD: 'CHA', PALADIN: 'CHA', SORCERER: 'CHA', WARLOCK: 'CHA',
    CLERIC: 'WIS', DRUID: 'WIS', RANGER: 'WIS',
    WIZARD: 'INT', ARTIFICER: 'INT',
}

const CASTER_TYPE = {
    BARD: 'full', CLERIC: 'full', DRUID: 'full', SORCERER: 'full', WIZARD: 'full',
    PALADIN: 'half', RANGER: 'half',
    WARLOCK: 'pact',
    ARTIFICER: 'artificer',
}

const norm = (classKey) => String(classKey || '').trim().toUpperCase()

// `stored` is the character's own spellcastingAbility, set at creation for
// classes typed in from the book; the class table wins when it knows the class.
export function spellcastingAbility(classKey, stored = null) {
    return SPELL_ABILITY[norm(classKey)] || stored || null
}

export function casterType(classKey) {
    return CASTER_TYPE[norm(classKey)] || null
}

// Preparing casters choose prepared spells from the ones they know; for
// everyone else every known spell counts as ready. The limit is only
// highlighted on the sheet, never enforced. Cantrips don't count.
const PREPARE = {
    CLERIC: (lvl) => lvl, DRUID: (lvl) => lvl, WIZARD: (lvl) => lvl,
    PALADIN: (lvl) => Math.floor(lvl / 2),
    ARTIFICER: (lvl) => Math.ceil(lvl / 2),
}

export function isPreparingCaster(classKey) {
    return !!PREPARE[norm(classKey)]
}

// Prepared-spell limit: ability mod + (level, half level, or half rounded
// up), at least 1; null for classes that don't prepare.
export function preparedLimit(classKey, level, mod) {
    const levels = PREPARE[norm(classKey)]
    if (!levels) return null
    return Math.max(1, (mod || 0) + levels(clampLevel(level)))
}

export function spellSaveDC(prof, mod) {
    return 8 + prof + mod
}

export function spellAttackBonus(prof, mod) {
    return prof + mod
}

// Slots per spell level (index 0 = 1st level) for character levels 1..20.
const FULL_CASTER_SLOTS = [
    [2],
    [3],
    [4, 2],
    [4, 3],
    [4, 3, 2],
    [4, 3, 3],
    [4, 3, 3, 1],
    [4, 3, 3, 2],
    [4, 3, 3, 3, 1],
    [4, 3, 3, 3, 2],
    [4, 3, 3, 3, 2, 1],
    [4, 3, 3, 3, 2, 1],
    [4, 3, 3, 3, 2, 1, 1],
    [4, 3, 3, 3, 2, 1, 1],
    [4, 3, 3, 3, 2, 1, 1, 1],
    [4, 3, 3, 3, 2, 1, 1, 1],
    [4, 3, 3, 3, 2, 1, 1, 1, 1],
    [4, 3, 3, 3, 3, 1, 1, 1, 1],
    [4, 3, 3, 3, 3, 2, 1, 1, 1],
    [4, 3, 3, 3, 3, 2, 2, 1, 1],
]

const HALF_CASTER_SLOTS = [
    [],
    [2],
    [3],
    [3],
    [4, 2],
    [4, 2],
    [4, 3],
    [4, 3],
    [4, 3, 2],
    [4, 3, 2],
    [4, 3, 3],
    [4, 3, 3],
    [4, 3, 3, 1],
    [4, 3, 3, 1],
    [4, 3, 3, 2],
    [4, 3, 3, 2],
    [4, 3, 3, 3, 1],
    [4, 3, 3, 3, 1],
    [4, 3, 3, 3, 2],
    [4, 3, 3, 3, 2],
]

// Warlock Pact Magic: [number of slots, slot level].
const PACT_SLOTS = [
    [1, 1], [2, 1], [2, 2], [2, 2], [2, 3], [2, 3], [2, 4], [2, 4], [2, 5], [2, 5],
    [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [4, 5], [4, 5], [4, 5], [4, 5],
]

// Max slots by spell level as { "1": n, ... } (only levels with slots), or
// null for a class with no spellcasting table.
export function spellSlotsFor(classKey, level) {
    const lvl = clampLevel(level)
    const type = casterType(classKey)
    if (type === 'pact') {
        const [count, slotLevel] = PACT_SLOTS[lvl - 1]
        return { [slotLevel]: count }
    }
    // Artificer: a half caster that rounds up and starts at level 1, i.e. the
    // full-caster row for ceil(level / 2).
    const row = type === 'full' ? FULL_CASTER_SLOTS[lvl - 1]
        : type === 'half' ? HALF_CASTER_SLOTS[lvl - 1]
            : type === 'artificer' ? FULL_CASTER_SLOTS[Math.ceil(lvl / 2) - 1]
                : null
    if (!row) return null
    const out = {}
    row.forEach((n, i) => { if (n) out[i + 1] = n })
    return out
}

// ── Experience ──

// Minimum XP for levels 1..20.
export const XP_THRESHOLDS = [
    0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000,
    85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000,
]

export function levelForXp(xp) {
    let level = 1
    XP_THRESHOLDS.forEach((min, i) => { if ((xp ?? 0) >= min) level = i + 1 })
    return level
}

// XP needed to reach the level after `level`, or null at 20.
export function nextLevelXp(level) {
    const lvl = clampLevel(level)
    return lvl >= 20 ? null : XP_THRESHOLDS[lvl]
}

export function canLevelUp(xp, level) {
    const next = nextLevelXp(level)
    return next !== null && (xp ?? 0) >= next
}

// ── Hit points ──

const nonNeg = (n) => Math.max(0, Math.round(Number(n) || 0))

// Damage burns temporary hit points first, then current; never below 0.
export function applyDamage({ hpCurrent, hpTemp }, amount) {
    let dmg = nonNeg(amount)
    let temp = nonNeg(hpTemp)
    const fromTemp = Math.min(temp, dmg)
    temp -= fromTemp
    dmg -= fromTemp
    return { hpCurrent: Math.max(0, nonNeg(hpCurrent) - dmg), hpTemp: temp }
}

// Healing never goes above the maximum. Healing from 0 also clears the
// death saving throws (the character is back on their feet).
export function applyHealing({ hpCurrent, hpMax, deathSaveSuccesses, deathSaveFailures }, amount) {
    const max = nonNeg(hpMax)
    const next = Math.min(max, nonNeg(hpCurrent) + nonNeg(amount))
    const revived = next > 0
    return {
        hpCurrent: next,
        deathSaveSuccesses: revived ? 0 : (deathSaveSuccesses ?? 0),
        deathSaveFailures: revived ? 0 : (deathSaveFailures ?? 0),
    }
}

// Long rest: full hit points, temporary hit points gone, every spell slot
// and spell point back, death saving throws reset, and spent hit dice
// regained up to half the total (minimum 1). Returns only the changed
// fields so the caller can merge them into the sheet.
export function longRest(sheet) {
    const slots = {}
    for (const [lvl, slot] of Object.entries(sheet.spellSlots || {})) {
        slots[lvl] = { ...slot, current: slot.max ?? 0 }
    }
    const regained = Math.max(1, Math.floor(nonNeg(sheet.hitDiceTotal) / 2))
    return {
        hpCurrent: nonNeg(sheet.hpMax),
        hpTemp: 0,
        spellSlots: slots,
        spellPointsCurrent: sheet.spellPointsMax ?? sheet.spellPointsCurrent ?? null,
        deathSaveSuccesses: 0,
        deathSaveFailures: 0,
        hitDiceUsed: Math.max(0, nonNeg(sheet.hitDiceUsed) - regained),
    }
}

// Hit dice still available for a short rest.
export function hitDiceLeft({ hitDiceTotal, hitDiceUsed }) {
    return Math.max(0, nonNeg(hitDiceTotal) - nonNeg(hitDiceUsed))
}

// Short rest: the player spends some hit dice (never more than they have
// left) and enters what they rolled in total as healing.
export function shortRest(sheet, diceSpent, healed) {
    const dice = Math.min(nonNeg(diceSpent), hitDiceLeft(sheet))
    return {
        ...applyHealing(sheet, dice > 0 ? healed : 0),
        hitDiceUsed: nonNeg(sheet.hitDiceUsed) + dice,
    }
}

// Hit points at the starting level: max hit die + CON at level 1, then the
// die's rounded-up average + CON for every further level (at least 1 each).
// Hit points for one level gained: the die value (rolled, or the average
// half + 1) plus CON, at least 1.
export function averageHitDie(hitDie) {
    return Math.floor(hitDie / 2) + 1
}

export function levelUpHp(dieValue, conMod) {
    return Math.max(1, (Number(dieValue) || 0) + conMod)
}

export function startingHp(hitDie, conMod, level) {
    let hp = Math.max(1, hitDie + conMod)
    const average = Math.floor(hitDie / 2) + 1
    for (let l = 2; l <= clampLevel(level); l++) hp += Math.max(1, average + conMod)
    return hp
}

// ── Ability score generation (character creation) ──

export const ABILITY_KEYS = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA']
export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8]
export const POINT_BUY_BUDGET = 27
// SRD 5.1 point-buy costs for scores 8..15.
const POINT_COST = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 }

export function pointBuyCost(score) {
    return POINT_COST[score] ?? null
}

// Points spent on a {STR: 8, ...} map, or null if any score is outside 8..15.
export function pointBuySpent(scores) {
    let total = 0
    for (const key of ABILITY_KEYS) {
        const cost = pointBuyCost(scores[key])
        if (cost === null) return null
        total += cost
    }
    return total
}

// Standard array: every value of 15, 14, 13, 12, 10, 8 used exactly once.
export function isStandardArray(scores) {
    const values = ABILITY_KEYS.map((k) => scores[k]).sort((a, b) => b - a)
    return values.every((v, i) => v === STANDARD_ARRAY[i])
}

// 4d6, drop the lowest. `rng` returns a float in [0, 1) - injectable for tests.
export function roll4d6(rng = Math.random) {
    const dice = Array.from({ length: 4 }, () => 1 + Math.floor(rng() * 6))
    const lowest = Math.min(...dice)
    const dropIndex = dice.indexOf(lowest)
    const total = dice.reduce((sum, d, i) => (i === dropIndex ? sum : sum + d), 0)
    return { dice, dropIndex, total }
}

// Base scores plus racial bonuses ({DEX: 2, ...}). With maxFinal, the part
// above it burns off (campaign rules).
export function withBonuses(base, bonuses, maxFinal = null) {
    const out = {}
    for (const key of ABILITY_KEYS) {
        const score = (base[key] ?? 0) + (bonuses?.[key] ?? 0)
        out[key] = maxFinal == null ? score : Math.min(score, maxFinal)
    }
    return out
}

// Abilities whose racial bonus was cut by maxFinal: [key, ...].
export function cutByMaximum(base, bonuses, maxFinal) {
    if (maxFinal == null) return []
    return ABILITY_KEYS.filter((k) => bonuses?.[k] && base[k] != null && base[k] + bonuses[k] > maxFinal)
}

// ── Campaign creation rules (stage 13) ──

export const ABILITY_METHODS = ['POINT_BUY', 'STANDARD_ARRAY', 'ROLL']

// What a new campaign gets, and the book rules (the GM outside a campaign).
export const DEFAULT_CAMPAIGN_RULES = { base: 8, pool: 20, maxBought: 15, maxFinal: 15, methods: ['POINT_BUY'], racialBonuses: true }
export const SRD_RULES = { base: 8, pool: POINT_BUY_BUDGET, maxBought: 15, maxFinal: null, methods: ABILITY_METHODS, racialBonuses: true }

// The rules of a campaign as the API returns it.
export function campaignRules(campaign) {
    if (!campaign) return SRD_RULES
    const d = DEFAULT_CAMPAIGN_RULES
    return {
        base: campaign.abilityBase ?? d.base,
        pool: campaign.abilityPointPool ?? d.pool,
        maxBought: campaign.abilityMaxBought ?? d.maxBought,
        maxFinal: campaign.abilityMaxFinal === undefined ? d.maxFinal : campaign.abilityMaxFinal,
        methods: campaign.abilityMethods?.length ? campaign.abilityMethods : d.methods,
        racialBonuses: campaign.racialBonuses ?? d.racialBonuses,
    }
}

// 1 очко, 2 очка, 5 очков
export function pointsWord(n) {
    const d = n % 10
    const h = n % 100
    if (d === 1 && h !== 11) return 'очко'
    if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return 'очка'
    return 'очков'
}

// «база 8, 20 очков, максимум 15»
export function rulesText(rules) {
    return `база ${rules.base}, ${rules.pool} ${pointsWord(rules.pool)}, максимум ${rules.maxFinal ?? 'без ограничения'}`
}

// Point-buy cost from `base` to `score`: each step up to 13 costs 1, each
// step to 14 and above costs 2 (the SRD table, continued past 15). null
// when the score is below the base or above maxBought.
export function pointCost(score, base = 8, maxBought = 15) {
    if (score == null || score < base || score > maxBought) return null
    let cost = 0
    for (let v = base + 1; v <= score; v++) cost += v <= 13 ? 1 : 2
    return cost
}

// Points spent under campaign rules, or null if a score is out of range.
export function pointsSpent(scores, rules = SRD_RULES) {
    let total = 0
    for (const key of ABILITY_KEYS) {
        const cost = pointCost(scores[key], rules.base, rules.maxBought)
        if (cost === null) return null
        total += cost
    }
    return total
}

// ── Money ──

// Value in gold pieces (SRD exchange rates: 1 pp = 10 gp, 1 ep = 0.5 gp,
// 1 sp = 0.1 gp, 1 cp = 0.01 gp), rounded to 2 decimals.
// Flexible origin: either +2 and +1, or +1 three times, each to a different
// ability. `bonuses` is { STR: 2, DEX: 1 }; zeros are ignored.
export function isValidFlexibleBonuses(bonuses) {
    const entries = Object.entries(bonuses || {}).filter(([, v]) => Number(v))
    if (!entries.every(([k]) => ABILITY_KEYS.includes(k))) return false
    const values = entries.map(([, v]) => Number(v)).sort((a, b) => b - a).join(',')
    return values === '2,1' || values === '1,1,1'
}

export function coinsInGold({ cp = 0, sp = 0, ep = 0, gp = 0, pp = 0 }) {
    const total = (cp || 0) / 100 + (sp || 0) / 10 + (ep || 0) / 2 + (gp || 0) + (pp || 0) * 10
    return Math.round(total * 100) / 100
}

// ── Encounter difficulty (DMG 2014 encounter building) ──

// XP thresholds per character level: [easy, medium, hard, deadly].
export const ENCOUNTER_THRESHOLDS = {
    1: [25, 50, 75, 100], 2: [50, 100, 150, 200], 3: [75, 150, 225, 400], 4: [125, 250, 375, 500],
    5: [250, 500, 750, 1100], 6: [300, 600, 900, 1400], 7: [350, 750, 1100, 1700], 8: [450, 900, 1400, 2100],
    9: [550, 1100, 1600, 2400], 10: [600, 1200, 1900, 2800], 11: [800, 1600, 2400, 3600], 12: [1000, 2000, 3000, 4500],
    13: [1100, 2200, 3400, 5100], 14: [1250, 2500, 3800, 5700], 15: [1400, 2800, 4300, 6400], 16: [1600, 3200, 4800, 7200],
    17: [2000, 3900, 5900, 8800], 18: [2100, 4200, 6300, 9500], 19: [2400, 4900, 7300, 10900], 20: [2800, 5700, 8500, 12700],
}

// Monster XP by challenge rating (the XP line of an SRD stat block).
export const CR_XP = {
    '0': 10, '1/8': 25, '1/4': 50, '1/2': 100, '1': 200, '2': 450, '3': 700, '4': 1100, '5': 1800,
    '6': 2300, '7': 2900, '8': 3900, '9': 5000, '10': 5900, '11': 7200, '12': 8400, '13': 10000,
    '14': 11500, '15': 13000, '16': 15000, '17': 18000, '18': 20000, '19': 22000, '20': 25000,
    '21': 33000, '22': 41000, '23': 50000, '24': 62000, '25': 75000, '26': 90000, '27': 105000,
    '28': 120000, '29': 135000, '30': 155000,
}
export const CHALLENGE_RATINGS = Object.keys(CR_XP)

// Multipliers by the number of monsters; a small party (1-2) moves one
// step up the ladder, a big one (6+) one step down.
const MULTIPLIER_LADDER = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5]

function multiplierStep(monsters) {
    if (monsters <= 1) return 1
    if (monsters === 2) return 2
    if (monsters <= 6) return 3
    if (monsters <= 10) return 4
    if (monsters <= 14) return 5
    return 6
}

export function encounterMultiplier(monsters, partySize) {
    if (monsters <= 0) return 1
    let step = multiplierStep(monsters)
    if (partySize < 3) step += 1
    else if (partySize >= 6) step -= 1
    return MULTIPLIER_LADDER[Math.max(0, Math.min(MULTIPLIER_LADDER.length - 1, step))]
}

/** Sum of the party's thresholds; levels are character levels 1-20. */
export function partyThresholds(levels) {
    return levels.reduce((sum, level) => {
        const t = ENCOUNTER_THRESHOLDS[clampLevel(level)]
        return sum.map((v, i) => v + t[i])
    }, [0, 0, 0, 0])
}

/**
 * levels: [3, 3, 3, 3]; monsters: [{ cr: '1', count: 1 }, { cr: '1/2', count: 3 }].
 * difficulty: TRIVIAL (below easy), EASY, MEDIUM, HARD or DEADLY.
 */
export function encounterDifficulty(levels, monsters) {
    const count = monsters.reduce((n, m) => n + Math.max(0, m.count || 0), 0)
    const baseXp = monsters.reduce((xp, m) => xp + (CR_XP[m.cr] || 0) * Math.max(0, m.count || 0), 0)
    const multiplier = encounterMultiplier(count, levels.length)
    const adjustedXp = Math.round(baseXp * multiplier)
    const thresholds = partyThresholds(levels)
    const names = ['EASY', 'MEDIUM', 'HARD', 'DEADLY']
    let difficulty = 'TRIVIAL'
    thresholds.forEach((t, i) => { if (adjustedXp >= t && t > 0) difficulty = names[i] })
    return { baseXp, multiplier, adjustedXp, thresholds, difficulty, monsters: count }
}
