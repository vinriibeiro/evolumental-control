import { cn } from '@/lib/cn'

/**
 * Símbolo VLM Control: livro aberto (conhecimento), relógio (tempo) e seta ascendente (evolução) — o ponteiro do
 * relógio é a própria seta.
 */
export function LogoMark({ variant = 'tile', className, title = 'VLM Control' }: { variant?: 'tile' | 'plain'; className?: string; title?: string }) {
  const base = (
    <>
      <circle cx="30" cy="26" r="13" />
      <path d="M30 18v8" />
      <path d="M8 45c7.5-3.6 16-3.6 24 1.6v11c-8-5.2-16.5-5.2-24-1.6z" />
      <path d="M56 45c-7.5-3.6-16-3.6-24 1.6v11c8-5.2 16.5-5.2 24-1.6z" />
    </>
  )
  const arrow = (
    <>
      <path d="M30 26 L49 9" />
      <path d="M41.5 8.5 H49.5 V16.5" />
    </>
  )
  return (
    <svg viewBox="0 0 64 64" className={cn('shrink-0', className)} role="img" aria-label={title}>
      <title>{title}</title>
      {variant === 'tile' ? (
        <>
          <defs>
            <linearGradient id="vlm-tile" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#0e7490" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="18" fill="url(#vlm-tile)" />
          <rect x="1" y="1" width="62" height="62" rx="17" fill="none" stroke="#ffffff" strokeOpacity="0.25" />
          <g transform="translate(6.4 6.4) scale(0.8)" fill="none" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
            <g stroke="#03140d">{base}</g>
            <g stroke="#ffffff">{arrow}</g>
          </g>
        </>
      ) : (
        <g fill="none" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <g stroke="currentColor">{base}</g>
          <g stroke="#34d399">{arrow}</g>
        </g>
      )}
    </svg>
  )
}

/** Nome oficial — grafia exata: V, M e L maiúsculos. */
export function Wordmark({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn('flex min-w-0 flex-col leading-none', className)}>
      <span className="brand-wordmark truncate text-[17px] font-bold tracking-[-0.04em] text-ink">
        VLM<span className="ml-1 font-normal tracking-tight">Control</span>
      </span>
      {!compact && <span className="brand-subtitle mt-1 text-[9px] font-semibold tracking-[0.2em] text-muted">PLANO BACEN</span>}
    </span>
  )
}

export function Logo({ className, collapsed }: { className?: string; collapsed?: boolean }) {
  return (
    <span className={cn('flex min-w-0 items-center gap-2.5', className)}>
      <LogoMark className="size-9" />
      {!collapsed && <Wordmark />}
    </span>
  )
}
