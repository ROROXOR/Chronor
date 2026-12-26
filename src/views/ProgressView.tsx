import {
  Award,
  Check,
  Coins,
  Download,
  Gift,
  Plus,
  RotateCcw,
  Sparkles,
  Ticket,
  Trash2,
  Upload,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { ACHIEVEMENTS_CATALOG } from '../data/catalogs'
import { serializeStateBackup } from '../engine/storage'
import type { ChronorStore } from '../state/useChronorStore'
import type { AttributeKey, RewardItem } from '../types'

interface ProgressViewProps {
  store: ChronorStore
}

const ATTRIBUTE_META: Array<{ key: AttributeKey; label: string; desc: string; tone: '' | 'emerald' | 'terracotta' }> = [
  { key: 'temps', label: 'Maîtrise du Temps', desc: 'Blocs Focus Forge & Quêtes Royales', tone: '' },
  { key: 'cash', label: 'Flair Financier', desc: 'Flips rentables, fuites coupées & sang-froid', tone: 'emerald' },
  { key: 'vitalite', label: 'Vitalité & Esprit', desc: 'Bilans du soir, carillon & pauses saines', tone: '' },
  { key: 'audace', label: 'Audace & Jeu', desc: 'Mini-jeux de L’Arène & défis créatifs', tone: 'terracotta' },
]

export function ProgressView({ store }: ProgressViewProps) {
  const { state, levelInfo } = store
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [rewTitle, setRewTitle] = useState('')
  const [rewDesc, setRewDesc] = useState('')
  const [rewCost, setRewCost] = useState(150)
  const [rewCat, setRewCat] = useState<RewardItem['category']>('plaisir')

  const unlockedSet = new Set(state.rpg.unlockedAchievements)

  const handleAddReward = (e: React.FormEvent) => {
    e.preventDefault()
    if (!rewTitle.trim() || rewCost < 10) return
    store.addRewardItem({
      title: rewTitle.trim(),
      description: rewDesc.trim() || 'Récompense personnelle débloquée par ta régularité.',
      costEcus: rewCost,
      category: rewCat,
    })
    setRewTitle('')
    setRewDesc('')
  }

  const handleExportJson = () => {
    const json = serializeStateBackup(state)
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `chronor-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        store.importJsonBackup(reader.result)
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  return (
    <div className="stack" style={{ gap: 22 }}>
      <header className="page-header">
        <div>
          <div className="page-eyebrow">Progression & Récompenses</div>
          <h1>Boutique & Alchimie</h1>
          <p className="page-lead">
            Convertis tes Écus d’or gagnés en vrais plaisirs sans aucune culpabilité, et suis tes succès.
          </p>
        </div>
        <div className="metric-chip gold mono" style={{ fontSize: '0.96rem', padding: '8px 14px' }}>
          <Coins size={16} />
          {state.rpg.ecus} Écus disponibles
        </div>
      </header>

      {/* RPG PROFILE & ATTRIBUTES */}
      <div className="grid-2">
        <section className="panel stack" aria-label="Profil Alchimiste">
          <div className="panel-header" style={{ marginBottom: 4 }}>
            <div>
              <h2>
                Niveau {levelInfo.level} · {levelInfo.title}
              </h2>
              <p className="panel-subtitle">
                {levelInfo.currentLevelXp} / {levelInfo.nextLevelXp} XP vers le niveau {levelInfo.level + 1} · Total gagné :{' '}
                {state.rpg.totalEcusEarned} Écus
              </p>
            </div>
            <span className="tag gold mono">{levelInfo.progressPct} %</span>
          </div>

          <div className="meter-track" style={{ height: 11 }}>
            <div className="meter-fill" style={{ width: `${levelInfo.progressPct}%` }} />
          </div>

          <div className="stack" style={{ marginTop: 6 }}>
            {ATTRIBUTE_META.map((attr) => {
              const val = state.rpg.attributes[attr.key]
              return (
                <div key={attr.key} className="stack-sm" style={{ gap: 4 }}>
                  <div className="row-between" style={{ fontSize: '0.84rem' }}>
                    <span>
                      <strong>{attr.label}</strong>{' '}
                      <span style={{ color: 'var(--ink-muted)', fontSize: '0.76rem' }}>— {attr.desc}</span>
                    </span>
                    <span className="mono" style={{ fontWeight: 700 }}>
                      {val}/100
                    </span>
                  </div>
                  <div className="meter-track">
                    <div className={`meter-fill ${attr.tone}`} style={{ width: `${val}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* ACTIVE VOUCHERS DRAWER */}
        <section className="panel stack" aria-label="Mes bons de plaisir">
          <div className="panel-header" style={{ marginBottom: 4 }}>
            <div>
              <h2>Mes Bons de Plaisir ({state.vouchers.filter((v) => !v.redeemed).length} actifs)</h2>
              <p className="panel-subtitle">
                Tes récompenses déjà financées par ton temps et ta discipline. Profites-en à 100 % !
              </p>
            </div>
            <Ticket size={19} style={{ color: 'var(--brass)' }} />
          </div>

          {state.vouchers.length === 0 ? (
            <div className="empty-state">
              Aucun bon réclamé pour le moment. Choisis un plaisir dans la Boutique ci-dessous !
            </div>
          ) : (
            <div className="stack-sm" style={{ maxHeight: 280, overflowY: 'auto' }}>
              {state.vouchers.map((v) => (
                <div key={v.id} className={`voucher-ticket ${v.redeemed ? 'redeemed' : ''}`}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{v.title}</div>
                    <div className="mono" style={{ fontSize: '0.74rem', color: 'var(--ink-secondary)' }}>
                      {v.costEcus} Écus · {v.redeemed ? 'Utilisé avec bonheur' : 'Prêt à consommer'}
                    </div>
                  </div>
                  {!v.redeemed ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-emerald"
                      onClick={() => store.redeemVoucher(v.id)}
                    >
                      <Check size={14} />
                      Utiliser
                    </button>
                  ) : (
                    <span className="tag">Consommé</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* GUILT-FREE REWARD SHOP */}
      <section className="panel stack" aria-label="Boutique de récompenses personnelles">
        <div className="panel-header" style={{ marginBottom: 4 }}>
          <div>
            <h2>Boutique de Plaisirs Sans Culpabilité</h2>
            <p className="panel-subtitle">
              Crée tes propres récompenses de la vraie vie et échange tes Écus pour les débloquer.
            </p>
          </div>
          <Gift size={19} style={{ color: 'var(--brass)' }} />
        </div>

        <div className="grid-2">
          {state.rewards.map((item) => {
            const affordable = state.rpg.ecus >= item.costEcus
            return (
              <div
                key={item.id}
                style={{
                  padding: 16,
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div>
                  <div className="row-between" style={{ marginBottom: 4 }}>
                    <span className="tag">{item.category}</span>
                    <span className="tag gold mono">{item.costEcus} Écus</span>
                  </div>
                  <h3 style={{ marginTop: 4 }}>{item.title}</h3>
                  <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
                    {item.description}
                  </p>
                </div>

                <div className="row-between">
                  <span style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                    Débloqué {item.timesClaimed}×
                  </span>
                  <div className="row" style={{ gap: 6 }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${affordable ? 'btn-brass' : ''}`}
                      disabled={!affordable}
                      onClick={() => store.claimReward(item.id)}
                    >
                      <Sparkles size={14} />
                      {affordable ? 'Réclamer' : `Manque ${item.costEcus - state.rpg.ecus}`}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost btn-icon"
                      aria-label={`Supprimer récompense ${item.title}`}
                      onClick={() => store.deleteRewardItem(item.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        <div className="divider" />

        <form onSubmit={handleAddReward} className="row-wrap">
          <input
            className="input"
            style={{ flex: '2 1 200px' }}
            placeholder="Ajouter une récompense perso (ex: Cinéma, Vinyle, Grasse mat)..."
            value={rewTitle}
            onChange={(e) => setRewTitle(e.target.value)}
          />
          <input
            className="input"
            style={{ flex: '2 1 180px' }}
            placeholder="Note courte (optionnel)"
            value={rewDesc}
            onChange={(e) => setRewDesc(e.target.value)}
          />
          <input
            type="number"
            min={20}
            step={10}
            className="input mono"
            style={{ width: 105 }}
            value={rewCost}
            onChange={(e) => setRewCost(Number(e.target.value))}
            aria-label="Coût en Écus"
          />
          <select
            className="select"
            style={{ width: 115 }}
            value={rewCat}
            onChange={(e) => setRewCat(e.target.value as RewardItem['category'])}
            aria-label="Catégorie récompense"
          >
            <option value="plaisir">Plaisir</option>
            <option value="loisir">Loisir</option>
            <option value="achat">Achat</option>
            <option value="repos">Repos</option>
          </select>
          <button type="submit" className="btn btn-primary">
            <Plus size={15} />
            Créer
          </button>
        </form>
      </section>

      {/* ACHIEVEMENTS */}
      <section className="panel stack" aria-label="Tableau des succès">
        <div className="panel-header" style={{ marginBottom: 4 }}>
          <div>
            <h2>
              Succès Chronor ({state.rpg.unlockedAchievements.length}/{ACHIEVEMENTS_CATALOG.length})
            </h2>
            <p className="panel-subtitle">
              Chaque médaille débloquée te rapporte un bonus automatique en Écus et en XP.
            </p>
          </div>
          <Award size={19} style={{ color: 'var(--brass)' }} />
        </div>

        <div className="grid-3">
          {ACHIEVEMENTS_CATALOG.map((ach) => {
            const done = unlockedSet.has(ach.id)
            return (
              <div
                key={ach.id}
                style={{
                  padding: 14,
                  borderRadius: 'var(--radius-md)',
                  background: done ? 'var(--brass-soft)' : 'var(--bg-subtle)',
                  border: '1px solid var(--border)',
                  opacity: done ? 1 : 0.72,
                }}
              >
                <div className="row-between" style={{ marginBottom: 4 }}>
                  <span className={`tag ${done ? 'emerald' : ''}`}>{done ? 'Débloqué' : ach.category}</span>
                  <span className="mono" style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--brass-ink)' }}>
                    +{ach.rewardEcus} Écus
                  </span>
                </div>
                <strong style={{ display: 'block', marginTop: 4 }}>{ach.title}</strong>
                <p style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', marginTop: 2 }}>{ach.description}</p>
              </div>
            )
          })}
        </div>
      </section>

      {/* VICTORY LOG & DATA SOVEREIGNTY */}
      <div className="grid-2">
        <section className="panel stack" aria-label="Journal de victoires">
          <div className="panel-header" style={{ marginBottom: 4 }}>
            <div>
              <h2>Journal des Victoires</h2>
              <p className="panel-subtitle">Tes 12 dernières actions enregistrées.</p>
            </div>
          </div>

          {state.activityLog.length === 0 ? (
            <div className="empty-state">Tes prochaines victoires apparaîtront ici automatiquement.</div>
          ) : (
            <div className="stack-sm">
              {state.activityLog.slice(0, 12).map((entry) => (
                <div
                  key={entry.id}
                  className="row-between"
                  style={{
                    padding: '9px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-subtle)',
                    fontSize: '0.84rem',
                  }}
                >
                  <span style={{ fontWeight: 500 }}>{entry.title}</span>
                  <span className="row" style={{ gap: 6, flexShrink: 0 }}>
                    {entry.deltaEur !== undefined && entry.deltaEur !== 0 && (
                      <span className="tag emerald mono">+{entry.deltaEur.toFixed(0)} €</span>
                    )}
                    {entry.deltaEcus !== undefined && entry.deltaEcus !== 0 && (
                      <span className="tag gold mono">
                        {entry.deltaEcus > 0 ? '+' : ''}
                        {entry.deltaEcus} Écus
                      </span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel stack" aria-label="Compte et sauvegarde">
          <div className="panel-header" style={{ marginBottom: 4 }}>
            <div>
              <h2>Mon Compte & Sauvegarde</h2>
              <p className="panel-subtitle">
                {store.user
                  ? `Synchronisé en temps réel avec ${store.user.email || 'ton compte Google'}. Exporte ou restaure tes données en JSON à tout moment.`
                  : 'Connecte-toi avec Google pour synchroniser tes données sur tous tes appareils.'}
              </p>
            </div>
          </div>

          {!store.user && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void store.signInWithGoogle()}
            >
              Se connecter avec Google
            </button>
          )}

          <div className="field">
            <label htmlFor="profile-name-input">Prénom / Pseudo affiché</label>
            <input
              id="profile-name-input"
              className="input"
              value={state.settings.userName}
              onChange={(e) => void store.updateUserName(e.target.value)}
            />
          </div>

          <div className="row-wrap">
            <button type="button" className="btn btn-primary" onClick={handleExportJson}>
              <Download size={15} />
              Exporter sauvegarde JSON
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={15} />
              Importer JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={handleImportFile}
            />
          </div>

          <div className="divider" />

          <div className="row-wrap">
            <button type="button" className="btn btn-sm" onClick={() => void store.resetToClean()}>
              <RotateCcw size={14} />
              Repartir sur une feuille blanche
            </button>
            <button type="button" className="btn btn-sm" onClick={() => void store.loadDemoShowcase()}>
              <Sparkles size={14} />
              Charger des exemples dans mon compte
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
