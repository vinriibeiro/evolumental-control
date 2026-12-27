// Peças visuais do Plano BACEN (escuro premium).
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ExternalLink, Loader2 } from 'lucide-react'
import { cn } from '@/lib/cn'
import { TONE_COLOR } from './model'

export function Page({ kicker, title, subtitle, actions, children }: { kicker?: ReactNode; title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[1320px] space-y-6 pb-10">
      <header className="bx-rise flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {kicker && <p className="bx-kicker mb-2">{kicker}</p>}
          <h1 className="text-[28px] leading-[1.1] font-semibold tracking-[-0.03em] text-ink sm:text-[34px]">{title}</h1>
          {subtitle && <p className="mt-2 max-w-3xl text-sm text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  )
}

export function Panel({ className, children, title, action, subtitle, pad = true, id }: { className?: string; children: ReactNode; title?: ReactNode; action?: ReactNode; subtitle?: ReactNode; pad?: boolean; id?: string }) {
  return (
    <section id={id} className={cn('bx-panel bx-rise', className)}>
      {(title || action) && (
        <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
          <div className="min-w-0">
            {title && <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={cn(pad && 'p-5', pad && Boolean(title || action) && 'pt-4')}>{children}</div>
    </section>
  )
}

export function Stat({ label, value, hint, icon, accent, children, className }: { label: ReactNode; value: ReactNode; hint?: ReactNode; icon?: ReactNode; accent?: string; children?: ReactNode; className?: string }) {
  return (
    <div className={cn('bx-panel bx-panel-hover bx-rise relative overflow-hidden p-5', className)}>
      {accent && <span className="bx-orb -top-10 -right-10 size-28" style={{ background: accent, opacity: 0.18 }} aria-hidden />}
      <div className="relative flex items-center justify-between gap-2">
        <p className="bx-kicker">{label}</p>
        {icon && <span className="text-muted [&_svg]:size-4" style={accent ? { color: accent } : undefined}>{icon}</span>}
      </div>
      <p className="bx-num relative mt-3 text-[30px] leading-none font-semibold text-ink">{value}</p>
      {hint && <p className="relative mt-2 text-xs text-muted">{hint}</p>}
      {children && <div className="relative mt-3">{children}</div>}
    </div>
  )
}

export function Ring({ value, size = 120, stroke = 10, color = 'var(--accent)', track = 'var(--track)', glow = true, children, className }: { value: number; size?: number; stroke?: number; color?: string; track?: string; glow?: boolean; children?: ReactNode; className?: string }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0))
  return (
    <div className={cn('relative inline-flex items-center justify-center', className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          className={cn('bx-glow', glow && v > 0 && 'bx-ring-glow')}
          style={{ transition: 'stroke-dashoffset 900ms cubic-bezier(.2,.8,.2,1)', filter: glow && v > 0 ? `drop-shadow(0 0 8px ${color})` : undefined }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  )
}

export function Bar({ value, color, className, label }: { value: number; color?: string; className?: string; label?: string }) {
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0))
  return (
    <div className={cn('bx-bar', className)} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-label={label}>
      <span style={{ width: `${v * 100}%`, background: color, boxShadow: color ? `0 0 12px ${color}` : undefined }} />
    </div>
  )
}

export function Dot({ color, className }: { color: string; className?: string }) {
  return <span className={cn('bx-dot inline-block size-2 shrink-0 rounded-full', className)} style={{ background: color, boxShadow: `0 0 10px ${color}` }} aria-hidden />
}

export function Chip({ children, className, color }: { children: ReactNode; className?: string; color?: string }) {
  return (
    <span className={cn('bx-chip', className)} style={color ? { color, borderColor: `color-mix(in srgb, ${color} 40%, transparent)`, background: `color-mix(in srgb, ${color} 10%, transparent)` } : undefined}>
      {children}
    </span>
  )
}

type BtnVariant = 'primary' | 'ghost' | 'gold'
export function Btn({ variant = 'ghost', size, icon, loading, className, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm'; icon?: ReactNode; loading?: boolean }) {
  return (
    <button type="button" {...rest} disabled={rest.disabled || loading} className={cn('bx-btn', `bx-btn-${variant}`, size === 'sm' && 'bx-btn-sm', className)}>
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  )
}

export function Ext({ href, children, className, title }: { href: string | null | undefined; children: ReactNode; className?: string; title?: string }) {
  if (!href) return <span className={cn('text-faint', className)}>—</span>
  return (
    <a href={href} target="_blank" rel="noreferrer" title={title} className={cn('inline-flex items-center gap-1 text-[12.5px] font-medium text-muted transition-colors hover:text-accent', className)}>
      {children}
      <ExternalLink className="size-3" aria-hidden />
    </a>
  )
}

export function Check2({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} title={label} disabled={disabled} onClick={() => onChange(!checked)} className="bx-check disabled:opacity-40">
      <Check className="size-3.5" strokeWidth={3} />
    </button>
  )
}

export function Pct({ value, cfg, className }: { value: number | null; cfg: { goal: number; alert: number }; className?: string }) {
  const t = value === null ? 'none' : value >= cfg.goal ? 'good' : value >= cfg.alert ? 'mid' : 'bad'
  return (
    <span className={cn('bx-num font-semibold', className)} style={{ color: TONE_COLOR[t] }}>
      {value === null ? '—' : `${Math.round(value * 100)}%`}
    </span>
  )
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      {icon && <span className="mb-1 flex size-11 items-center justify-center rounded-2xl border border-line bg-surface-2 text-muted [&_svg]:size-5">{icon}</span>}
      <p className="text-sm font-semibold text-ink">{title}</p>
      {children && <div className="max-w-md text-xs text-muted">{children}</div>}
    </div>
  )
}

export function Field2({ label, children, className, hint }: { label: string; children: ReactNode; className?: string; hint?: ReactNode }) {
  return (
    <label className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <span className="text-[11.5px] font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="text-[11px] text-faint">{hint}</span>}
    </label>
  )
}

/** Contagem animada para os números grandes. */
export function CountUp({ value, format = (v: number) => String(Math.round(v)), duration = 900 }: { value: number; format?: (v: number) => string; duration?: number }) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    const start = performance.now()
    const a = from.current
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduce || a === value) {
      setShown(value)
      from.current = value
      return
    }
    let raf = 0
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / duration)
      const e = 1 - Math.pow(1 - k, 3)
      setShown(a + (value - a) * e)
      if (k < 1) raf = requestAnimationFrame(tick)
      else from.current = value
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, duration])
  return <>{format(shown)}</>
}

/** Barras verticais simples (horas por dia, % por prova). */
export function Columns({ data, height = 120, color = 'var(--accent)', max, format, goal }: { data: Array<{ label: string; value: number; hint?: string; color?: string }>; height?: number; color?: string; max?: number; format?: (v: number) => string; goal?: number }) {
  const top = Math.max(max ?? 0, goal ?? 0, ...data.map((d) => d.value), 0.0001)
  return (
    <div className="relative">
      {goal !== undefined && (
        <div className="pointer-events-none absolute inset-x-0 border-t border-dashed" style={{ bottom: `${(goal / top) * height + 18}px`, borderColor: 'color-mix(in srgb, var(--gold) 55%, transparent)' }}>
          <span className="absolute -top-4 right-0 text-[10px] font-medium text-gold">meta</span>
        </div>
      )}
      <div className="flex items-end gap-1.5" style={{ height: height + 18 }}>
        {data.map((d, i) => (
          <div key={i} className="group flex min-w-0 flex-1 flex-col items-center justify-end gap-1" title={d.hint ?? (format ? format(d.value) : String(d.value))}>
            <div
              className="bx-col w-full max-w-7 rounded-t-md transition-all duration-700"
              style={{
                height: Math.max(d.value > 0 ? 3 : 0, (d.value / top) * height),
                background: `linear-gradient(180deg, ${d.color ?? color}, color-mix(in srgb, ${d.color ?? color} 35%, transparent))`,
                boxShadow: d.value > 0 ? `0 0 14px -4px ${d.color ?? color}` : undefined,
              }}
            />
            <span className="w-full truncate text-center text-[9.5px] text-faint">{d.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Linha com área (evolução de simulados / provas). */
export function Line({ points, height = 140, goal, color = 'var(--accent)' }: { points: Array<{ label: string; value: number }>; height?: number; goal?: number; color?: string }) {
  const w = 600
  const pad = 18
  if (points.length === 0) return null
  const x = (i: number) => (points.length === 1 ? w / 2 : pad + (i * (w - 2 * pad)) / (points.length - 1))
  const y = (v: number) => height - pad - v * (height - 2 * pad)
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(' ')
  const area = `${path} L${x(points.length - 1)},${height - pad} L${x(0)},${height - pad} Z`
  const gid = `bx-line-${points.length}-${Math.round(points[0].value * 100)}`
  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="h-auto w-full overflow-visible" role="img">
      <defs>
        <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 0.25, 0.5, 0.75, 1].map((g) => (
        <line key={g} x1={pad} x2={w - pad} y1={y(g)} y2={y(g)} stroke="var(--chart-grid)" />
      ))}
      {goal !== undefined && <line x1={pad} x2={w - pad} y1={y(goal)} y2={y(goal)} stroke="var(--gold)" strokeDasharray="4 4" opacity={0.7} />}
      <path d={area} fill={`url(#${gid})`} />
      <path className="bx-glow" d={path} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 6px ${color})` }} />
      {points.map((p, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(p.value)} r={4} fill="var(--bg)" stroke={color} strokeWidth={2} />
          <text x={x(i)} y={y(p.value) - 10} textAnchor="middle" fontSize="11" fill="var(--ink)" fontWeight={600}>
            {Math.round(p.value * 100)}%
          </text>
          <text x={x(i)} y={height - 2} textAnchor="middle" fontSize="10" fill="var(--faint)">
            {p.label}
          </text>
        </g>
      ))}
    </svg>
  )
}
