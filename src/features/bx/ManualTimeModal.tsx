import { useState } from 'react'
import { Clock3 } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/feedback'
import { cn } from '@/lib/cn'
import { zonedTime } from '@/lib/time'
import type { ActivityType, SessionSource } from '@/types/db'
import { useAddManualStudy, type Bx } from './data'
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
  TEMAS,
  cycleKeyOf,
  hm,
} from './model'
import { Bar, Btn, Check2, Field2 } from './ui'

const ACTIVITIES: Array<{ value: ActivityType; label: string }> = [
  { value: 'theory', label: 'Teoria' },
  { value: 'questions', label: 'Questões' },
  { value: 'review', label: 'Revisão' },
  { value: 'video', label: 'Vídeo' },
  { value: 'reading', label: 'Leitura' },
  { value: 'mock_exam', label: 'Simulado' },
]

function contentsOf(bx: Bx, subject: string) {
  const sub = SUBJECT.get(subject)
  if (sub) {
    return sub.pdfs.map((p) => ({
      id: p.key,
      label: `${bx.theory(p.key) ? '✓ ' : ''}${p.title}`,
      source: { kind: 'pdf', id: p.key, label: p.title } as SessionSource,
    }))
  }
  if (subject === 'port') {
    return PROVAS.map((p) => ({
      id: `prova:${p.n}`,
      label: `${bx.provas.has(p.n) ? '✓ ' : ''}${p.n}. ${p.name}`,
      source: { kind: 'exercise', id: `bx:prova:${p.n}`, label: p.name } as SessionSource,
    }))
  }
  if (subject === 'rlm') {
    return PROVAS_RLM.map((p) => ({
      id: `rlm:${p.n}`,
      label: `${bx.provasRlm.has(p.n) ? '✓ ' : ''}${p.n}. ${p.name}`,
      source: { kind: 'exercise', id: `bx:rlm:${p.n}`, label: p.name } as SessionSource,
    }))
  }
  if (subject === 'red') {
    return TEMAS.map((t) => ({
      id: `tema:${t.n}`,
      label: `${t.n}. ${t.tema}`,
      source: { kind: 'exercise', id: `bx:red:${t.n}`, label: t.tema } as SessionSource,
    }))
  }
  return []
}

function defaultStartTime(tz: string, minutesAgo: number) {
  const d = new Date(Date.now() - Math.max(1, minutesAgo) * 60000)
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d)
  const h = parts.find((p) => p.type === 'hour')?.value ?? '08'
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00'
  return `${h === '24' ? '00' : h}:${m}`
}

export function ManualTimeModal({
  bx,
  s,
  defaultSubject,
  defaultMinutes,
  onClose,
}: {
  bx: Bx
  s: Stats
  defaultSubject?: string
  defaultMinutes?: number
  onClose: () => void
}) {
  const add = useAddManualStudy()
  const toast = useToast()
  const nextSub = s.cycle.next ? CYCLE_MEMBERS[s.cycle.next.subject][0] : 'port'
  const initSub = defaultSubject ?? nextSub
  const initMin = defaultMinutes ?? (s.cycle.next?.left || 60)

  const [subject, setSubject] = useState(initSub)
  const [content, setContent] = useState('')
  const [activity, setActivity] = useState<ActivityType>(initSub === 'port' || initSub === 'rlm' ? 'questions' : 'theory')
  const [day, setDay] = useState(bx.today)
  const [time, setTime] = useState(() => defaultStartTime(bx.tz, initMin))
  const [minutes, setMinutes] = useState(String(initMin))
  const [pages, setPages] = useState('')
  const [videos, setVideos] = useState('')
  const [note, setNote] = useState('')
  const [markTheory, setMarkTheory] = useState(false)

  const items = contentsOf(bx, subject)
  const chosen = items.find((i) => i.id === content)
  const pdfKey = PDF.has(content) ? content : null
  const canMark = Boolean(pdfKey && !bx.theory(pdfKey))
  const mins = Number(minutes)
  const key = cycleKeyOf(subject)
  const block = key ? s.cycle.blocks.find((b) => b.subject === key && !b.done) : null

  const applyPreset = (m: number) => {
    setMinutes(String(m))
    if (day === bx.today) setTime(defaultStartTime(bx.tz, m))
  }

  const submit = () => {
    if (!day || !time) return toast.error('Informe a data e o horário de início.')
    if (!Number.isInteger(mins) || mins < 1 || mins > 1440) return toast.error('Informe os minutos entre 1 e 1440.')
    const startedAt = zonedTime(day, time, bx.tz)
    add.mutate(
      {
        subject,
        pdf: pdfKey,
        activity,
        startedAt,
        minutes: mins,
        pages: Number(pages) || null,
        videos: Number(videos) || null,
        note,
        source: chosen?.source ?? null,
        markTheory: canMark && markTheory,
        day,
      },
      {
        onError: (e) => toast.error(e),
        onSuccess: () => {
          toast.success(`Tempo lançado: ${hm(mins)}${key ? ` em ${CYCLE_LABEL[key]}` : ''}.`)
          onClose()
        },
      },
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Lançar tempo manual"
      description="Estudou fora do cronômetro? Lance o tempo aqui — ele abate o bloco do ciclo e entra nas horas da semana e no Diário."
      footer={
        <div className="flex w-full justify-end gap-2">
          <Btn onClick={onClose}>Cancelar</Btn>
          <Btn variant="primary" icon={<Clock3 className="size-4" />} onClick={submit} loading={add.isPending}>
            Salvar {mins > 0 ? `(${hm(mins)})` : ''}
          </Btn>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field2 label="Matéria" className="sm:col-span-2">
          <select
            className="bx-input"
            value={subject}
            onChange={(e) => {
              const v = e.target.value
              setSubject(v)
              setContent('')
              setMarkTheory(false)
              if (v === 'port' || v === 'rlm') setActivity('questions')
            }}
          >
            {ALL_SUBJECTS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </Field2>

        {items.length > 0 && (
          <Field2 label="Conteúdo (opcional)" className="sm:col-span-2">
            <select className="bx-input" value={content} onChange={(e) => (setContent(e.target.value), setMarkTheory(false))}>
              <option value="">Sem conteúdo específico</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.label}
                </option>
              ))}
            </select>
          </Field2>
        )}

        <Field2 label="Tempo (minutos)" className="sm:col-span-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[30, 45, 60, 90, 120].map((m) => (
              <button key={m} type="button" onClick={() => applyPreset(m)} className={cn('bx-btn bx-btn-sm !rounded-full !px-3', mins === m ? 'bx-btn-primary' : 'bx-btn-ghost')}>
                {hm(m)}
              </button>
            ))}
            <input
              className="bx-input !h-8 !w-24 text-center"
              inputMode="numeric"
              aria-label="Minutos estudados"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ''))}
              autoFocus
            />
            <span className="text-xs text-muted">min</span>
          </div>
        </Field2>

        <Field2 label="Data">
          <input type="date" className="bx-input" max={bx.today} value={day} onChange={(e) => setDay(e.target.value)} />
        </Field2>
        <Field2 label="Horário de início" hint="Ajuste se houver outra sessão no mesmo horário.">
          <input type="time" className="bx-input" value={time} onChange={(e) => setTime(e.target.value)} />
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
        <div className="grid grid-cols-2 gap-2">
          <Field2 label="Páginas">
            <input className="bx-input" inputMode="numeric" value={pages} onChange={(e) => setPages(e.target.value.replace(/\D/g, ''))} placeholder="0" />
          </Field2>
          <Field2 label="Vídeos">
            <input className="bx-input" inputMode="numeric" value={videos} onChange={(e) => setVideos(e.target.value.replace(/\D/g, ''))} placeholder="0" />
          </Field2>
        </div>

        <Field2 label="Anotação (opcional)" className="sm:col-span-2">
          <input className="bx-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: estudei pelo PDF impresso / parei na p. 32" />
        </Field2>

        {canMark && (
          <label className="flex items-center gap-3 rounded-xl border border-line bg-[var(--fill)] p-3 text-sm text-ink sm:col-span-2">
            <Check2 checked={markTheory} onChange={setMarkTheory} label="Marcar teoria do PDF como concluída" />
            Terminei este PDF (libera o rodízio G1–G4)
          </label>
        )}
      </div>

      {block && mins > 0 && (
        <div className="mt-4 rounded-xl border border-line bg-[var(--fill)] p-3">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>
              Bloco {block.index + 1} · {CYCLE_LABEL[key!]}
            </span>
            <span className="bx-num text-ink">
              {hm(Math.min(block.minutes, block.studied + mins))} / {hm(block.minutes)}
            </span>
          </div>
          <Bar className="mt-2" value={(block.studied + mins) / block.minutes} color={CYCLE_COLOR[key!]} />
        </div>
      )}
    </Modal>
  )
}
