import { useMemo, useState } from 'react'
import { BookOpen, Clapperboard, Clock3, Flame } from 'lucide-react'
import { useToast } from '@/components/ui/feedback'
import { addDays, eachDay, formatTime } from '@/lib/time'
import { cn } from '@/lib/cn'
import { BxGate } from './Gate'
import { useUpdateBx, type Bx } from './data'
import type { Stats } from './stats'
import { PDF, SUBJECT_INFO, dm, dow, hm, planWeek } from './model'
import { Bar, Btn, Check2, Dot, Page, Panel, Pct, Stat } from './ui'
import { ManualTimeModal } from './ManualTimeModal'

export default function DiarioPage() {
  return <BxGate>{(bx, s) => <Diario bx={bx} s={s} />}</BxGate>
}

const ACT: Record<string, string> = { theory: 'Teoria', questions: 'Questões', review: 'Revisão', video: 'Vídeo', reading: 'Leitura', mock_exam: 'Simulado', flashcards: 'Flashcards', other: 'Outro' }

function Diario({ bx, s }: { bx: Bx; s: Stats }) {
  const [tab, setTab] = useState<'dias' | 'sessoes'>('dias')
  const [manualOpen, setManualOpen] = useState(false)
  const update = useUpdateBx()
  const toast = useToast()
  const { cfg, today } = bx

  const qByDay = useMemo(() => {
    const m = new Map<string, { q: number; c: number }>()
    const add = (d: string, q: number, c: number) => {
      const cur = m.get(d) ?? { q: 0, c: 0 }
      cur.q += q
      cur.c += c
      m.set(d, cur)
    }
    for (const r of bx.groups.values()) add(r.date, r.total, r.correct)
    for (const r of bx.avulsas) add(r.date, r.total, r.correct)
    for (const r of bx.provas.values()) add(r.date, r.total, r.correct)
    for (const r of bx.provasRlm.values()) add(r.date, r.total, r.correct)
    for (const r of bx.sims.values()) add(r.date, r.total, r.correct)
    return m
  }, [bx])

  const days = useMemo(() => {
    const list = eachDay(cfg.start, today < cfg.start ? cfg.start : today)
    let run = 0
    return list.map((d) => {
      const seconds = s.time.secondsByDay.get(d) ?? 0
      const manual = Boolean(bx.bx.diary[d]?.studied)
      const counted = seconds >= cfg.dayMinutes * 60 || manual
      run = counted ? run + 1 : d === today ? run : 0
      return { d, seconds, manual, counted, run: counted ? run : 0, q: qByDay.get(d), note: bx.bx.diary[d]?.note ?? '' }
    }).reverse()
  }, [cfg, today, s.time.secondsByDay, bx.bx.diary, qByDay])

  const setDay = (d: string, patch: { studied?: boolean; note?: string }) =>
    update.mutate((x) => ({ ...x, diary: { ...x.diary, [d]: { ...x.diary[d], ...patch } } }), { onError: (e) => toast.error(e) })

  const sessions = [...bx.studies].sort((a, b) => b.start - a.start)
  const pages = bx.studies.reduce((t, x) => t + x.pages, 0)
  const vids = bx.studies.reduce((t, x) => t + x.videos, 0)

  return (
    <Page
      kicker="Sequência de estudo"
      title="Diário"
      subtitle={`As horas vêm sozinhas do cronômetro ou do lançamento manual. Estudou sem marcar o tempo? Marque "Estudei". Um dia conta na sequência com ${cfg.dayMinutes} min ou mais.`}
      actions={
        <Btn variant="primary" icon={<Clock3 className="size-4" />} onClick={() => setManualOpen(true)}>
          Lançar tempo manual
        </Btn>
      }
    >
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Sequência atual" value={<span className="flex items-center gap-2"><Flame className="size-6 text-[var(--streak)]" />{s.streak.current}</span>} hint={`meta ${cfg.streakGoal} dias`} accent="#fb923c">
          <Bar value={s.streak.current / cfg.streakGoal} color="#fb923c" />
        </Stat>
        <Stat label="Recorde" value={s.streak.best} hint="dias seguidos" />
        <Stat label="Dias estudados" value={s.time.daysStudied} hint={`de ${s.plan.elapsed} dias do plano`} />
        <Stat label="Horas totais" value={hm(s.time.totalSeconds / 60)} hint={`média ${hm(s.time.avgPerDay / 60)} por dia estudado`} accent="var(--accent)" />
        <Stat label="Leitura e vídeos" value={pages} hint={`páginas · ${vids} vídeos`} icon={<BookOpen />} />
      </div>

      <div className="app-tabs flex gap-1">
        {(
          [
            ['dias', 'Dias'],
            ['sessoes', 'Sessões do cronômetro'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} aria-current={tab === k ? 'page' : undefined} className={cn('rounded-[10px] px-3.5 py-1.5 text-[13px] font-medium', tab === k ? 'bg-surface-3 text-ink' : 'text-muted hover:text-ink')}>
            {l}
          </button>
        ))}
      </div>

      {tab === 'dias' ? (
        <Panel pad={false}>
          <div className="overflow-x-auto px-2 py-2">
            <table className="bx-table min-w-[900px]">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Semana</th>
                  <th className="w-56">Horas</th>
                  <th className="text-right">Questões</th>
                  <th className="text-right">%</th>
                  <th className="text-center">Estudei</th>
                  <th className="text-center">Contou</th>
                  <th className="text-right">Sequência</th>
                  <th>Observação</th>
                </tr>
              </thead>
              <tbody>
                {days.map((r) => (
                  <tr key={r.d} className={cn(r.d === today && '[&>td]:bg-[var(--gold-soft)]')}>
                    <td className="whitespace-nowrap">
                      <span className="bx-num font-medium text-ink">{dm(r.d)}</span> <span className="text-xs text-muted">{dow(r.d)}</span>
                    </td>
                    <td className="bx-num text-muted">{planWeek(cfg, r.d) ? `S${planWeek(cfg, r.d)}` : 'Aquec.'}</td>
                    <td>
                      <div className="flex items-center gap-2">
                        <Bar className="flex-1" value={r.seconds / (5 * 3600)} />
                        <span className={cn('bx-num w-12 text-right text-xs', r.seconds ? 'text-ink' : 'text-faint')}>{r.seconds ? hm(r.seconds / 60) : '—'}</span>
                      </div>
                    </td>
                    <td className="bx-num text-right text-muted">{r.q?.q ?? '—'}</td>
                    <td className="text-right">{r.q ? <Pct value={r.q.c / r.q.q} cfg={cfg} /> : <span className="text-faint">—</span>}</td>
                    <td className="text-center">
                      <Check2 checked={r.manual} onChange={(on) => setDay(r.d, { studied: on })} label="Estudei sem cronômetro" />
                    </td>
                    <td className={cn('text-center', r.counted ? 'text-accent' : 'text-faint')}>{r.counted ? '✓' : '—'}</td>
                    <td className="bx-num text-right">{r.run ? <span className="font-semibold text-[var(--streak)]">{r.run}</span> : <span className="text-faint">0</span>}</td>
                    <td className="min-w-[220px]">
                      <NoteInput value={r.note} onSave={(note) => setDay(r.d, { note })} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : (
        <Panel pad={false} title="Sessões do cronômetro" subtitle={`${sessions.length} sessões desde ${dm(cfg.start)} · o antigo "Log Estudo"`}>
          {sessions.length === 0 ? (
            <p className="p-5 text-sm text-muted">Nenhuma sessão ainda.</p>
          ) : (
            <div className="overflow-x-auto px-2 pb-2">
              <table className="bx-table min-w-[980px]">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Horário</th>
                    <th>Matéria</th>
                    <th>Atividade</th>
                    <th className="text-right">Tempo</th>
                    <th>Conteúdo</th>
                    <th className="text-right">Pág.</th>
                    <th className="text-right">
                      <Clapperboard className="ml-auto size-3.5" />
                    </th>
                    <th>Anotação</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((x) => {
                    const info = SUBJECT_INFO.get(x.subject ?? '')
                    return (
                      <tr key={x.id}>
                        <td className="whitespace-nowrap">
                          <span className="bx-num text-ink">{dm(x.day)}</span> <span className="text-xs text-muted">{dow(x.day)}</span>
                        </td>
                        <td className="bx-num text-xs whitespace-nowrap text-muted">
                          {formatTime(x.start, bx.tz)}–{formatTime(x.end, bx.tz)}
                        </td>
                        <td>
                          <span className="flex items-center gap-2 text-ink">
                            {info && <Dot color={info.color} />} {info?.short ?? 'Outra matéria'}
                          </span>
                        </td>
                        <td className="text-xs text-muted">{ACT[x.activity] ?? x.activity}</td>
                        <td className="bx-num text-right font-semibold text-ink">{hm(x.seconds / 60)}</td>
                        <td className="max-w-[260px] truncate text-xs text-muted">{x.pdf ? PDF.get(x.pdf)?.title : (x.sourceLabel ?? '—')}</td>
                        <td className="bx-num text-right text-muted">{x.pages || '—'}</td>
                        <td className="bx-num text-right text-muted">{x.videos || '—'}</td>
                        <td className="max-w-[240px] truncate text-xs text-muted" title={x.text}>
                          {x.text}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
      <p className="text-center text-[11px] text-faint">Plano de {dm(cfg.start)} a {dm(addDays(cfg.end, 0))} · {s.plan.week ? `semana ${s.plan.week} de ${s.plan.weeks}` : 'aquecimento'}</p>
      {manualOpen && <ManualTimeModal bx={bx} s={s} onClose={() => setManualOpen(false)} />}
    </Page>
  )
}

function NoteInput({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [text, setText] = useState(value)
  return (
    <input
      className="bx-input !h-8 !border-transparent !bg-transparent text-xs hover:!border-[var(--border)] focus:!border-[color-mix(in_srgb,var(--accent)_55%,transparent)]"
      value={text}
      placeholder="—"
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text !== value && onSave(text.trim())}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  )
}
