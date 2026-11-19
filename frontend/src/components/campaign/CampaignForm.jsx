import { useState } from 'react'
import { Button, Dossier, Field } from '../ui'
import { ABILITY_METHODS, DEFAULT_CAMPAIGN_RULES, campaignRules, pointCost, rulesText } from '../../lib/dnd-rules'

const METHOD_LABEL = { POINT_BUY: 'Покупка очков', STANDARD_ARRAY: 'Стандартный набор (15, 14, 13, 12, 10, 8)', ROLL: 'Броски 4к6' }

function toForm(campaign) {
    const r = campaign ? campaignRules(campaign) : DEFAULT_CAMPAIGN_RULES
    return {
        name: campaign?.name || '',
        description: campaign?.description || '',
        base: r.base,
        pool: r.pool,
        maxBought: r.maxBought,
        limitFinal: r.maxFinal != null,
        maxFinal: r.maxFinal ?? 15,
        methods: [...r.methods],
        racialBonuses: r.racialBonuses,
    }
}

/** The body for POST /api/campaigns and PUT /api/campaigns/{id}. */
function campaignBody(form) {
    return {
        name: form.name.trim(),
        description: form.description,
        abilityBase: Number(form.base),
        abilityPointPool: Number(form.pool),
        abilityMaxBought: Number(form.maxBought),
        abilityMaxFinal: form.limitFinal ? Number(form.maxFinal) : null,
        abilityMethods: ABILITY_METHODS.filter((m) => form.methods.includes(m)),
        racialBonuses: form.racialBonuses,
    }
}

// GM form of a campaign: name, description and «Правила создания
// персонажей». Changing the rules never touches characters already made.
export default function CampaignForm({ campaign = null, onSave, onCancel }) {
    const [form, setForm] = useState(() => toForm(campaign))
    const [error, setError] = useState('')
    const [saving, setSaving] = useState(false)
    const set = (patch) => setForm((f) => ({ ...f, ...patch }))
    const toggleMethod = (m) => set({ methods: form.methods.includes(m) ? form.methods.filter((x) => x !== m) : [...form.methods, m] })

    const rules = { base: Number(form.base), pool: Number(form.pool), maxBought: Number(form.maxBought), maxFinal: form.limitFinal ? Number(form.maxFinal) : null }
    const fullCost = pointCost(rules.maxBought, rules.base, rules.maxBought)

    const submit = async (e) => {
        e.preventDefault()
        if (!form.name.trim()) { setError('Укажите название кампании.'); return }
        if (form.methods.length === 0) { setError('Отметьте хотя бы один способ распределения.'); return }
        setSaving(true)
        setError('')
        try {
            await onSave(campaignBody(form))
        } catch (err) {
            setError(err.response?.data?.message || 'Не удалось сохранить кампанию. Повторите.')
        } finally {
            setSaving(false)
        }
    }

    return (
        <form className="campaign-form" onSubmit={submit}>
            <Field label="Название" value={form.name} onChange={(e) => set({ name: e.target.value })} required />
            <Field label="Описание" as="textarea" rows={2} value={form.description} onChange={(e) => set({ description: e.target.value })} />

            <Dossier tab="Правила создания персонажей" className="campaign-rules">
                <p className="campaign-help">Действуют на новых персонажей этой кампании. Уже заведённые дела не меняются.</p>
                <div className="campaign-rules-grid">
                    <Field label="База" type="number" min={3} max={15} value={form.base}
                        hint="С этого значения начинается каждая характеристика."
                        onChange={(e) => set({ base: e.target.value })} />
                    <Field label="Очков на покупку" type="number" min={0} max={60} value={form.pool}
                        hint="До 13 шаг стоит 1 очко, с 14 и выше 2."
                        onChange={(e) => set({ pool: e.target.value })} />
                    <Field label="Купить можно до" type="number" min={3} max={20} value={form.maxBought}
                        hint={fullCost != null ? `Одна характеристика до ${rules.maxBought} стоит ${fullCost} очков.` : 'Не ниже базы.'}
                        onChange={(e) => set({ maxBought: e.target.value })} />
                    <div className="ui-field">
                        <label className="campaign-check">
                            <input type="checkbox" checked={form.limitFinal} onChange={(e) => set({ limitFinal: e.target.checked })} />
                            <span>Максимум с бонусами расы</span>
                        </label>
                        {form.limitFinal && (
                            <input className="ui-field-control" type="number" min={3} max={30} aria-label="Максимум с бонусами расы"
                                value={form.maxFinal} onChange={(e) => set({ maxFinal: e.target.value })} />
                        )}
                        <p className="ui-field-hint">{form.limitFinal ? 'Бонус расы сверх максимума срезается.' : 'Без ограничения.'}</p>
                    </div>
                </div>
                <fieldset className="campaign-methods">
                    <legend className="sheet-label">Способы распределения</legend>
                    {ABILITY_METHODS.map((m) => (
                        <label key={m} className="campaign-check">
                            <input type="checkbox" checked={form.methods.includes(m)} onChange={() => toggleMethod(m)} />
                            <span>{METHOD_LABEL[m]}</span>
                        </label>
                    ))}
                </fieldset>
                <label className="campaign-check">
                    <input type="checkbox" checked={form.racialBonuses} onChange={(e) => set({ racialBonuses: e.target.checked })} />
                    <span>Бонусы расы к характеристикам</span>
                </label>
                <p className="campaign-help" role="status">Игроки увидят: «Правила кампании: {rulesText(rules)}».</p>
            </Dossier>

            {error && <p className="ui-field-error" role="alert"><span aria-hidden="true">✕</span> {error}</p>}
            <div className="tome-btn-row">
                {onCancel && <Button variant="ghost" onClick={onCancel}>Отмена</Button>}
                <Button type="submit" disabled={saving}>{campaign ? 'Сохранить' : 'Открыть кампанию'}</Button>
            </div>
        </form>
    )
}
