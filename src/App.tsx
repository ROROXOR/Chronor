import {
  Coins,
  Compass,
  ExternalLink,
  Gamepad2,
  LogIn,
  LogOut,
  Moon,
  Scale,
  Search,
  Sun,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { CommandPalette } from './components/CommandPalette'
import { ToastStack } from './components/ToastStack'
import { useChronorStore } from './state/useChronorStore'
import type { NavTab } from './types'
import { ArbitrageView } from './views/ArbitrageView'
import { ArenaView } from './views/ArenaView'
import { CashView } from './views/CashView'
import { ProgressView } from './views/ProgressView'
import { TodayView } from './views/TodayView'

const NAV_ITEMS: Array<{ id: NavTab; label: string; shortLabel: string; keyHint: string; icon: typeof Compass }> = [
  { id: 'today', label: 'Aujourd’hui', shortLabel: 'Cadran', keyHint: '1', icon: Compass },
  { id: 'arbitrage', label: 'Arbitre', shortLabel: 'Arbitre', keyHint: '2', icon: Scale },
  { id: 'cash', label: 'Atelier Cash', shortLabel: 'Cash', keyHint: '3', icon: Coins },
  { id: 'arena', label: 'L’Arène', shortLabel: 'Arène', keyHint: '4', icon: Gamepad2 },
  { id: 'progress', label: 'Boutique & RPG', shortLabel: 'Boutique', keyHint: '5', icon: Trophy },
]

export function App() {
  const store = useChronorStore()
  const [activeTab, setActiveTab] = useState<NavTab>('today')
  const [paletteOpen, setPaletteOpen] = useState(false)

  // Global keyboard shortcuts (Cmd/Ctrl+K and 1-5 outside inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((open) => !open)
        return
      }
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || paletteOpen) return
      if (e.key >= '1' && e.key <= '5') {
        const target = NAV_ITEMS[Number(e.key) - 1]
        if (target) setActiveTab(target.id)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [paletteOpen])

  const { state, focus, hourlyStats, levelInfo, user, authFallbackUrl, authNotice } = store
  const liveFocusClock = `${String(Math.floor(focus.secondsLeft / 60)).padStart(2, '0')}:${String(
    focus.secondsLeft % 60
  ).padStart(2, '0')}`

  return (
    <div className="app-shell">
      {/* Desktop Sidebar Rail */}
      <aside className="sidebar" aria-label="Navigation principale">
        <div>
          <div className="brand-block">
            <img
              src="./chronor-emblem.jpg"
              alt="Emblème Chronor"
              className="brand-emblem"
              width={44}
              height={44}
            />
            <div>
              <div className="brand-title">Chronor</div>
              <div className="brand-subtitle">Temps · Or · Plaisir</div>
            </div>
          </div>

          <nav className="nav-list">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  id={`nav-${item.id}`}
                  type="button"
                  className={`nav-btn ${activeTab === item.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(item.id)}
                >
                  <span className="nav-btn-left">
                    <Icon size={17} />
                    <span>{item.label}</span>
                  </span>
                  <span className="nav-kbd">{item.keyHint}</span>
                </button>
              )
            })}
          </nav>
        </div>

        <div className="sidebar-footer">
          <div className="sidebar-profile-card">
            <div className="profile-row">
              <span className="profile-rank">{user?.displayName || state.settings.userName}</span>
              <span className="profile-level">Niv. {levelInfo.level}</span>
            </div>
            <div className="xp-track">
              <div className="xp-fill" style={{ width: `${levelInfo.progressPct}%` }} />
            </div>
            <div className="profile-meta">
              <span>{levelInfo.title}</span>
              <span className="mono">{state.rpg.ecus} Écus</span>
            </div>
          </div>

          {user ? (
            <button
              type="button"
              id="sidebar-signout-btn"
              className="btn btn-sm"
              style={{ width: '100%' }}
              onClick={() => void store.signOutAccount()}
            >
              <LogOut size={14} />
              Déconnexion
            </button>
          ) : (
            <button
              type="button"
              id="sidebar-signin-btn"
              className="btn btn-sm btn-primary"
              style={{ width: '100%' }}
              onClick={() => void store.signInWithGoogle()}
            >
              <LogIn size={14} />
              Se connecter avec Google
            </button>
          )}

          <div className="sidebar-actions">
            <button
              type="button"
              id="theme-toggle-btn"
              className="btn btn-sm"
              onClick={store.toggleTheme}
              title="Basculer entre Atelier Papier (Clair) et Atelier Nuit (Sombre)"
            >
              {state.settings.theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
              {state.settings.theme === 'light' ? 'Nuit' : 'Papier'}
            </button>
            <button
              type="button"
              id="sound-toggle-btn"
              className="btn btn-sm"
              onClick={store.toggleSound}
              title="Activer ou couper les effets sonores"
            >
              {state.settings.soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              {state.settings.soundEnabled ? 'Son ON' : 'Muet'}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="workspace-column">
        <header className="topbar">
          <div className="topbar-left">
            <div className="mobile-brand">
              <img
                src="./chronor-emblem.jpg"
                alt="Chronor"
                className="brand-emblem"
                style={{ width: 32, height: 32, borderRadius: 8 }}
              />
              <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.08rem' }}>Chronor</strong>
            </div>

            <button
              type="button"
              id="open-command-palette-btn"
              className="cmd-trigger"
              onClick={() => setPaletteOpen(true)}
            >
              <Search size={14} />
              <span className="cmd-trigger-text">Commande rapide…</span>
              <span className="nav-kbd">⌘K</span>
            </button>
          </div>

          <div className="topbar-metrics">
            {focus.running && (
              <button
                type="button"
                className="metric-chip live-timer mono"
                onClick={() => setActiveTab('today')}
                title="Session Focus Forge en cours — cliquer pour revenir au Cadran"
              >
                <Timer size={14} />
                {liveFocusClock}
              </button>
            )}

            <button
              type="button"
              className="metric-chip mono desktop-rate-chip"
              onClick={() => setActiveTab('arbitrage')}
              title="Ton taux horaire de référence — cliquer pour ajuster"
            >
              {hourlyStats.effectiveHourlyEur} €/h
            </button>

            <button
              type="button"
              className="metric-chip gold mono"
              onClick={() => setActiveTab('progress')}
              title="Tes Écus disponibles pour la Boutique de plaisirs"
            >
              <Coins size={14} />
              {state.rpg.ecus} Écus
            </button>

            {!user && (
              <button
                type="button"
                id="topbar-signin-btn"
                className="btn btn-sm btn-primary mobile-only-btn"
                onClick={() => void store.signInWithGoogle()}
                aria-label="Se connecter avec Google"
                title="Se connecter avec Google"
              >
                <LogIn size={14} />
              </button>
            )}

            <button
              type="button"
              className="btn btn-icon btn-sm mobile-only-btn"
              onClick={store.toggleTheme}
              aria-label="Basculer le thème clair ou sombre"
              title="Changer de thème"
            >
              {state.settings.theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
            </button>
          </div>
        </header>

        <main className="main-content">
          {(authNotice || authFallbackUrl) && (
            <div className="demo-strip" role="alert">
              <span>{authNotice || 'Ouvre Chronor dans ton navigateur pour finaliser la connexion Google.'}</span>
              {authFallbackUrl && (
                <a
                  href={authFallbackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-sm btn-primary"
                  style={{ textDecoration: 'none' }}
                >
                  <ExternalLink size={14} />
                  Open in Browser to Sign In
                </a>
              )}
            </div>
          )}

          {activeTab === 'today' && <TodayView store={store} onNavigate={setActiveTab} />}
          {activeTab === 'arbitrage' && <ArbitrageView store={store} />}
          {activeTab === 'cash' && <CashView store={store} />}
          {activeTab === 'arena' && <ArenaView store={store} />}
          {activeTab === 'progress' && <ProgressView store={store} />}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="mobile-nav" aria-label="Navigation mobile">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              type="button"
              className={`mobile-nav-btn ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              <Icon size={19} />
              <span>{item.shortLabel}</span>
            </button>
          )
        })}
      </nav>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={setActiveTab}
        store={store}
      />

      <ToastStack toasts={store.toasts} />
    </div>
  )
}

export default App
