import type { ProjectionPoint } from '../engine/finance'

interface ProjectionChartProps {
  points: ProjectionPoint[]
}

export function ProjectionChart({ points }: ProjectionChartProps) {
  if (points.length < 2) return null

  const width = 560
  const height = 210
  const padL = 54
  const padR = 18
  const padT = 18
  const padB = 30
  const chartW = width - padL - padR
  const chartH = height - padT - padB

  const maxY = Math.max(100, ...points.map((p) => p.compoundedEur))
  const maxX = Math.max(1, points[points.length - 1].year)

  const xOf = (year: number) => padL + (year / maxX) * chartW
  const yOf = (val: number) => padT + chartH - (val / maxY) * chartH

  const compoundedPath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xOf(p.year).toFixed(1)} ${yOf(p.compoundedEur).toFixed(1)}`)
    .join(' ')

  const contributedPath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xOf(p.year).toFixed(1)} ${yOf(p.contributedEur).toFixed(1)}`)
    .join(' ')

  const areaPath = `${compoundedPath} L ${xOf(maxX).toFixed(1)} ${(padT + chartH).toFixed(1)} L ${xOf(0).toFixed(1)} ${(padT + chartH).toFixed(1)} Z`

  const yTicks = [0, 0.33, 0.66, 1].map((ratio) => ({
    val: Math.round((maxY * ratio) / 100) * 100,
    y: yOf(maxY * ratio),
  }))

  const last = points[points.length - 1]

  return (
    <div className="stack-sm">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        role="img"
        aria-label={`Projection composée sur ${maxX} ans : capital final ${last.compoundedEur.toLocaleString('fr-FR')} euros`}
      >
        <defs>
          <linearGradient id="chronorArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--emerald)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--emerald)" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {yTicks.map((t, i) => (
          <g key={i}>
            <line
              x1={padL}
              y1={t.y}
              x2={width - padR}
              y2={t.y}
              stroke="var(--border)"
              strokeDasharray={i === 0 ? undefined : '3 4'}
            />
            <text
              x={padL - 8}
              y={t.y + 4}
              textAnchor="end"
              fill="var(--ink-muted)"
              fontSize="10.5"
              fontFamily="var(--font-mono)"
            >
              {t.val >= 1000 ? `${(t.val / 1000).toFixed(1)}k€` : `${t.val}€`}
            </text>
          </g>
        ))}

        <path d={areaPath} fill="url(#chronorArea)" />
        <path
          d={contributedPath}
          fill="none"
          stroke="var(--brass)"
          strokeWidth="2"
          strokeDasharray="5 4"
        />
        <path d={compoundedPath} fill="none" stroke="var(--emerald)" strokeWidth="2.8" strokeLinecap="round" />

        {points.map((p) => (
          <g key={p.year}>
            <circle cx={xOf(p.year)} cy={yOf(p.compoundedEur)} r="3.2" fill="var(--emerald)" />
            {(p.year === 0 || p.year === maxX || p.year % Math.max(1, Math.round(maxX / 4)) === 0) && (
              <text
                x={xOf(p.year)}
                y={height - 8}
                textAnchor="middle"
                fill="var(--ink-muted)"
                fontSize="10.5"
                fontFamily="var(--font-mono)"
              >
                An {p.year}
              </text>
            )}
          </g>
        ))}
      </svg>

      <div className="row-wrap" style={{ justifyContent: 'space-between', fontSize: '0.78rem' }}>
        <span className="row" style={{ gap: 6, color: 'var(--ink-secondary)' }}>
          <span style={{ width: 12, height: 3, background: 'var(--emerald)', display: 'inline-block' }} />
          Valeur composée ({last.compoundedEur.toLocaleString('fr-FR')} €)
        </span>
        <span className="row" style={{ gap: 6, color: 'var(--ink-secondary)' }}>
          <span style={{ width: 12, height: 3, background: 'var(--brass)', display: 'inline-block' }} />
          Effort versé ({last.contributedEur.toLocaleString('fr-FR')} €)
        </span>
        <span className="tag emerald mono">+{last.gainsEur.toLocaleString('fr-FR')} € d’intérêts</span>
      </div>
    </div>
  )
}
