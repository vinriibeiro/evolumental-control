import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import { Check, Clock3, Expand, Minimize2, Pause, Play, Shrink, Square, Trash2, Volume2, VolumeX } from 'lucide-react'
import { useConfirm, useToast } from '@/components/ui/feedback'
import { LogoMark } from '@/components/brand/Logo'
import { useNow } from '@/hooks/useNow'
import { useSettings, useUpdateSettings } from '@/hooks/useSettings'
import { useLiveSession, useSessionActions } from '@/features/timer/useLiveSession'
import { netSeconds, openPause, phaseStatus } from '@/lib/timer/engine'
import { formatClock } from '@/lib/time'
import { cn } from '@/lib/cn'
import type { ActivityType, SessionSource } from '@/types/db'
import type { SessionWithPauses } from '@/lib/data/types'
import { BxGate } from './Gate'
import { useSetTheory, type Bx } from './data'
import type { Stats } from './stats'
import {
  ALL_SUBJECTS,
  CYCLE_COLOR,
  CYCLE_LABEL,
  CYCLE_MEMBERS,
  PDF,
  PROVAS,
  PROVAS_RLM,
  SUBJECT,
  SUBJECT_INFO,
  TEMAS,
  cycleKeyOf,
  encodeSessionNotes,
  hm,
} from './model'
import { Bar, Btn, Check2, Chip, Dot, Field2, Panel } from './ui'
import { ManualTimeModal } from './ManualTimeModal'

export default function FocoPage() {
  return <BxGate>{(bx, s) => <Foco bx={bx} s={s} />}</BxGate>
}

const ACTIVITIES: Array<{ value: ActivityType; label: string }> = [
  { value: 'theory', label: 'Teoria' },
  { value: 'questions', label: 'Questões' },
  { value: 'review', label: 'Revisão' },
  { value: 'video', label: 'Vídeo' },
  { value: 'reading', label: 'Leitura' },
  { value: 'mock_exam', label: 'Simulado' },
]
/** Relógio grande: menor quando passa de uma hora (hh:mm:ss), para caber no anel. */
const clockSize = (text: string, full?: boolean) => (text.length > 6 ? (full ? 'text-[88px]' : 'text-[52px] sm:text-[60px]') : full ? 'text-[120px]' : 'text-[80px] sm:text-[92px]')
const activityLabel = (a: ActivityType) => ACTIVITIES.find((x) => x.value === a)?.label ?? 'Outro'

function Foco({ bx, s }: { bx: Bx; s: Stats }) {
  const live = useLiveSession()
  const session = live.data ?? null
  if (session?.status === 'pending_review') return <Review bx={bx} s={s} session={session} />
  if (session) return <Running bx={bx} s={s} session={session} />
  return <Setup bx={bx} s={s} />
}

/** Conteúdos que dá para escolher por matéria: PDFs, provas de português ou temas de redação. */
function contentsOf(bx: Bx, subject: string) {
  const sub = SUBJECT.get(subject)
  if (sub) {
    const done = sub.pdfs.filter((p) => bx.theory(p.key)).length
    return {
      label: `${done} de ${sub.pdfs.length} com ${sub.mode === 'questoes' ? 'questões feitas' : 'teoria'}`,
      items: sub.pdfs.map((p) => ({ id: p.key, label: `${bx.theory(p.key) ? '✓ ' : ''}${p.title}`, source: { kind: 'pdf', id: p.key, label: p.title } as SessionSource })),
    }
  }
  if (subject === 'port')
    return { label: 'Provas FGV de português', items: PROVAS.map((p) => ({ id: `prova:${p.n}`, label: `${bx.provas.has(p.n) ? '✓ ' : ''}${p.n}. ${p.name}`, source: { kind: 'exercise', id: `bx:prova:${p.n}`, label: p.name } as SessionSource })) }
  if (subject === 'rlm')
    return { label: 'Provas FGV de RLM', items: PROVAS_RLM.map((p) => ({ id: `rlm:${p.n}`, label: `${bx.provasRlm.has(p.n) ? '✓ ' : ''}${p.n}. ${p.name}`, source: { kind: 'exercise', id: `bx:rlm:${p.n}`, label: p.name } as SessionSource })) }
  if (subject === 'red') return { label: 'Temas de discursiva', items: TEMAS.map((t) => ({ id: `tema:${t.n}`, label: `${t.n}. ${t.tema}`, source: { kind: 'exercise', id: `bx:red:${t.n}`, label: t.tema } as SessionSource })) }
  return { label: '', items: [] }
}

function Setup({ bx, s }: { bx: Bx; s: Stats }) {
  const [params] = useSearchParams()
  const actions = useSessionActions()
  const toast = useToast()
  const settings = useSettings()

  const initial = useMemo(() => {
    const pdf = params.get('pdf')
    const bloco = Number(params.get('bloco'))
    const atividade = params.get('atividade') as ActivityType | null
    if (pdf && PDF.has(pdf)) return { subject: PDF.get(pdf)!.subject, content: pdf, activity: atividade ?? 'theory', minutes: null as number | null }
    const block = bloco ? s.cycle.blocks[bloco - 1] : s.cycle.next
    if (block) {
      const subject = CYCLE_MEMBERS[block.subject][0]
      const sub = SUBJECT.get(subject)
      const step = s.subjects.find((x) => x.subject.id === subject)?.next
      const content =
        step && step.kind !== 'done'
          ? step.pdf.key
          : subject === 'port'
            ? s.port.nextProva
              ? `prova:${s.port.nextProva.n}`
              : ''
            : subject === 'rlm'
              ? s.rlm.nextProva
                ? `rlm:${s.rlm.nextProva.n}`
                : ''
              : ''
      const activity: ActivityType = step?.kind === 'group' || sub?.mode === 'questoes' || subject === 'port' || subject === 'rlm' ? 'questions' : 'theory'
      return { subject, content, activity, minutes: block.left || null }
    }
    return { subject: 'port', content: '', activity: 'questions' as ActivityType, minutes: null }
  }, [params, s])

  const [subject, setSubject] = useState(initial.subject)
  const [content, setContent] = useState(initial.content)
  const [activity, setActivity] = useState<ActivityType>(initial.activity)
  const [mode, setMode] = useState<'stopwatch' | 'countdown'>(initial.minutes ? 'countdown' : 'stopwatch')
  const [minutes, setMinutes] = useState(initial.minutes ?? 50)
  const [fsPref, setFsPref] = useState(readFsPref)
  const [manualOpen, setManualOpen] = useState(false)
  useEffect(() => {
    setSubject(initial.subject)
    setContent(initial.content)
    setActivity(initial.activity)
    if (initial.minutes) {
      setMode('countdown')
      setMinutes(initial.minutes)
    }
  }, [initial])

  const contents = contentsOf(bx, subject)
  const chosen = contents.items.find((i) => i.id === content)
  const key = cycleKeyOf(subject)
  const block = key ? s.cycle.blocks.find((b) => b.subject === key && !b.done) : null
  const color = key ? CYCLE_COLOR[key] : (SUBJECT_INFO.get(subject)?.color ?? 'var(--accent)')

  const start = () => {
    // pedido de tela cheia precisa sair direto do clique (regra do navegador)
    if (fsPref) enterFullscreen()
    const topicId = chosen && PDF.has(chosen.id) ? (bx.topicByPdf.get(chosen.id)?.id ?? null) : null
    actions
      .start({
        subject_id: bx.subjectByBx.get(subject)?.id ?? null,
        topic_id: topicId,
        activity_type: activity,
        mode,
        planned_minutes: mode === 'countdown' ? minutes : null,
        cycle_item_id: null,
        source: chosen?.source ?? null,
      })
      .catch((e) => {
        actions.resetStartId()
        toast.error(e)
      })
  }

  return (
    <div className="mx-auto grid w-full max-w-[1320px] gap-5 pb-10 xl:grid-cols-[380px_1fr]">
      <div className="space-y-4">
        <Panel title="Sessão de estudo" subtitle="O tempo salvo abate sozinho o bloco do ciclo da matéria">
          <div className="space-y-4">
            <Field2 label="Matéria">
              <select
                className="bx-input"
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value)
                  setContent('')
                  if (e.target.value === 'port' || e.target.value === 'rlm') setActivity('questions')
                }}
              >
                {ALL_SUBJECTS.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </Field2>
            {contents.items.length > 0 && (
              <Field2 label="Conteúdo" hint={contents.label}>
                <select className="bx-input" value={content} onChange={(e) => setContent(e.target.value)}>
                  <option value="">Sem conteúdo específico</option>
                  {contents.items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.label}
                    </option>
                  ))}
                </select>
              </Field2>
            )}
            <Field2 label="Atividade">
              <div className="grid grid-cols-3 gap-1.5">
                {ACTIVITIES.map((a) => (
                  <button key={a.value} type="button" onClick={() => setActivity(a.value)} className={cn('bx-btn bx-btn-sm', activity === a.value ? 'bx-btn-primary' : 'bx-btn-ghost')}>
                    {a.label}
                  </button>
                ))}
              </div>
            </Field2>
            <div>
              <div className="grid grid-cols-2 rounded-xl border border-line bg-[var(--fill)] p-1">
                {(['stopwatch', 'countdown'] as const).map((m) => (
                  <button key={m} type="button" onClick={() => setMode(m)} className={cn('h-9 rounded-lg text-[13px] font-semibold transition-colors', mode === m ? 'bg-surface-3 text-ink' : 'text-muted hover:text-ink')}>
                    {m === 'stopwatch' ? 'Cronômetro' : 'Timer'}
                  </button>
                ))}
              </div>
              {mode === 'countdown' && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {[25, 40, 50, 60, 90].map((m) => (
                    <button key={m} type="button" onClick={() => setMinutes(m)} className={cn('bx-btn bx-btn-sm !rounded-full !px-3', minutes === m ? 'bx-btn-primary' : 'bx-btn-ghost')}>
                      {m}
                    </button>
                  ))}
                  <input className="bx-input !h-8 !w-20 text-center" type="number" min={1} max={480} value={minutes} onChange={(e) => setMinutes(Math.max(1, Math.min(480, Number(e.target.value) || 1)))} aria-label="Minutos" />
                  <span className="text-xs text-muted">min</span>
                </div>
              )}
            </div>
          </div>
        </Panel>
        <CycleMini s={s} />
      </div>

      <Stage color={color} running={false}>
        <BigRing value={mode === 'countdown' ? 1 : block ? block.studied / block.minutes : 0} color={color} size={340}>
          <span className={cn('bx-num font-mono leading-none font-semibold text-ink', clockSize(mode === 'countdown' ? formatClock(minutes * 60) : '00:00', false))}>{mode === 'countdown' ? formatClock(minutes * 60) : '00:00'}</span>
          <span className="mt-3 text-sm text-muted">{mode === 'countdown' ? `Timer de ${minutes} min` : 'Cronômetro livre'}</span>
          <span className="mt-3 rounded-full border border-line bg-[var(--fill)] px-3 py-1 text-[11px] font-semibold text-muted">Pronto</span>
        </BigRing>
        <div className="mt-8 flex flex-col items-center gap-2 text-center">
          <p className="flex items-center gap-2 text-lg font-semibold text-ink">
            <Dot color={color} /> {SUBJECT_INFO.get(subject)?.name}
          </p>
          <p className="max-w-xl truncate text-sm text-muted">{chosen?.source.label ?? activityLabel(activity)}</p>
          {block && (
            <p className="text-xs text-faint">
              Bloco {block.index + 1} · {hm(block.studied)} de {hm(block.minutes)} · faltam {hm(block.left)}
            </p>
          )}
        </div>
        <Btn variant="primary" className="mt-8 !h-14 w-full max-w-md !rounded-2xl !text-base" icon={<Play className="size-5 fill-current" />} onClick={start} loading={actions.pending}>
          Iniciar
        </Btn>
        <Btn className="mt-2.5 w-full max-w-md !rounded-2xl" icon={<Clock3 className="size-4" />} onClick={() => setManualOpen(true)}>
          Lançar tempo manual (sem cronômetro)
        </Btn>
        <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-sm text-ink">
          <Check2
            checked={fsPref}
            onChange={(on) => {
              setFsPref(on)
              writeFsPref(on)
            }}
            label="Abrir em tela cheia ao iniciar"
          />
          Abrir em tela cheia ao iniciar
        </label>
        <p className="mt-2 text-[11px] text-faint">Espaço pausa e continua · F tela cheia · Esc minimiza · {settings.sound ? 'som ligado' : 'som desligado'}</p>
      </Stage>
      {manualOpen && (
        <ManualTimeModal
          bx={bx}
          s={s}
          defaultSubject={subject}
          defaultMinutes={block?.left || minutes}
          onClose={() => setManualOpen(false)}
        />
      )}
    </div>
  )
}

/** Preferência deste aparelho: abrir o foco em tela cheia ao iniciar. */
const FS_KEY = 'evl:focus-fullscreen'
function readFsPref() {
  try {
    return localStorage.getItem(FS_KEY) !== '0'
  } catch {
    return true
  }
}
function writeFsPref(on: boolean) {
  try {
    localStorage.setItem(FS_KEY, on ? '1' : '0')
  } catch {
    /* só neste aparelho */
  }
}
function enterFullscreen() {
  const el = document.documentElement
  if (!document.fullscreenElement) el.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {})
}
function exitFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
}
function useIsFullscreen() {
  const [on, setOn] = useState(() => Boolean(document.fullscreenElement))
  useEffect(() => {
    const change = () => setOn(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])
  return on
}
/** Mantém a tela acesa enquanto o foco está na tela (quando o navegador permite). */
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: { release: () => Promise<void> } | null = null
    let cancelled = false
    const request = () =>
      (navigator as unknown as { wakeLock: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock
        .request('screen')
        .then((l) => {
          if (cancelled) l.release().catch(() => {})
          else lock = l
        })
        .catch(() => {})
    request()
    const again = () => document.visibilityState === 'visible' && request()
    document.addEventListener('visibilitychange', again)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', again)
      lock?.release().catch(() => {})
    }
  }, [active])
}

function Running({ bx, s, session }: { bx: Bx; s: Stats; session: SessionWithPauses }) {
  const actions = useSessionActions()
  const toast = useToast()
  const confirm = useConfirm()
  const settings = useSettings()
  const updateSettings = useUpdateSettings()
  const now = useNow(250, true)
  const paused = Boolean(openPause(session.pauses))
  const net = netSeconds(session, session.pauses, now)
  const phase = phaseStatus(session, session.pauses, now)
  const subject = session.subject_id ? bx.bxBySubject.get(session.subject_id) ?? null : null
  const key = cycleKeyOf(subject)
  const color = key ? CYCLE_COLOR[key] : 'var(--accent)'
  const block = key ? s.cycle.blocks.find((b) => b.subject === key && !b.done) : null
  const countdown = phase.phase && phase.remaining !== null
  const ring = countdown ? phase.elapsed / Math.max(1, phase.phase!.seconds) : block ? Math.min(1, (block.studied + net / 60) / block.minutes) : (net % 3600) / 3600
  const clock = countdown ? (phase.due ? `+${formatClock(phase.overtime)}` : formatClock(phase.remaining!)) : formatClock(net)
  const [immersive, setImmersive] = useState(readFsPref)
  const isFs = useIsFullscreen()
  useWakeLock(immersive && !paused)

  const toggle = () => (paused ? actions.resume(session) : actions.pause(session)).catch((e) => toast.error(e))
  const minimize = () => {
    exitFullscreen()
    setImmersive(false)
  }
  const expand = () => {
    setImmersive(true)
    enterFullscreen()
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'Space' && t.tagName !== 'BUTTON') {
        e.preventDefault()
        toggle()
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault()
        if (isFs) exitFullscreen()
        else expand()
      } else if (e.key === 'Escape' && immersive && !isFs) {
        setImmersive(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  // Saiu da tela cheia do navegador pelo Esc: continua no modo imersivo dentro do app.

  const discard = async () => {
    if (!(await confirm({ title: 'Descartar esta sessão?', message: 'O tempo não entra no ciclo nem no diário.', confirmLabel: 'Descartar', danger: true }))) return
    exitFullscreen()
    actions.discard(session).catch((e) => toast.error(e))
  }
  const finish = () => {
    exitFullscreen()
    actions.finish(session).catch((e) => toast.error(e))
  }

  const info = {
    subject: subject ? SUBJECT_INFO.get(subject)?.name ?? 'Estudo' : 'Estudo livre',
    content: session.source?.label ?? activityLabel(session.activity_type),
    activity: activityLabel(session.activity_type),
  }
  const caption = countdown
    ? phase.due
      ? 'Tempo concluído — continue ou finalize'
      : `líquido ${formatClock(net)}`
    : block
      ? `bloco ${block.index + 1} · ${hm(block.studied + net / 60)} de ${hm(block.minutes)}`
      : 'tempo líquido'

  const controls = (
    <>
      <div className="flex w-full max-w-xl flex-wrap justify-center gap-3">
        <Btn variant={paused ? 'primary' : 'ghost'} className="!h-14 min-w-44 flex-1 !rounded-2xl !text-base" icon={paused ? <Play className="size-5 fill-current" /> : <Pause className="size-5" />} onClick={toggle} loading={actions.pending}>
          {paused ? 'Continuar' : 'Pausar'}
        </Btn>
        <Btn variant={paused ? 'ghost' : 'primary'} className="!h-14 min-w-44 flex-1 !rounded-2xl !text-base" icon={<Square className="size-4 fill-current" />} onClick={finish} disabled={actions.pending}>
          Finalizar e salvar
        </Btn>
      </div>
      {phase.due && (
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Btn size="sm" onClick={() => actions.acknowledge(session).catch((e) => toast.error(e))}>
            Continuar estudando
          </Btn>
          {(session.mode === 'pomodoro' || session.mode === 'intervals') && (
            <Btn size="sm" variant="gold" onClick={() => actions.nextPhase(session).catch((e) => toast.error(e))}>
              {phase.phase?.kind === 'break' ? 'Voltar ao foco' : 'Iniciar pausa'}
            </Btn>
          )}
        </div>
      )}
      <button onClick={discard} className="mt-3 text-xs text-faint transition-colors hover:text-danger">
        Descartar sessão
      </button>
    </>
  )
  const status = (
    <span className={cn('rounded-full border px-3 py-1 text-[11px] font-semibold tracking-[0.14em] uppercase', paused ? 'border-line text-muted' : 'border-accent/40 bg-accent/10 text-accent')}>{paused ? 'Pausado' : phase.phase?.kind === 'break' ? 'Intervalo' : 'Focando'}</span>
  )
  const soundBtn = (
    <button className="bx-btn bx-btn-ghost bx-btn-sm !px-2.5" onClick={() => updateSettings.mutate({ sound: !settings.sound })} aria-label={settings.sound ? 'Desligar som' : 'Ligar som'} title={settings.sound ? 'Som ligado' : 'Som desligado'}>
      {settings.sound ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
    </button>
  )

  if (!immersive)
    return (
      <div className="mx-auto w-full max-w-[1320px] pb-10">
        <Stage color={color} running={!paused}>
          <div className="absolute top-4 right-4 flex gap-2">
            {soundBtn}
            <button className="bx-btn bx-btn-primary bx-btn-sm" onClick={expand} title="Tela cheia (F)">
              <Expand className="size-4" /> Tela cheia
            </button>
          </div>
          <div className="mb-6">{status}</div>
          <BigRing value={ring} color={phase.due ? 'var(--gold)' : color} size={380} pulse={!paused}>
            <span className={cn('bx-num font-mono leading-none font-semibold text-ink', clockSize(clock, false), paused && 'opacity-60')}>{clock}</span>
            <span className="mt-3 text-sm text-muted">{caption}</span>
          </BigRing>
          <div className="mt-8 flex flex-col items-center gap-1.5 text-center">
            <p className="flex items-center gap-2 text-xl font-semibold text-ink">
              <Dot color={color} /> {info.subject}
            </p>
            <p className="max-w-2xl truncate text-sm text-muted">
              {info.content} · {info.activity}
            </p>
          </div>
          <div className="mt-8 flex w-full flex-col items-center">{controls}</div>
        </Stage>
      </div>
    )

  return createPortal(
    <div className="fixed inset-0 z-[80] flex flex-col overflow-hidden bg-bg" role="dialog" aria-modal="true" aria-label="Modo foco em tela cheia">
      <Stage color={color} running={!paused} full>
        <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex min-w-0 items-center gap-3">
            <LogoMark className="size-8 shrink-0" />
            <div className="min-w-0 max-sm:hidden">
              <p className="text-[11px] font-semibold tracking-[0.16em] text-faint uppercase">Modo foco</p>
              <p className="truncate text-sm font-medium text-ink">{info.subject}</p>
            </div>
          </div>
          <span className="bx-num absolute left-1/2 -translate-x-1/2 text-sm font-medium text-muted max-sm:hidden">{new Date(now).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
          <div className="flex shrink-0 items-center gap-2">
            {soundBtn}
            <button className="bx-btn bx-btn-ghost bx-btn-sm !px-2.5" onClick={() => (isFs ? exitFullscreen() : enterFullscreen())} aria-label={isFs ? 'Sair da tela cheia do navegador' : 'Ocupar a tela toda'} title={isFs ? 'Sair da tela cheia (F)' : 'Tela cheia (F)'}>
              {isFs ? <Shrink className="size-4" /> : <Expand className="size-4" />}
            </button>
            <button className="bx-btn bx-btn-ghost bx-btn-sm" onClick={minimize} title="Voltar ao app (Esc)">
              <Minimize2 className="size-4" /> <span className="max-sm:hidden">Minimizar</span>
            </button>
          </div>
        </div>

        <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center overflow-y-auto pt-16 pb-4">
          <div className="mb-[2vh]">{status}</div>
          <BigRing value={ring} color={phase.due ? 'var(--gold)' : color} size={520} fluid="min(50vh, 84vw)" pulse={!paused}>
            <span className={cn('bx-num font-mono leading-none font-semibold text-ink', paused && 'opacity-60')} style={{ fontSize: clock.length > 6 ? 'clamp(38px, min(8.4vh, 11vw), 140px)' : 'clamp(52px, min(12vh, 16vw), 190px)' }}>
              {clock}
            </span>
            <span className="mt-[1.5vh] text-[clamp(12px,1.8vh,16px)] text-muted">{caption}</span>
          </BigRing>
          <div className="mt-[2.4vh] flex flex-col items-center gap-1.5 px-6 text-center">
            <p className="flex items-center gap-2 text-[clamp(18px,2.6vh,26px)] font-semibold text-ink">
              <Dot color={color} /> {info.subject}
            </p>
            <p className="max-w-3xl truncate text-[clamp(13px,1.8vh,16px)] text-muted">
              {info.content} · {info.activity}
            </p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {block && (
                <Chip>
                  <Dot color={color} className="!size-1.5" /> Bloco {block.index + 1} · faltam {hm(Math.max(0, block.left - net / 60))}
                </Chip>
              )}
              <Chip>Hoje {hm((s.time.todaySeconds + net) / 60)}</Chip>
              <Chip>Ciclo {Math.round(((s.cycle.done + Math.min(net / 60, block?.left ?? 0)) / s.cycle.total) * 100)}%</Chip>
            </div>
          </div>
          <div className="mt-[2.8vh] flex w-full flex-col items-center px-6">{controls}</div>
          <p className="mt-2 text-[11px] text-faint max-sm:hidden">Espaço pausa · F tela cheia · Esc minimiza</p>
        </div>
      </Stage>
    </div>,
    document.body,
  )
}

function Review({ bx, s, session }: { bx: Bx; s: Stats; session: SessionWithPauses }) {
  useEffect(() => exitFullscreen(), [])
  const actions = useSessionActions()
  const setTheory = useSetTheory()
  const toast = useToast()
  const confirm = useConfirm()
  const settings = useSettings()
  const net = netSeconds(session, session.pauses)
  const [subject, setSubject] = useState(session.subject_id ? (bx.bxBySubject.get(session.subject_id) ?? '') : '')
  const initialContent = session.topic_id
    ? (bx.pdfByTopic.get(session.topic_id) ?? '')
    : session.source?.id?.startsWith('bx:prova:')
      ? `prova:${session.source.id.slice(9)}`
      : session.source?.id?.startsWith('bx:rlm:')
        ? `rlm:${session.source.id.slice(7)}`
        : session.source?.id?.startsWith('bx:red:')
          ? `tema:${session.source.id.slice(7)}`
          : ''
  const [content, setContent] = useState(initialContent)
  const [activity, setActivity] = useState<ActivityType>(session.activity_type)
  const [pages, setPages] = useState('')
  const [videos, setVideos] = useState('')
  const [note, setNote] = useState(session.notes ?? '')
  const [adjust, setAdjust] = useState(0)
  const pdfKey = PDF.has(content) ? content : null
  const canMark = Boolean(pdfKey && !bx.theory(pdfKey))
  const [markTheory, setMarkTheory] = useState(false)
  const contents = subject ? contentsOf(bx, subject) : { label: '', items: [] }
  const key = cycleKeyOf(subject)
  const block = key ? s.cycle.blocks.find((b) => b.subject === key && !b.done) : null
  const total = Math.max(0, net + adjust * 60)

  const save = async () => {
    try {
      const res = await actions.confirm(session, {
        subject_id: subject ? (bx.subjectByBx.get(subject)?.id ?? null) : null,
        topic_id: pdfKey ? (bx.topicByPdf.get(pdfKey)?.id ?? null) : null,
        activity_type: activity,
        notes: encodeSessionNotes(Number(pages) || null, Number(videos) || null, note),
        adjustment_seconds: adjust * 60,
        scheduleReviews: [],
        completeReviewIds: [],
        cycleDecision: 'resume',
        timezone: settings.timezone,
      })
      if (markTheory && pdfKey) await setTheory.mutateAsync({ pdf: pdfKey, done: true, date: bx.today })
      if ((res as { saved?: boolean } | undefined)?.saved) toast.success(`Sessão salva: ${hm(total / 60)}${key ? ` em ${CYCLE_LABEL[key]}` : ''}.`)
    } catch (e) {
      toast.error(e)
    }
  }
  const discard = async () => {
    if (!(await confirm({ title: 'Descartar esta sessão?', message: 'O tempo não entra no ciclo nem no diário.', confirmLabel: 'Descartar', danger: true }))) return
    actions.discard(session).catch((e) => toast.error(e))
  }

  return (
    <div className="mx-auto grid w-full max-w-[1100px] gap-5 pb-10 lg:grid-cols-[1fr_360px]">
      <Panel title="Finalizar e salvar" subtitle="Confira o que você estudou. Páginas, vídeos e anotação aparecem no Diário.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field2 label="Matéria">
            <select className="bx-input" value={subject} onChange={(e) => (setSubject(e.target.value), setContent(''))}>
              <option value="">Sem matéria</option>
              {ALL_SUBJECTS.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </Field2>
          <Field2 label="Atividade">
            <select className="bx-input" value={activity} onChange={(e) => setActivity(e.target.value as ActivityType)}>
              {ACTIVITIES.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </select>
          </Field2>
          {contents.items.length > 0 && (
            <Field2 label="Conteúdo" className="sm:col-span-2">
              <select className="bx-input" value={content} onChange={(e) => setContent(e.target.value)}>
                <option value="">Sem conteúdo específico</option>
                {contents.items.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.label}
                  </option>
                ))}
              </select>
            </Field2>
          )}
          <Field2 label="Páginas lidas">
            <input className="bx-input" inputMode="numeric" value={pages} onChange={(e) => setPages(e.target.value.replace(/\D/g, ''))} placeholder="0" />
          </Field2>
          <Field2 label="Vídeos assistidos">
            <input className="bx-input" inputMode="numeric" value={videos} onChange={(e) => setVideos(e.target.value.replace(/\D/g, ''))} placeholder="0" />
          </Field2>
          <Field2 label="Anotação" className="sm:col-span-2">
            <textarea className="bx-input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: parei na página 27" />
          </Field2>
          <Field2 label="Ajuste manual (min)" hint="Use se esqueceu de pausar ou estudou sem o cronômetro.">
            <input className="bx-input" type="number" value={adjust} onChange={(e) => setAdjust(Math.round(Number(e.target.value) || 0))} />
          </Field2>
          {canMark && (
            <label className="flex items-center gap-3 self-end rounded-xl border border-line bg-[var(--fill)] p-3 text-sm text-ink">
              <Check2 checked={markTheory} onChange={setMarkTheory} label="Marcar teoria do PDF como concluída" />
              Terminei este PDF (libera o rodízio)
            </label>
          )}
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <button onClick={discard} className="flex items-center gap-1.5 text-xs text-faint hover:text-danger">
            <Trash2 className="size-3.5" /> Descartar
          </button>
          <Btn variant="primary" icon={<Check className="size-4" />} onClick={save} loading={actions.pending || setTheory.isPending}>
            Salvar sessão
          </Btn>
        </div>
      </Panel>
      <div className="space-y-4">
        <div className="bx-hero flex flex-col items-center p-6 text-center">
          <p className="bx-kicker">Tempo líquido</p>
          <p className="bx-num mt-3 font-mono text-[56px] leading-none font-semibold text-ink">{formatClock(total)}</p>
          {block && (
            <>
              <p className="mt-4 text-xs text-muted">
                Bloco {block.index + 1} · {CYCLE_LABEL[key!]}
              </p>
              <Bar className="mt-2 w-full" value={(block.studied + total / 60) / block.minutes} color={CYCLE_COLOR[key!]} />
              <p className="mt-2 text-xs text-faint">
                {hm(Math.min(block.minutes, block.studied + total / 60))} de {hm(block.minutes)} depois de salvar
              </p>
            </>
          )}
        </div>
        <CycleMini s={s} />
      </div>
    </div>
  )
}

function CycleMini({ s }: { s: Stats }) {
  const next = s.cycle.next
  return (
    <Panel title="Ciclo" action={<Chip>{s.cycle.blocks.filter((b) => b.done).length} de {s.cycle.blocks.length} blocos</Chip>}>
      {next ? (
        <>
          <p className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Dot color={CYCLE_COLOR[next.subject]} /> Próximo: bloco {next.index + 1} · {CYCLE_LABEL[next.subject]}
          </p>
          <Bar className="mt-3" value={next.studied / next.minutes} color={CYCLE_COLOR[next.subject]} />
          <p className="mt-1.5 text-xs text-muted">
            {hm(next.studied)} de {hm(next.minutes)} · faltam {hm(next.left)}
          </p>
        </>
      ) : (
        <p className="text-sm text-muted">Ciclo completo. Reinicie na tela Ciclo.</p>
      )}
      <div className="mt-4 flex items-center justify-between text-xs text-muted">
        <span>Ciclo inteiro</span>
        <span className="bx-num">
          {hm(s.cycle.done)} de {hm(s.cycle.total)}
        </span>
      </div>
      <Bar className="mt-1.5" value={s.cycle.done / s.cycle.total} />
      <div className="mt-4 flex items-center justify-between text-xs text-muted">
        <span>Hoje</span>
        <span className="bx-num text-ink">{hm(s.time.todaySeconds / 60)}</span>
      </div>
    </Panel>
  )
}

function Stage({ children, color, running, full }: { children: React.ReactNode; color: string; running: boolean; full?: boolean }) {
  const particles = useMemo(() => Array.from({ length: 22 }, (_, i) => ({ left: `${(i * 37) % 100}%`, delay: `${(i * 0.7) % 9}s`, dur: `${7 + (i % 5)}s`, bottom: `${(i * 13) % 30}%` })), [])
  return (
    <div className={cn('bx-focus-stage relative flex flex-col items-center justify-center', full ? 'h-dvh w-full !rounded-none !border-0 px-0 py-0' : 'min-h-[640px] px-6 py-10')} data-running={running} style={{ ['--stage' as string]: color }}>
      <span className="bx-orb top-1/3 left-1/2 size-[420px] -translate-x-1/2 -translate-y-1/2" style={{ background: color, opacity: running ? 0.16 : 0.08, transition: 'opacity 600ms' }} aria-hidden />
      {running && particles.map((p, i) => <span key={i} className="bx-particle" style={{ left: p.left, bottom: p.bottom, animationDelay: p.delay, animationDuration: p.dur, background: color }} aria-hidden />)}
      <div className={cn('relative flex w-full flex-col items-center', full && 'h-full')}>{children}</div>
    </div>
  )
}

function BigRing({ value, color, size, children, pulse, fluid }: { value: number; color: string; size: number; children: React.ReactNode; pulse?: boolean; fluid?: string }) {
  const stroke = 14
  const r = (size - stroke) / 2 - 10
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, value))
  const ticks = Array.from({ length: 60 }, (_, i) => i)
  return (
    <div className="relative" style={fluid ? { width: fluid, height: fluid } : { width: size, height: size, maxWidth: '86vw', maxHeight: '86vw' }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 size-full -rotate-90" aria-hidden>
        {ticks.map((i) => {
          const a = (i / 60) * Math.PI * 2
          const r1 = size / 2 - 2
          const r2 = r1 - (i % 5 === 0 ? 8 : 4)
          return <line key={i} x1={size / 2 + r1 * Math.cos(a)} y1={size / 2 + r1 * Math.sin(a)} x2={size / 2 + r2 * Math.cos(a)} y2={size / 2 + r2 * Math.sin(a)} stroke="var(--border-strong)" strokeWidth={i % 5 === 0 ? 1.5 : 1} opacity={i / 60 <= v ? 0.9 : 0.35} />
        })}
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={stroke} />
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
          className="bx-glow"
          style={{ transition: 'stroke-dashoffset 400ms linear', filter: pulse ? `drop-shadow(0 0 10px ${color}) drop-shadow(0 0 28px ${color})` : `drop-shadow(0 0 6px ${color})` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  )
}
