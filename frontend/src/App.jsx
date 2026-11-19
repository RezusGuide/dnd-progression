import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { LangProvider } from './context/LangContext'
import ErrorBoundary from './components/ErrorBoundary'
import NavBar from './components/NavBar'
import Home from './pages/Home'
import ErrorScreen from './components/errors/ErrorScreen'
import ErrorBanner from './components/errors/ErrorBanner'
import Announcements from './pages/Announcements'
import Account from './pages/Account'
import Login from './pages/Login'
import Characters from './pages/Characters'
import Campaigns from './pages/Campaigns'
import CampaignView from './pages/CampaignView'
import { Loader } from './components/ui'
import { safeNext } from './api/session'

// The big screens load on first visit, so the first page stays light.
const ErrorGallery = lazy(() => import('./pages/ErrorGallery'))
const Admin = lazy(() => import('./pages/Admin'))
const SheetPage = lazy(() => import('./pages/sheet/SheetPage'))
const CreateWizard = lazy(() => import('./pages/wizard/CreateWizard'))
const ResearchPage = lazy(() => import('./pages/research/ResearchPage'))
const CombinePage = lazy(() => import('./pages/research/CombinePage'))
const ChestPage = lazy(() => import('./pages/chest/ChestPage'))
const CalendarPage = lazy(() => import('./pages/calendar/CalendarPage'))
const PollPage = lazy(() => import('./pages/calendar/PollPage'))
const WorldPage = lazy(() => import('./pages/world/WorldPage'))
const ArticlePage = lazy(() => import('./pages/world/ArticlePage'))
const DreamsPage = lazy(() => import('./pages/dreams/DreamsPage'))
const DreamPage = lazy(() => import('./pages/dreams/DreamPage'))
const GmConsole = lazy(() => import('./pages/gm/GmConsole'))
const Inbox = lazy(() => import('./pages/gm/Inbox'))
const Staff = lazy(() => import('./pages/gm/Staff'))
const AdminGrants = lazy(() => import('./pages/admin/AdminGrants'))
const Accounts = lazy(() => import('./pages/gm/Accounts'))
const AdminOptions = lazy(() => import('./pages/admin/AdminOptions'))
const AdminWorld = lazy(() => import('./pages/admin/AdminWorld'))
const AdminDreams = lazy(() => import('./pages/admin/AdminDreams'))
const AdminChest = lazy(() => import('./pages/admin/AdminChest'))
const GmCalendar = lazy(() => import('./pages/gm/GmCalendar'))
const Cheatsheet = lazy(() => import('./pages/gm/Cheatsheet'))
const Journal = lazy(() => import('./pages/gm/Journal'))

// Guests go to the Проходная, which sends them back here after signing in.
// The gate: signed-in visitors go on to where they were heading (the page
// that bounced them, or ?next= after «Пропуск просрочен»), else home.
function LoginGate() {
    const { user } = useAuth()
    const location = useLocation()
    if (!user) return <Login />
    const from = location.state?.from?.pathname
        ? `${location.state.from.pathname}${location.state.from.search || ''}`
        : safeNext(new URLSearchParams(location.search).get('next'))
    return <Navigate to={from} replace />
}

function ProtectedRoute({ children }) {
    const { user } = useAuth()
    const location = useLocation()
    return user ? children : <Navigate to="/login" state={{ from: location }} replace />
}

function AppRoutes() {
    return (
        <Suspense fallback={<div className="parchment-page"><Loader /></div>}>
        <Routes>
            <Route path="/" element={<Home />} />
            {/* Public/no-login-required: D&D and Announcements. Real
                enforcement lives in SecurityConfig - these pages just show
                read-only UI to anyone not signed in. */}
            <Route path="/announcements" element={<Announcements />} />
            <Route path="/characters" element={<Characters />} />
            <Route path="/characters/new" element={<ProtectedRoute><CreateWizard /></ProtectedRoute>} />
            <Route path="/characters/:id" element={<SheetPage />} />
            <Route path="/characters/:characterId/research" element={<ProtectedRoute><ResearchPage /></ProtectedRoute>} />
            <Route path="/characters/:characterId/craft" element={<ProtectedRoute><CombinePage /></ProtectedRoute>} />
            <Route path="/characters/:characterId/chest" element={<ProtectedRoute><ChestPage /></ProtectedRoute>} />
            <Route path="/chest" element={<ProtectedRoute><ChestPage /></ProtectedRoute>} />
            <Route path="/calendar" element={<ProtectedRoute><CalendarPage /></ProtectedRoute>} />
            <Route path="/calendar/polls/:pollId" element={<ProtectedRoute><PollPage /></ProtectedRoute>} />
            <Route path="/world" element={<ProtectedRoute><WorldPage /></ProtectedRoute>} />
            <Route path="/world/:slug" element={<ProtectedRoute><ArticlePage /></ProtectedRoute>} />
            <Route path="/dreams" element={<ProtectedRoute><DreamsPage /></ProtectedRoute>} />
            <Route path="/dreams/:dreamId" element={<ProtectedRoute><DreamPage /></ProtectedRoute>} />
            <Route path="/campaigns" element={<Campaigns />} />
            <Route path="/campaigns/:id" element={<CampaignView />} />

            {/* Пульт ГМ. /admin only redirects here, or offers the first-time
                setup at /admin?setup=1. */}
            <Route path="/admin" element={<ProtectedRoute><Admin /></ProtectedRoute>} />
            <Route path="/gm" element={<ProtectedRoute><GmConsole /></ProtectedRoute>}>
                <Route index element={<Inbox />} />
                <Route path="characters" element={<Staff />} />
                <Route path="grants" element={<AdminGrants />} />
                <Route path="accounts" element={<Accounts />} />
                <Route path="options" element={<AdminOptions />} />
                <Route path="world" element={<AdminWorld />} />
                <Route path="dreams" element={<AdminDreams />} />
                <Route path="chest" element={<AdminChest />} />
                <Route path="calendar" element={<GmCalendar />} />
                <Route path="cheatsheet" element={<Cheatsheet />} />
                <Route path="journal" element={<Journal />} />
            </Route>
            <Route path="/account" element={<ProtectedRoute><Account /></ProtectedRoute>} />

            {/* No self-registration anymore - you create every account
                yourself from /gm/accounts and hand out the login directly, so
                there's no public sign-up page to route to. */}
            <Route path="/login" element={<LoginGate />} />

            {import.meta.env.DEV && <Route path="/__errors" element={<ErrorGallery />} />}

            <Route path="*" element={<ErrorScreen code={404} />} />
        </Routes>
        </Suspense>
    )
}

// key={pathname} remounts the boundary (and everything below it) fresh on
// every navigation, so a crash on one page doesn't leave every other page
// stuck behind the fallback screen too.
function AppShell() {
    const location = useLocation()
    return (
        <>
            <NavBar />
            <ErrorBanner />
            <ErrorBoundary key={location.pathname}>
                <AppRoutes />
            </ErrorBoundary>
        </>
    )
}

export default function App() {
    return (
        <LangProvider>
            <AuthProvider>
                <BrowserRouter>
                    <AppShell />
                </BrowserRouter>
            </AuthProvider>
        </LangProvider>
    )
}
