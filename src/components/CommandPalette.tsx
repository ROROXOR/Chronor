import {
  Coins,
  Compass,
  Gamepad2,
  Moon,
  Play,
  Scale,
  Search,
  Sun,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChronorStore } from '../state/useChronorStore'
import type { NavTab } from '../types'

interface CommandPaletteProps {
  open: boolean
  onClose: () => void
  onNavigate: (tab: NavTab) => void
  store: ChronorStore
}

interface PaletteAction {
  id: string
  label: string
  hint: string
  icon: typeof Compass
  run: () => void
}

export function CommandPalette(props: CommandPaletteProps) {
  if (!props.open) return null
  return <CommandPaletteDialog {...props} />
}

function CommandPaletteDialog({ onClose, onNavigate, store }: CommandPaletteProps) {
  const [query, setQuery] = useState('')
  const [selectedIdx, setSelectedIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const actions = useMemo<PaletteAction[]>(
    () => [
      {
        id: 'nav-today',
        label: 'Aller à Aujourd’hui (Cadran & Focus)',
        hint: 'Touche 1',
        icon: Compass,
        run: () => onNavigate('today'),
      },
      {
        id: 'nav-arbitrage',
        label: 'Ouvrir l’Arbitre Temps / Argent',
        hint: 'Touche 2',
        icon: Scale,
        run: () => onNavigate('arbitrage'),
      },
      {
        id: 'nav-cash',
        label: 'Ouvrir l’Atelier Cash (Flips, Fuites, Objectifs)',
        hint: 'Touche 3',
        icon: Coins,
        run: () => onNavigate('cash'),
      },
      {
        id: 'nav-arena',
        label: 'Entrer dans L’Arène (Mini-jeux & Roue)',
        hint: 'Touche 4',
        icon: Gamepad2,
        run: () => onNavigate('arena'),
      },
      {
        id: 'nav-progress',
        label: 'Voir Progression, Succès & Boutique',
        hint: 'Touche 5',
        icon: Trophy,
        run: () => onNavigate('progress'),
      },
      {
        id: 'focus-25',
        label: 'Lancer un bloc Focus Forge 25 min',
        hint: 'Deep Work',
        icon: Play,
        run: () => {
          onNavigate('today')
          store.startFocus(25, null, 'Bloc Deep Work 25 min')
        },
      },
      {
        id: 'focus-50',
        label: 'Lancer un bloc Flow 50 min',
        hint: 'Immersion',
        icon: Timer,
        run: () => {
          onNavigate('today')
          store.startFocus(50, null, 'Bloc Flow 50 min')
        },
      },
      {
        id: 'toggle-theme',
        label:
          store.state.settings.theme === 'light'
            ? 'Basculer en Atelier Nuit (Sombre)'
            : 'Basculer en Atelier Papier (Clair)',
        hint: 'Thème',
        icon: store.state.settings.theme === 'light' ? Moon : Sun,
        run: () => store.toggleTheme(),
      },
      {
        id: 'toggle-sound',
        label: store.state.settings.soundEnabled ? 'Couper les sons Chronor' : 'Activer les sons Chronor',
        hint: 'Audio',
        icon: store.state.settings.soundEnabled ? VolumeX : Volume2,
        run: () => store.toggleSound(),
      },
    ],
    [onNavigate, store]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return actions
    return actions.filter(
      (a) => a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q)
    )
  }, [actions, query])

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const execute = (action: PaletteAction) => {
    action.run()
    onClose()
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Palette de commandes rapides"
      onClick={onClose}
    >
      <div className="cmd-modal" onClick={(e) => e.stopPropagation()}>
        <div className="cmd-input-row">
          <Search size={17} style={{ color: 'var(--ink-muted)' }} />
          <input
            ref={inputRef}
            id="command-palette-input"
            className="cmd-input"
            placeholder="Rechercher une vue ou une action rapide..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setSelectedIdx(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onClose()
              } else if (e.key === 'ArrowDown') {
                e.preventDefault()
                setSelectedIdx((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setSelectedIdx((prev) =>
                  filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
                )
              } else if (e.key === 'Enter' && filtered[selectedIdx]) {
                e.preventDefault()
                execute(filtered[selectedIdx])
              }
            }}
          />
          <span className="nav-kbd">ESC</span>
        </div>
        <div className="cmd-list">
          {filtered.length === 0 ? (
            <div className="empty-state" style={{ margin: 8 }}>
              Aucune commande trouvée pour « {query} ».
            </div>
          ) : (
            filtered.map((action, idx) => {
              const Icon = action.icon
              return (
                <button
                  key={action.id}
                  type="button"
                  className={`cmd-item ${idx === selectedIdx ? 'selected' : ''}`}
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => execute(action)}
                >
                  <span className="row">
                    <Icon size={16} />
                    <span>{action.label}</span>
                  </span>
                  <span className="nav-kbd">{action.hint}</span>
                </button>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
