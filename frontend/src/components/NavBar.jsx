import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useLang } from '../context/LangContext'
import Logo from './brand/Logo'
import MimicChip from './chest/MimicChip'
import { totalSealed, useSealedCounts } from '../lib/chest'
import { myCharacterLink, useMyCharacters } from '../lib/myCharacter'

// Sunny office header, shown on every page. Always the night palette
// (data-theme="night"), whatever theme the page below uses.
//
// Only the main things stay in sight: Приёмная · Мой персонаж · Мир, and
// «Ещё ▾» with the rest (Сундучок, Сны, Календарь, Кампании, Объявления);
// the GM also gets «Пульт ГМ». The chest badge (sealed parcels) sits on
// «Ещё» and on «Сундучок» inside it.
//
// Widths (index.css, .hall-nav):
//   1024px and up - one line; the user's name opens a profile menu;
//   below 1024px  - the three main links on a row of their own and a
//                   hamburger with everything else.
export default function NavBar() {
    const { user, logout, isGm } = useAuth()
    const { t } = useLang()
    const { pathname } = useLocation()
    const [menuOpen, setMenuOpen] = useState(false)
    const [popup, setPopup] = useState(null) // 'more' | 'profile' | null
    const ref = useRef(null)
    const sealed = totalSealed(useSealedCounts(!!user))
    // Asked again on the reception and the characters pages (a new one may appear).
    const mine = useMyCharacters(user, pathname === '/' || pathname.startsWith('/characters') ? pathname : 'elsewhere')
    const close = () => { setMenuOpen(false); setPopup(null) }
    const linkClass = ({ isActive }) => `hall-nav-link${isActive ? ' active' : ''}`

    // Popups close on a click elsewhere or on Escape.
    useEffect(() => {
        if (!popup) return
        const onClick = (e) => { if (!ref.current?.contains(e.target)) setPopup(null) }
        const onKey = (e) => { if (e.key === 'Escape') setPopup(null) }
        document.addEventListener('mousedown', onClick)
        document.addEventListener('keydown', onKey)
        return () => {
            document.removeEventListener('mousedown', onClick)
            document.removeEventListener('keydown', onKey)
        }
    }, [popup])

    const toggle = (name) => setPopup((p) => (p === name ? null : name))
    const badge = sealed > 0 && (
        <>
            <span className="hall-nav-badge" aria-hidden="true">{sealed}</span>
            <span className="visually-hidden">, запечатанных посылок: {sealed}</span>
        </>
    )

    // «Ещё»: a popup on wide screens, plain links in the hamburger.
    const more = (itemClass, role) => (
        <>
            <NavLink role={role} to="/chest" className={`${itemClass} hall-nav-chest`} onClick={close}>
                <MimicChip count={sealed} size={22} /> {t('navChest')}
            </NavLink>
            <NavLink role={role} to="/dreams" className={itemClass} onClick={close}>{t('navDreams')}</NavLink>
            <NavLink role={role} to="/calendar" className={itemClass} onClick={close}>{t('navCalendar')}</NavLink>
            <NavLink role={role} to="/campaigns" className={itemClass} onClick={close}>{t('navCampaigns')}</NavLink>
            <NavLink role={role} to="/announcements" className={itemClass} onClick={close}>{t('navAnnouncements')}</NavLink>
        </>
    )

    return (
        <nav className="hall-nav" data-theme="night" aria-label="Основная навигация" ref={ref}>
            <div className="hall-nav-top">
                <NavLink to="/" className="hall-nav-brand" onClick={close} aria-label="Санни инкорпорейтед, на главную">
                    <Logo variant="full" size={40} />
                </NavLink>
                <button type="button" className="hall-nav-toggle" onClick={() => setMenuOpen((v) => !v)}
                    aria-label={sealed > 0 ? `${t('navToggleMenu')}, запечатанных посылок: ${sealed}` : t('navToggleMenu')} aria-expanded={menuOpen}>
                    <span /><span /><span />
                    {sealed > 0 && <i className="hall-nav-toggle-dot" aria-hidden="true" />}
                </button>
            </div>

            <div className="hall-nav-links">
                <NavLink to="/" end className={linkClass} onClick={close}>{t('navHome')}</NavLink>
                {user ? (
                    <>
                        <NavLink to={myCharacterLink(mine)} className={() => linkClass({ isActive: pathname.startsWith('/characters') })} onClick={close}>
                            Мой персонаж
                        </NavLink>
                        <NavLink to="/world" className={linkClass} onClick={close}>{t('navWorld')}</NavLink>
                        <div className="hall-nav-more">
                            <button type="button" className="hall-nav-link hall-nav-menu-btn" aria-haspopup="true" aria-expanded={popup === 'more'}
                                onClick={() => toggle('more')}>{t('navMore')} {badge} <span aria-hidden="true">▾</span></button>
                            {popup === 'more' && (
                                <div className="hall-nav-popup" role="menu">{more('hall-nav-popup-item', 'menuitem')}</div>
                            )}
                        </div>
                        {isGm && <NavLink to="/gm" className={(a) => `${linkClass(a)} hall-nav-gm`} onClick={close}>{t('navAdmin')}</NavLink>}
                    </>
                ) : (
                    <NavLink to="/announcements" className={linkClass} onClick={close}>{t('navAnnouncements')}</NavLink>
                )}
            </div>

            {user && (
                <div className={`hall-nav-drawer${menuOpen ? ' open' : ''}`}>
                    {more('hall-nav-link', undefined)}
                    {isGm && <NavLink to="/gm" className={linkClass} onClick={close}>{t('navAdmin')}</NavLink>}
                </div>
            )}

            <div className={`hall-nav-right${menuOpen ? ' open' : ''}`}>
                {user ? (
                    <div className="hall-nav-profile">
                        <button type="button" className="hall-nav-user hall-nav-menu-btn" aria-haspopup="true" aria-expanded={popup === 'profile'}
                            onClick={() => toggle('profile')}>{user.username} <span aria-hidden="true">▾</span></button>
                        <div className={`hall-nav-popup hall-nav-profile-menu${popup === 'profile' ? ' is-open' : ''}`} role="menu">
                            <NavLink role="menuitem" to="/account" className="hall-nav-popup-item" onClick={close}>{t('navAccount')}</NavLink>
                            <button role="menuitem" type="button" className="hall-nav-popup-item" onClick={() => { close(); logout() }}>{t('navLogout')}</button>
                        </div>
                    </div>
                ) : (
                    <NavLink to="/login" className="hall-nav-btn" onClick={close}>{t('navLogin')}</NavLink>
                )}
            </div>
        </nav>
    )
}
