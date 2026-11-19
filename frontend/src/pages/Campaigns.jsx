import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import api from '../api/axios'
import { Button, EmptyState, Loader, PageHeader } from '../components/ui'
import CampaignForm from '../components/campaign/CampaignForm'
import { campaignRules, rulesText } from '../lib/dnd-rules'

// «Реестр кампаний». The GM opens campaigns and sets their character
// creation rules; everyone sees the rules on the card.
export default function Campaigns() {
    const { isGm } = useAuth()
    const [campaigns, setCampaigns] = useState(null)
    const [error, setError] = useState('')
    const [creating, setCreating] = useState(false)
    const [editing, setEditing] = useState(null) // campaign id

    const load = () => api.get('/api/campaigns')
        .then((res) => setCampaigns(Array.isArray(res.data) ? res.data : []))
        .catch(() => { setCampaigns([]); setError('Не удалось достать реестр. Повторите.') })
    useEffect(() => { load() }, [])

    const create = async (body) => {
        await api.post('/api/campaigns', body)
        setCreating(false)
        load()
    }
    const update = async (id, body) => {
        await api.put(`/api/campaigns/${id}`, body)
        setEditing(null)
        load()
    }

    return (
        <div className="parchment-page">
            <PageHeader title="Реестр кампаний"
                actions={isGm && !creating && <Button onClick={() => setCreating(true)}>Открыть кампанию</Button>} />

            <div className="campaigns-list">
                {creating && (
                    <div className="tome-panel campaign-form-panel">
                        <CampaignForm onSave={create} onCancel={() => setCreating(false)} />
                    </div>
                )}
                {error && <p className="ui-field-error" role="alert"><span aria-hidden="true">✕</span> {error}</p>}
                {!campaigns ? <Loader /> : campaigns.length === 0 ? (
                    <EmptyState>Кампаний пока нет.{isGm ? ' Откройте первую.' : ' ГМ откроет их здесь.'}</EmptyState>
                ) : campaigns.map((c) => (
                    editing === c.id ? (
                        <div key={c.id} className="tome-panel campaign-form-panel">
                            <CampaignForm campaign={c} onSave={(body) => update(c.id, body)} onCancel={() => setEditing(null)} />
                        </div>
                    ) : (
                        <div key={c.id} className="campaign-card">
                            <div className="campaign-card-left">
                                <h2 className="campaign-name">{c.name}</h2>
                                {c.description && <p className="campaign-desc">{c.description}</p>}
                                <span className="campaign-owner">Правила кампании: {rulesText(campaignRules(c))}</span>
                            </div>
                            <div className="campaign-card-actions">
                                {isGm && <Button variant="secondary" onClick={() => setEditing(c.id)}>Правила</Button>}
                                <Button to={`/campaigns/${c.id}`}>Открыть</Button>
                            </div>
                        </div>
                    )
                ))}
            </div>
        </div>
    )
}
