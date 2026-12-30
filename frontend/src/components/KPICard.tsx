import React from 'react'

interface KPICardProps {
  title: string
  value: string | number
  unit?: string
  trend?: { value: number | string; direction: 'up' | 'down' | 'neutral'; label?: string }
  icon?: React.ReactNode
  variant?: 'primary' | 'success' | 'warning' | 'danger'
  subtext?: string
  onClick?: () => void
}

/** One reading: what it is, the number, and one line of context. Only problems get colour. */
function KPICard({ title, value, unit, trend, variant = 'primary', subtext, onClick }: KPICardProps) {
  const note = trend ? [trend.value, trend.label].filter(Boolean).join(' ') : subtext
  const content = (
    <>
      <span className="reading-title">{title}</span>
      <span className="reading-value num">{value}{unit && <small> {unit}</small>}</span>
      {note && <span className="reading-note">{note}</span>}
    </>
  )
  return onClick
    ? <button type="button" className={`reading ${variant}`} onClick={onClick}>{content}</button>
    : <div className={`reading ${variant}`}>{content}</div>
}

export default React.memo(KPICard)
