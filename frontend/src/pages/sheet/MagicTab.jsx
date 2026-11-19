import { useState } from 'react'
import { Button, EmptyState, HelpTip, Modal } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { ABILITIES, className } from '../../constants/dnd-ru'
import { isNonCaster, isSpellEligible } from '../../constants/casterClasses'
import { spellDescription, spellName } from '../../constants/spellText'
import {
    ABILITY_FIELDS, abilityMod, cantripsKnown, formatMod, isPreparingCaster, preparedLimit, proficiencyBonus, spellAttackBonus,
    spellSaveDC, spellSlotsFor, spellcastingAbility,
} from '../../lib/dnd-rules'
import { NumberValue, SheetSection } from './parts'
import { TIPS } from './tips'

const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9]

// Russian casting time / range / duration / components come from
// spells.json (*Ru fields); the English field is the fallback.
const ru = (info, key) => info[`${key}Ru`] || info[key] || ''

// onPrepare is set for preparing casters on spells of level 1+; onRemove
// when this user may take the spell off the sheet.
function SpellRow({ spell, meta, onPrepare, canEdit, onRemove }) {
    const [open, setOpen] = useState(false)
    const info = { ...meta, ...spell }
    return (
        <li className={`spell-row ${onPrepare && spell.prepared ? 'is-prepared' : ''}`}>
            <div className="spell-row-line">
                <button type="button" className="spell-row-head" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
                    <span className="spell-name">{spellName(info)}</span>
                    <span className="spell-meta">{[ru(info, 'castingTime'), ru(info, 'range')].filter(Boolean).join(' · ')}</span>
                </button>
                {onPrepare && (
                    <label className="spell-prepared">
                        <input type="checkbox" checked={!!spell.prepared} disabled={!canEdit}
                            onChange={(e) => onPrepare(spell.spellId, e.target.checked)} />
                        <span>Подготовлено</span>
                    </label>
                )}
                {onRemove && (
                    <button type="button" className="spell-remove" onClick={() => onRemove(spell)}
                        aria-label={`Убрать «${spellName(info)}» из листа`}>Убрать</button>
                )}
            </div>
            {open && (
                <div className="spell-body">
                    <p className="spell-facts">
                        {info.components && <span>Компоненты: {ru(info, 'components')}</span>}
                        {info.duration && <span>Длительность: {ru(info, 'duration')}</span>}
                    </p>
                    <p className="sheet-prose">{spellDescription(info) || '—'}</p>
                </div>
            )}
        </li>
    )
}

const NOTE_STATUS = { PENDING: 'На рассмотрении', APPROVED: 'Одобрено', REJECTED: 'Отказано' }

export default function MagicTab({ character, form, update, canEdit, editing, knownSpells, notes = [], catalog, addCantrip, removeSpell, spellError, setPrepared }) {
    const { isGm } = useAuth()
    const [cantripChoice, setCantripChoice] = useState('')
    const [removing, setRemoving] = useState(null) // spell waiting for confirmation

    if (isNonCaster(form.characterClass)) {
        return (
            <SheetSection title="Магия">
                <EmptyState>{`${className(form.characterClass) || 'Этот класс'} не пользуется магией. Если это изменится, обратитесь к ГМу.`}</EmptyState>
            </SheetSection>
        )
    }

    const prof = proficiencyBonus(form.level)
    const abilityKey = spellcastingAbility(form.characterClass, character?.spellcastingAbility)
    const mod = abilityKey ? abilityMod(form[ABILITY_FIELDS[abilityKey]]) : null
    const byId = Object.fromEntries(catalog.map((s) => [s.id, s]))
    const table = spellSlotsFor(form.characterClass, form.level)

    const setSlot = (level, patch) => update((f) => {
        const current = f.spellSlots[level] || {}
        const next = { ...current, ...patch }
        const slots = { ...f.spellSlots }
        if (!next.max && !next.current) delete slots[level]
        else slots[level] = next
        return { spellSlots: slots }
    })

    // Clicking a filled pip spends it; clicking an empty one gets it back.
    const clickPip = (level, index) => {
        const slot = form.spellSlots[level] || {}
        const current = slot.current ?? 0
        setSlot(level, { current: index < current ? index : index + 1 })
    }

    const fillFromTable = () => update((f) => {
        const slots = {}
        for (const [lvl, max] of Object.entries(table || {})) {
            const old = f.spellSlots[lvl]
            slots[lvl] = { max, current: Math.min(old?.current ?? max, max) }
        }
        return { spellSlots: slots }
    })

    const shownLevels = LEVELS.filter((l) => editing || (form.spellSlots[l]?.max ?? 0) > 0)
    // Preparing casters choose from known spells of level 1+; the limit is
    // only highlighted. Everyone else has all known spells ready.
    const preparing = isPreparingCaster(form.characterClass)
    const limit = preparing ? preparedLimit(form.characterClass, form.level, mod ?? 0) : null
    const preparedCount = knownSpells.filter((s) => s.level > 0 && s.prepared).length
    const over = limit !== null && preparedCount > limit

    const groups = {}
    for (const s of knownSpells) (groups[s.level] ||= []).push(s)
    const groupLevels = Object.keys(groups).map(Number).sort((a, b) => a - b)
    // The owner removes cantrips; spells of a level came through an approved
    // note, only the GM removes them. The cantrip limit binds players only.
    const mayRemove = (s) => canEdit && !!removeSpell && (isGm || s.level === 0)
    const cantripCount = knownSpells.filter((s) => s.level === 0).length
    const cantripMax = cantripsKnown(form.characterClass, form.level)
    const atLimit = !isGm && cantripMax != null && cantripCount >= cantripMax
    const confirmRemove = async () => {
        const ok = await removeSpell(removing.spellId)
        if (ok) setRemoving(null)
    }
    const cantripOptions = catalog
        .filter((s) => s.level === 0)
        .filter((s) => !knownSpells.some((k) => k.spellId === s.id))
        .filter((s) => isSpellEligible(form.characterClass, s))

    return (
        <div className="magic-tab" data-theme="night">
            <SheetSection title="Заклинатель">
                <div className="magic-summary">
                    <div className="magic-stat">
                        <span className="sheet-label">Базовая характеристика</span>
                        <span className="combat-big">{abilityKey ? ABILITIES[abilityKey].full : '—'}</span>
                    </div>
                    <div className="magic-stat">
                        <span className="sheet-label">СЛ спасброска <HelpTip label="СЛ заклинаний">{TIPS.spellDc}</HelpTip></span>
                        <span className="combat-big">{mod === null ? '—' : spellSaveDC(prof, mod)}</span>
                    </div>
                    <div className="magic-stat">
                        <span className="sheet-label">Бонус атаки <HelpTip label="Бонус атаки заклинанием">{TIPS.spellAttack}</HelpTip></span>
                        <span className="combat-big">{mod === null ? '—' : formatMod(spellAttackBonus(prof, mod))}</span>
                    </div>
                </div>
            </SheetSection>

            <SheetSection
                title="Ячейки заклинаний"
                tip={TIPS.slots}
                actions={editing && table && <Button variant="secondary" onClick={fillFromTable}>Заполнить по таблице</Button>}
            >
                {shownLevels.length === 0 && <p className="sheet-prose is-empty">Ячеек нет.</p>}
                <ul className="slot-list">
                    {shownLevels.map((level) => {
                        const slot = form.spellSlots[level] || {}
                        const max = slot.max ?? 0
                        const current = slot.current ?? 0
                        return (
                            <li key={level} className="slot-row">
                                <span className="slot-level">{level} круг</span>
                                <span className="slot-pips">
                                    {Array.from({ length: max }, (_, i) => (
                                        canEdit ? (
                                            <button
                                                key={i}
                                                type="button"
                                                className={`slot-pip ${i < current ? 'is-full' : ''}`}
                                                aria-label={`${level} круг, ячейка ${i + 1}: ${i < current ? 'есть' : 'потрачена'}`}
                                                aria-pressed={i < current}
                                                onClick={() => clickPip(level, i)}
                                            />
                                        ) : (
                                            <span key={i} className={`slot-pip ${i < current ? 'is-full' : ''}`} aria-hidden="true" />
                                        )
                                    ))}
                                </span>
                                <span className="slot-count">{current} / {max}</span>
                                {editing && (
                                    <span className="slot-max">
                                        максимум
                                        <NumberValue editing value={slot.max ?? 0} min={0} max={9} label={`Максимум ячеек ${level} круга`} onChange={(v) => setSlot(level, { max: v ?? 0, current: Math.min(current, v ?? 0) })} />
                                    </span>
                                )}
                            </li>
                        )
                    })}
                </ul>

                {(form.spellPointsMax != null || form.spellPointsCurrent != null) && (
                    <div className="slot-row slot-points">
                        <span className="slot-level">Очки заклинаний</span>
                        {canEdit ? (
                            <input type="number" min="0" className="sheet-input sheet-input-num" aria-label="Очки заклинаний сейчас" value={form.spellPointsCurrent ?? ''} onChange={(e) => update({ spellPointsCurrent: e.target.value === '' ? null : Number(e.target.value) })} />
                        ) : (
                            <span className="sheet-num">{form.spellPointsCurrent ?? 0}</span>
                        )}
                        <span>/</span>
                        <NumberValue editing={editing} value={form.spellPointsMax} min={0} label="Максимум очков заклинаний" onChange={(v) => update({ spellPointsMax: v })} />
                    </div>
                )}
            </SheetSection>

            <SheetSection
                title="Заклинания"
                actions={canEdit && <Button variant="secondary" to={`/characters/${character.id}/research`}>Исследования</Button>}
            >
                {knownSpells.length === 0 && <p className="sheet-prose is-empty">Заклинания пока не изучены.</p>}
                {preparing && knownSpells.some((s) => s.level > 0) && (
                    <p className={`spell-prepared-count ${over ? 'is-over' : ''}`} role="status">
                        Подготовлено {preparedCount} из {limit}
                        {over && <span> · больше лимита</span>}
                    </p>
                )}
                {groupLevels.map((level) => (
                    <div key={level} className="spell-group">
                        <h3 className="sheet-label">{level === 0 ? 'Заговоры' : `${level} круг`}</h3>
                        <ul className="spell-list">
                            {groups[level].map((s) => (
                                <SpellRow key={s.spellId} spell={s} meta={byId[s.spellId]} canEdit={canEdit}
                                    onPrepare={preparing && level > 0 ? setPrepared : null}
                                    onRemove={mayRemove(s) ? setRemoving : null} />
                            ))}
                        </ul>
                    </div>
                ))}

                {notes.length > 0 && (
                    <div className="spell-group">
                        <h3 className="sheet-label">Исследовательские записки</h3>
                        <ul className="note-list">
                            {notes.map((n) => (
                                <li key={n.id} className={`note-row is-${n.status.toLowerCase()}`}>
                                    <span className="note-name">{n.spellNameRu || n.spellName}</span>
                                    <span className="note-meta">{n.spellLevel} круг</span>
                                    <span className={`note-status note-${n.status.toLowerCase()}`}>{NOTE_STATUS[n.status]}</span>
                                    {n.status === 'REJECTED' && n.gmComment && <span className="note-comment">ГМ: {n.gmComment}</span>}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {spellError && <p className="ui-field-error" role="alert"><span aria-hidden="true">✕</span> {spellError}</p>}
                {canEdit && cantripMax != null && (
                    <p className="magic-cantrip-count" role="status">
                        Заговоров {cantripCount} из {cantripMax}{atLimit && '. Чтобы взять другой, уберите один из листа.'}
                    </p>
                )}
                {canEdit && !atLimit && (
                    <div className="magic-add">
                        <select className="sheet-input" aria-label="Заговор" value={cantripChoice} onChange={(e) => setCantripChoice(e.target.value)}>
                            <option value="">— Выбрать заговор —</option>
                            {cantripOptions.map((s) => <option key={s.id} value={s.id}>{spellName(s)}</option>)}
                        </select>
                        <Button variant="secondary" disabled={!cantripChoice} onClick={() => { addCantrip(cantripChoice); setCantripChoice('') }}>+ Добавить заговор</Button>
                    </div>
                )}
            </SheetSection>

            {removing && (
                <Modal
                    title={removing.level === 0 ? 'Убрать заговор' : 'Убрать заклинание'}
                    onClose={() => setRemoving(null)}
                    actions={<>
                        <Button variant="ghost" onClick={() => setRemoving(null)}>Отмена</Button>
                        <Button variant="danger" onClick={confirmRemove}>Убрать</Button>
                    </>}
                >
                    <p>
                        {removing.level === 0
                            ? `Убрать заговор «${spellName({ ...byId[removing.spellId], ...removing })}» из листа?`
                            : `Убрать заклинание «${spellName({ ...byId[removing.spellId], ...removing })}» из листа? Тема снова откроется на столе исследований.`}
                    </p>
                    {removing.level === 0 && !isGm && <p className="sheet-prose">Вместо него можно будет выбрать другой заговор.</p>}
                </Modal>
            )}
        </div>
    )
}
