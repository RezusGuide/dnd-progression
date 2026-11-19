import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import api from '../api/axios'
import Logo from '../components/brand/Logo'
import { Button, Dossier, EmptyState, Hint, Loader, Modal, PageHeader, SteamBackground } from '../components/ui'
import { className, formatDateTime, raceName } from '../constants/dnd-ru'
import { isNonCaster } from '../constants/casterClasses'
import MimicChip from '../components/chest/MimicChip'
import { totalSealed, useSealedCounts } from '../lib/chest'
import { useMyAvailability } from '../lib/calendar'
import { SessionCard } from './calendar/SessionsTab'
import '../styles/calendar.css'
import { formatDate, useWorldIndex } from '../lib/world'
import '../styles/world.css'
import RequestList from '../components/RequestList'
import CheckAgain from '../components/errors/CheckAgain'
import { ERROR_COPY } from '../components/errors/errorCopy'
import { checkHealth } from '../lib/health'

// Приёмная. Guests get the public pitch; players get three blocks (their
// file, the next session, the latest notices); the GM gets the full desk.
// Texts: docs/zlatopryady/copy.md.
export default function Home() {
    const { user, isGm } = useAuth()
    if (!user) return <GuestReception />
    return isGm ? <StaffReception user={user} /> : <PlayerReception user={user} />
}

// Guests: the pitch and the sign-in button. When the backend (the GM's
// PC) is off, the button gives way to «Контора закрыта».
function GuestReception() {
    const [open, setOpen] = useState(null) // null while asking
    useEffect(() => { checkHealth().then(setOpen) }, [])
    const closed = ERROR_COPY.closed
    return (
        <main className="reception-guest">
            <SteamBackground />
            <div className="reception-guest-content">
                <p className="reception-kicker">Санни инкорпорейтед</p>
                <Logo variant="full" size={120} />
                <p className="reception-lore">
                    Крупнейший работодатель для искателей на людском континенте. Когда-то нас звали Хранителями рассвета,
                    и это название никому не нравилось. Сегодня мы отправляем сотрудников в сны IO: в миры со своим
                    сюжетом, которые нужно зачистить. Всё неживое, что удалось вынести, сдаётся по описи.
                </p>
                {open === false ? (
                    <div className="reception-closed" role="status">
                        <p className="reception-closed-title">{closed.title}</p>
                        <p>{closed.text}</p>
                        <CheckAgain onOpen={() => setOpen(true)} />
                    </div>
                ) : (
                    <Button to="/login">Предъявить пропуск</Button>
                )}
            </div>
        </main>
    )
}

// The GM: files, quick actions, the request queue, the archive, notices.
function StaffReception({ user }) {
    const { isGm } = useAuth()
    const navigate = useNavigate()
    const [characters, setCharacters] = useState(null)
    const [news, setNews] = useState(null)
    // Players: their own requests. GM: the open queue (count only).
    const [requests, setRequests] = useState(null)
    const [picking, setPicking] = useState(false)
    const world = useWorldIndex()
    // «Новое в архиве»: the three most recently opened articles.
    const fresh = (world || []).filter((a) => a.status === 'OPEN' && a.revealedAt)
        .sort((a, b) => b.revealedAt.localeCompare(a.revealedAt)).slice(0, 3)

    useEffect(() => {
        api.get('/api/characters')
            .then((res) => setCharacters(Array.isArray(res.data) ? res.data : []))
            .catch(() => setCharacters([]))
        api.get(isGm ? '/api/admin/requests?status=PENDING' : '/api/requests/mine')
            .then((res) => setRequests(Array.isArray(res.data) ? res.data : []))
            .catch(() => setRequests([]))
        api.get('/api/announcements')
            .then((res) => {
                const list = Array.isArray(res.data) ? [...res.data] : []
                list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
                setNews(list.slice(0, 3))
            })
            .catch(() => setNews([]))
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const sealed = totalSealed(useSealedCounts(true))
    const availability = useMyAvailability()
    const [nextSession, setNextSession] = useState(undefined) // undefined while loading, null when none
    useEffect(() => {
        api.get('/api/sessions', { params: { upcoming: true } })
            .then((res) => setNextSession(res.data[0] || null))
            .catch(() => setNextSession(null))
    }, [])
    const mine = (characters || []).filter((c) => c.ownerId === user.userId || c.ownerId == null)
    const casters = mine.filter((c) => !isNonCaster(c.characterClass))

    const openSheet = () => {
        if (mine.length === 1) navigate(`/characters/${mine[0].id}`)
        else navigate('/characters')
    }
    const openResearch = () => {
        if (mine.length === 1 && casters.length === 1) navigate(`/characters/${casters[0].id}/research`)
        else setPicking(true)
    }

    return (
        <div className="parchment-page">
            <PageHeader
                title="Приёмная"
                subtitle={`Добрый день, ${user.username}. Ваши дела на сегодня.`}
                actions={isGm && <Button variant="secondary" to="/gm">Пульт ГМ</Button>}
            />

            <div className="reception">
                {characters && mine.length === 0 && (
                    <Hint id="reception-first-dossier">Начните с личного дела. Без него в сны не пускают.</Hint>
                )}

                {!availability.loading && availability.profile && !availability.profile.exists && (
                    <Hint id="reception-availability">Отметьте своё свободное время, чтобы ГМ мог подобрать сессию. <Link to="/calendar?tab=time" className="reception-link">График присутствия →</Link></Hint>
                )}

                {nextSession && (
                    <section>
                        <div className="reception-row">
                            <h2 className="reception-section-title">Ближайшая сессия</h2>
                            <Link to="/calendar?tab=sessions" className="reception-link">Все сессии →</Link>
                        </div>
                        <Dossier className="reception-session"><SessionCard session={nextSession} zone={availability.zone} big /></Dossier>
                    </section>
                )}

                <section>
                    <h2 className="reception-section-title">Быстрые действия</h2>
                    <div className="reception-actions">
                        <Button to="/characters/new">Завести личное дело</Button>
                        <Button variant="secondary" onClick={openSheet} disabled={!characters || mine.length === 0}>Мой лист</Button>
                        <Button variant="secondary" onClick={openResearch} disabled={!characters || casters.length === 0}>Исследования</Button>
                        <Button variant="secondary" to="/chest" className="reception-chest-btn" disabled={!characters || mine.length === 0}>
                            <MimicChip count={sealed} size={24} /> Сундучок
                        </Button>
                    </div>
                </section>

                <section>
                    <h2 className="reception-section-title">Личные дела</h2>
                    {!characters && <Loader />}
                    {characters && mine.length === 0 && (
                        <EmptyState action={<Button to="/characters/new">Завести личное дело</Button>}>
                            Личного дела пока нет.
                        </EmptyState>
                    )}
                    {mine.length > 0 && (
                        <div className="reception-cards">
                            {mine.map((c) => (
                                <Link key={c.id} to={`/characters/${c.id}`} className="reception-card">
                                    <Dossier caseNo={c.id}>
                                        <p className="reception-card-name">{c.name}</p>
                                        <p className="reception-card-meta">
                                            {[className(c.characterClass), raceName(c.race)].filter(Boolean).join(', ') || '—'} · {c.level} уровень
                                        </p>
                                    </Dossier>
                                </Link>
                            ))}
                        </div>
                    )}
                </section>

                {isGm ? (
                    requests && (
                        <section>
                            <h2 className="reception-section-title">Заявки</h2>
                            <p>
                                Ждут решения: <strong>{requests.length}</strong>.{' '}
                                <Link to="/gm" className="reception-link">Открыть во «Входящих» →</Link>
                            </p>
                        </section>
                    )
                ) : (
                    requests && requests.length > 0 && (
                        <section>
                            <h2 className="reception-section-title">Мои заявки</h2>
                            <RequestList requests={[
                                ...requests.filter((r) => r.status === 'PENDING'),
                                ...requests.filter((r) => r.status !== 'PENDING').slice(0, 3),
                            ]} />
                        </section>
                    )
                )}

                {fresh.length > 0 && (
                    <section>
                        <div className="reception-row">
                            <h2 className="reception-section-title">Новое в архиве</h2>
                            <Link to="/world" className="reception-link">Весь архив →</Link>
                        </div>
                        <div className="reception-news">
                            {fresh.map((a) => (
                                <Link key={a.slug} to={`/world/${a.slug}`} className="reception-news-item reception-archive-item">
                                    <p className="reception-news-title">{a.title}</p>
                                    {a.teaser && <p className="reception-archive-teaser">{a.teaser}</p>}
                                    <p className="reception-news-date">Открыто {formatDate(a.revealedAt)}</p>
                                </Link>
                            ))}
                        </div>
                    </section>
                )}

                <section>
                    <div className="reception-row">
                        <h2 className="reception-section-title">Свежие объявления</h2>
                        <Link to="/announcements" className="reception-link">Вся доска →</Link>
                    </div>
                    {!news && <Loader />}
                    {news && news.length === 0 && <p className="tome-empty">Объявлений нет. Секретарша проверит позже.</p>}
                    {news && news.length > 0 && (
                        <div className="reception-news">
                            {news.map((n) => (
                                <div key={n.id} className="reception-news-item">
                                    <p className="reception-news-title">{n.title}</p>
                                    <p className="reception-news-date">{formatDateTime(n.createdAt)}</p>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </div>

            {picking && (
                <Modal title="Чьё исследование?" onClose={() => setPicking(false)} actions={<Button variant="ghost" onClick={() => setPicking(false)}>Отмена</Button>}>
                    <ul className="ui-pick-list">
                        {casters.map((c) => (
                            <li key={c.id}>
                                <Button variant="secondary" to={`/characters/${c.id}/research`} style={{ width: '100%' }}>
                                    {c.name} · {className(c.characterClass)}
                                </Button>
                            </li>
                        ))}
                    </ul>
                </Modal>
            )}
        </div>
    )
}

// Players: only what matters today. Their own file (big, «Открыть лист»),
// the next session and the two latest notices. Everything else waits under
// «Ещё на сегодня ▾».
function PlayerReception({ user }) {
    const navigate = useNavigate()
    const [characters, setCharacters] = useState(null)
    const [news, setNews] = useState(null)
    const [requests, setRequests] = useState(null)
    const [picking, setPicking] = useState(false)
    const [nextSession, setNextSession] = useState(undefined) // undefined while loading, null when none
    const availability = useMyAvailability()
    const sealed = totalSealed(useSealedCounts(true))
    const world = useWorldIndex()
    const fresh = (world || []).filter((a) => a.status === 'OPEN' && a.revealedAt)
        .sort((a, b) => b.revealedAt.localeCompare(a.revealedAt)).slice(0, 3)

    useEffect(() => {
        api.get('/api/characters')
            .then((res) => setCharacters(Array.isArray(res.data) ? res.data : []))
            .catch(() => setCharacters([]))
        api.get('/api/requests/mine')
            .then((res) => setRequests(Array.isArray(res.data) ? res.data : []))
            .catch(() => setRequests([]))
        api.get('/api/announcements')
            .then((res) => {
                const list = Array.isArray(res.data) ? [...res.data] : []
                list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
                setNews(list.slice(0, 2))
            })
            .catch(() => setNews([]))
        api.get('/api/sessions', { params: { upcoming: true } })
            .then((res) => setNextSession(res.data[0] || null))
            .catch(() => setNextSession(null))
    }, [])

    const mine = (characters || []).filter((c) => c.ownerId === user.userId || c.ownerId == null)
    const casters = mine.filter((c) => !isNonCaster(c.characterClass))
    const openResearch = () => {
        if (casters.length === 1) navigate(`/characters/${casters[0].id}/research`)
        else setPicking(true)
    }
    const pending = (requests || []).filter((r) => r.status === 'PENDING')

    return (
        <div className="parchment-page">
            <PageHeader title="Приёмная" subtitle={`Добрый день, ${user.username}.`} />

            <div className="reception">
                <section aria-labelledby="rc-mine">
                    <h2 id="rc-mine" className="reception-section-title">{mine.length > 1 ? 'Мои сотрудники' : 'Мой сотрудник'}</h2>
                    {!characters && <Loader />}
                    {characters && mine.length === 0 && (
                        <Dossier className="reception-hero">
                            <p className="reception-hero-name">Личного дела пока нет</p>
                            <p className="reception-card-meta">Без него в сны не пускают.</p>
                            <div className="reception-hero-actions"><Button to="/characters/new">Завести личное дело</Button></div>
                        </Dossier>
                    )}
                    {mine.map((c) => (
                        <Dossier key={c.id} caseNo={c.id} className="reception-hero">
                            <p className="reception-hero-name">{c.name}</p>
                            <p className="reception-card-meta">
                                {[className(c.characterClass), raceName(c.race)].filter(Boolean).join(', ') || '—'} · {c.level} уровень
                                {c.approvalStatus === 'PENDING' && ' · на рассмотрении у ГМа'}
                            </p>
                            <div className="reception-hero-actions"><Button to={`/characters/${c.id}`}>Открыть лист</Button></div>
                        </Dossier>
                    ))}
                </section>

                <section aria-labelledby="rc-session">
                    <div className="reception-row">
                        <h2 id="rc-session" className="reception-section-title">Ближайшая сессия</h2>
                        <Link to="/calendar?tab=sessions" className="reception-link">Календарь →</Link>
                    </div>
                    {nextSession === undefined && <Loader />}
                    {nextSession === null && <p className="tome-empty">Сессия пока не назначена. ГМ сообщит, когда подберёт время.</p>}
                    {nextSession && <Dossier className="reception-session"><SessionCard session={nextSession} zone={availability.zone} big /></Dossier>}
                </section>

                <section aria-labelledby="rc-news">
                    <div className="reception-row">
                        <h2 id="rc-news" className="reception-section-title">Объявления</h2>
                        <Link to="/announcements" className="reception-link">Вся доска →</Link>
                    </div>
                    {!news && <Loader />}
                    {news && news.length === 0 && <p className="tome-empty">Объявлений нет. Секретарша проверит позже.</p>}
                    {news && news.length > 0 && (
                        <div className="reception-news">
                            {news.map((n) => (
                                <div key={n.id} className="reception-news-item">
                                    <p className="reception-news-title">{n.title}</p>
                                    <p className="reception-news-date">{formatDateTime(n.createdAt)}</p>
                                </div>
                            ))}
                        </div>
                    )}
                </section>

                <details className="reception-more">
                    <summary className="reception-more-summary">
                        Ещё на сегодня
                        {pending.length > 0 && <span className="reception-more-count"> · заявок на рассмотрении: {pending.length}</span>}
                        {sealed > 0 && <span className="reception-more-count"> · посылок: {sealed}</span>}
                    </summary>
                    <div className="reception-more-body">
                        {!availability.loading && availability.profile && !availability.profile.exists && (
                            <Hint id="reception-availability">
                                Отметьте своё свободное время, чтобы ГМ мог подобрать сессию.{' '}
                                <Link to="/calendar?tab=time" className="reception-link">График присутствия →</Link>
                            </Hint>
                        )}
                        <div className="reception-actions">
                            <Button variant="secondary" to="/characters/new">Завести ещё одно дело</Button>
                            <Button variant="secondary" onClick={openResearch} disabled={casters.length === 0}>Исследования</Button>
                            <Button variant="secondary" to="/chest" className="reception-chest-btn">
                                <MimicChip count={sealed} size={24} /> Сундучок
                            </Button>
                        </div>
                        {requests && requests.length > 0 && (
                            <section>
                                <h3 className="reception-section-title">Мои заявки</h3>
                                <RequestList requests={[...pending, ...requests.filter((r) => r.status !== 'PENDING').slice(0, 3)]} />
                            </section>
                        )}
                        {fresh.length > 0 && (
                            <section>
                                <div className="reception-row">
                                    <h3 className="reception-section-title">Новое в архиве</h3>
                                    <Link to="/world" className="reception-link">Весь архив →</Link>
                                </div>
                                <div className="reception-news">
                                    {fresh.map((a) => (
                                        <Link key={a.slug} to={`/world/${a.slug}`} className="reception-news-item reception-archive-item">
                                            <p className="reception-news-title">{a.title}</p>
                                            {a.teaser && <p className="reception-archive-teaser">{a.teaser}</p>}
                                            <p className="reception-news-date">Открыто {formatDate(a.revealedAt)}</p>
                                        </Link>
                                    ))}
                                </div>
                            </section>
                        )}
                    </div>
                </details>
            </div>

            {picking && (
                <Modal title="Чьё исследование?" onClose={() => setPicking(false)} actions={<Button variant="ghost" onClick={() => setPicking(false)}>Отмена</Button>}>
                    <ul className="ui-pick-list">
                        {casters.map((c) => (
                            <li key={c.id}>
                                <Button variant="secondary" to={`/characters/${c.id}/research`} style={{ width: '100%' }}>
                                    {c.name} · {className(c.characterClass)}
                                </Button>
                            </li>
                        ))}
                    </ul>
                </Modal>
            )}
        </div>
    )
}
