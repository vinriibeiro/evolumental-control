import { useState } from 'react'
import { CalendarCheck2, Trash2, Trophy } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/feedback'
import { cn } from '@/lib/cn'
import { BxGate } from './Gate'
import { useSaveNumbered, type Bx, type RecMeta } from './data'
import type { Stats } from './stats'
import { SRC, dm, dow, packMeta, pct, unpackMeta } from './model'
import { Btn, Chip, Field2, Line, Page, Panel, Pct, Stat } from './ui'

export default function SimuladosPage() {
  return <BxGate>{(bx, s) => <Simulados bx={bx} s={s} />}</BxGate>
}

function Simulados({ bx, s }: { bx: Bx; s: Stats }) {
  const [open, setOpen] = useState<number | null>(null)
  const last = s.sims.list.at(-1)
  return (
    <Page
      kicker="Prova inteira, no horário da prova"
      title="Simulados"
      subtitle="A cada 2 semanas e semanais na reta final, sempre no domingo (as datas se ajustam à data da prova em Ajustes). Sem consulta, com tempo de prova. Depois, anote os erros no Caderno."
    >
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Feitos" value={`${s.sims.done}/${bx.cfg.mockCount}`} accent="var(--gold)" />
        <Stat label="Último" value={last ? <Pct value={last[1].correct / last[1].total} cfg={bx.cfg} /> : '—'} hint={last ? dm(last[1].date) : undefined} />
        <Stat label="Melhor" value={<Pct value={s.sims.best} cfg={bx.cfg} />} />
        <Stat label="Média" value={<Pct value={s.sims.avg} cfg={bx.cfg} />} />
        <Stat label="Próximo planejado" value={s.sims.next ? dm(s.sims.next.date) : '—'} hint={s.sims.next ? `${dow(s.sims.next.date)} · simulado ${s.sims.next.n}` : 'todos feitos'} accent="var(--accent)" />
      </div>

      <Panel title="Linha do tempo" subtitle="Clique em um simulado para registrar o resultado">
        <div className="relative overflow-x-auto pb-2">
          <div className="relative flex min-w-[720px] items-start justify-between px-4 pt-2">
            <div className="absolute top-[30px] right-8 left-8 h-px bg-[var(--border-strong)]" />
            {s.sims.schedule.map((date, i) => {
              const n = i + 1
              const r = bx.sims.get(n)
              const isNext = s.sims.next?.n === n
              const late = !r && date < bx.today
              return (
                <button key={n} onClick={() => setOpen(n)} className="group relative flex w-24 flex-col items-center gap-2 text-center">
                  <span
                    className={cn(
                      'relative z-10 flex size-14 items-center justify-center rounded-2xl border text-sm font-semibold transition-all group-hover:scale-105',
                      r ? 'border-accent/50 bg-accent/15 text-accent' : isNext ? 'border-[var(--gold)] bg-[var(--gold-soft)] text-gold' : late ? 'border-danger/40 text-danger' : 'border-line bg-surface-2 text-muted',
                    )}
                    style={isNext ? { boxShadow: '0 0 24px -6px var(--gold)' } : r ? { boxShadow: '0 0 20px -8px var(--accent)' } : undefined}
                  >
                    {r ? `${Math.round((r.correct / r.total) * 100)}%` : <Trophy className="size-5" />}
                  </span>
                  <span className="text-xs font-semibold text-ink">Simulado {n}</span>
                  <span className="text-[11px] text-muted">
                    {dow(date)} {dm(date)}
                  </span>
                  {isNext && <Chip color="var(--gold)">próximo</Chip>}
                </button>
              )
            })}
          </div>
        </div>
      </Panel>

      {s.sims.list.length > 0 && (
        <Panel title="Evolução">
          <Line points={s.sims.list.map(([n, r]) => ({ label: `S${n}`, value: r.correct / r.total }))} goal={bx.cfg.goal} />
        </Panel>
      )}

      <Panel title="Registros" pad={false}>
        <div className="overflow-x-auto px-2 pb-2">
          <table className="bx-table min-w-[860px]">
            <thead>
              <tr>
                <th>Nº</th>
                <th>Planejado</th>
                <th>Feito em</th>
                <th>Simulado (fonte)</th>
                <th className="text-right">Acertos</th>
                <th className="text-right">%</th>
                <th className="text-right">Min</th>
                <th className="text-right">Discursiva</th>
                <th>O que revisar</th>
              </tr>
            </thead>
            <tbody>
              {s.sims.schedule.map((date, i) => {
                const n = i + 1
                const r = bx.sims.get(n)
                const m = unpackMeta<RecMeta>(r?.notes)
                return (
                  <tr key={n} className="cursor-pointer" onClick={() => setOpen(n)}>
                    <td className="bx-num text-muted">{n}</td>
                    <td className="bx-num text-muted">{dm(date)}</td>
                    <td className="bx-num text-ink">{r ? dm(r.date) : '—'}</td>
                    <td className="text-ink">{r?.exam ?? <span className="text-faint">—</span>}</td>
                    <td className="bx-num text-right">{r ? `${r.correct}/${r.total}` : '—'}</td>
                    <td className="text-right">{r ? <Pct value={r.correct / r.total} cfg={bx.cfg} /> : '—'}</td>
                    <td className="bx-num text-right text-muted">{m.m ?? '—'}</td>
                    <td className="bx-num text-right text-muted">{m.d ?? '—'}</td>
                    <td className="max-w-[240px] truncate text-xs text-muted">{m.o ?? ''}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Panel>
      {open !== null && <SimForm bx={bx} n={open} planned={s.sims.schedule[open - 1]} onClose={() => setOpen(null)} />}
    </Page>
  )
}

function SimForm({ bx, n, planned, onClose }: { bx: Bx; n: number; planned?: string; onClose: () => void }) {
  const save = useSaveNumbered()
  const toast = useToast()
  const r = bx.sims.get(n)
  const m = unpackMeta<RecMeta>(r?.notes)
  const [d, setD] = useState({ date: r?.date ?? bx.today, fonte: r?.exam ?? '', total: r ? String(r.total) : '90', correct: r ? String(r.correct) : '', minutes: m.m ? String(m.m) : '', disc: m.d !== undefined ? String(m.d) : '', obs: m.o ?? '' })
  const set = (p: Partial<typeof d>) => setD((x) => ({ ...x, ...p }))
  const t = Number(d.total)
  const c = Number(d.correct)
  const submit = () => {
    if (!t || d.correct === '' || c > t) return toast.error('Informe questões e acertos (acertos ≤ questões).')
    save.mutate(
      {
        source: SRC.sim + n,
        fields: { subject_id: null, topic_id: null, date: d.date, total: t, correct: c, wrong: t - c, board: 'FGV', exam: d.fonte.trim() || `Simulado ${n}`, notes: packMeta({ m: Number(d.minutes) || undefined, d: d.disc === '' ? undefined : Number(d.disc), o: d.obs.trim() || undefined }) },
      },
      { onError: (e) => toast.error(e), onSuccess: () => (toast.success(`Simulado ${n}: ${pct(c / t)}`), onClose()) },
    )
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={`Simulado ${n}`}
      description={planned ? `Planejado para ${dow(planned)}, ${dm(planned)}` : undefined}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          {r ? (
            <button className="flex items-center gap-1.5 text-xs text-faint hover:text-danger" onClick={() => save.mutate({ source: SRC.sim + n, fields: null }, { onSuccess: onClose })}>
              <Trash2 className="size-3.5" /> Apagar
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Btn onClick={onClose}>Cancelar</Btn>
            <Btn variant="primary" icon={<CalendarCheck2 className="size-4" />} onClick={submit} loading={save.isPending}>
              Salvar
            </Btn>
          </div>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field2 label="Feito em">
          <input type="date" className="bx-input" value={d.date} onChange={(e) => set({ date: e.target.value })} />
        </Field2>
        <Field2 label="Simulado (fonte)" className="sm:col-span-2">
          <input className="bx-input" value={d.fonte} onChange={(e) => set({ fonte: e.target.value })} placeholder="Ex.: Estratégia · BACEN Inteligência de Dados #1" />
        </Field2>
        <Field2 label="Questões">
          <input className="bx-input" inputMode="numeric" value={d.total} onChange={(e) => set({ total: e.target.value.replace(/\D/g, '') })} />
        </Field2>
        <Field2 label="Acertos">
          <input className="bx-input" inputMode="numeric" value={d.correct} onChange={(e) => set({ correct: e.target.value.replace(/\D/g, '') })} autoFocus />
        </Field2>
        <Field2 label="Tempo (min)">
          <input className="bx-input" inputMode="numeric" value={d.minutes} onChange={(e) => set({ minutes: e.target.value.replace(/\D/g, '') })} />
        </Field2>
        <Field2 label="Discursiva (0–40)">
          <input className="bx-input" inputMode="numeric" value={d.disc} onChange={(e) => set({ disc: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
        </Field2>
        <Field2 label="O que revisar" className="sm:col-span-2">
          <input className="bx-input" value={d.obs} onChange={(e) => set({ obs: e.target.value })} />
        </Field2>
      </div>
    </Modal>
  )
}
