import { useState } from 'react'
import { PenLine, Plus, Trash2 } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/feedback'
import { cn } from '@/lib/cn'
import { BxGate } from './Gate'
import { useSaveNumbered, useSetRedPdf, type Bx, type RecMeta } from './data'
import type { Stats } from './stats'
import { RED_PDFS, SRC, TEMAS, dm, packMeta, unpackMeta } from './model'
import { Bar, Btn, Check2, Chip, Field2, Page, Panel, Ring, Stat } from './ui'

export default function RedacaoPage() {
  return <BxGate>{(bx, s) => <Redacao bx={bx} s={s} />}</BxGate>
}

type Tema = { n: number; week: number | string | null; tema: string; tipo: string | null; eixo: string | null }

function Redacao({ bx, s }: { bx: Bx; s: Stats }) {
  const setPdf = useSetRedPdf()
  const toast = useToast()
  const [open, setOpen] = useState<Tema | null>(null)
  const custom: Tema[] = [...bx.reds.entries()].filter(([n]) => !TEMAS.some((t) => t.n === n)).map(([n, r]) => ({ n, week: 'Seu tema', tema: r.exam ?? `Tema ${n}`, tipo: null, eixo: null }))
  const temas: Tema[] = [...TEMAS, ...custom].sort((a, b) => a.n - b.n)
  const nextN = Math.max(...temas.map((t) => t.n)) + 1
  const read = Object.keys(bx.bx.redPdfs).length

  return (
    <Page
      kicker="Discursiva FGV · Perfil 3: Inteligência de Dados"
      title="Discursiva"
      subtitle="Edital nº 01/2026: 2 questões discursivas de até 30 linhas (20 pontos cada, mínimo de 10 pontos por questão). Treine à mão, conte as linhas e se avalie nos três critérios. No cronômetro, use a matéria Discursiva."
      actions={
        <Btn icon={<Plus className="size-4" />} onClick={() => setOpen({ n: nextN, week: 'Seu tema', tema: '', tipo: 'Questão discursiva (30 linhas)', eixo: null })}>
          Tema próprio
        </Btn>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[1fr_1fr_1fr_1.6fr]">
        <Stat label={`Feitas (meta ${bx.cfg.essayGoal})`} value={s.redacao.done} accent="#c084fc">
          <Bar value={s.redacao.done / bx.cfg.essayGoal} color="#c084fc" />
        </Stat>
        <Stat label="Nota média" value={s.redacao.avg !== null ? Math.round(s.redacao.avg) : '—'} hint="de 0 a 100" />
        <Stat label="Última" value={s.redacao.last ? s.redacao.last[1].correct : '—'} hint={s.redacao.last ? dm(s.redacao.last[1].date) : undefined} />
        <div className="bx-panel bx-rise relative overflow-hidden p-5">
          <span className="bx-orb -top-10 -right-10 size-32" style={{ background: '#c084fc', opacity: 0.2 }} aria-hidden />
          <p className="bx-kicker">Próximo tema</p>
          <p className="relative mt-2 line-clamp-3 text-[15px] leading-snug font-semibold text-ink">{s.redacao.nextTema?.tema ?? 'Todos os temas feitos'}</p>
          {s.redacao.nextTema && (
            <Btn size="sm" variant="primary" className="relative mt-3" icon={<PenLine className="size-3.5" />} onClick={() => setOpen(s.redacao.nextTema as Tema)}>
              Registrar redação
            </Btn>
          )}
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[360px_1fr]">
        <Panel title="Teoria da discursiva" subtitle={`${read} de ${RED_PDFS.length} PDFs lidos`}>
          <div className="mb-4 flex justify-center">
            <Ring value={read / RED_PDFS.length} size={110} stroke={9} color="#c084fc">
              <span className="bx-num text-xl font-semibold text-ink">
                {read}/{RED_PDFS.length}
              </span>
            </Ring>
          </div>
          <ul className="space-y-2">
            {RED_PDFS.map((p) => {
              const date = bx.bx.redPdfs[String(p.n)]
              return (
                <li key={p.n} className="flex items-start gap-3 rounded-xl border border-line bg-[var(--fill)] p-3">
                  <Check2 checked={Boolean(date)} label={date ? 'Desmarcar leitura' : 'Marcar como lido'} onChange={(on) => setPdf(p.n, on ? bx.today : null).catch((e) => toast.error(e))} />
                  <span className="min-w-0">
                    <span className={cn('block text-[13px] leading-snug', date ? 'text-muted line-through decoration-[var(--border-strong)]' : 'text-ink')}>{p.title}</span>
                    {date && <span className="text-[11px] text-faint">lido em {dm(date)}</span>}
                  </span>
                </li>
              )
            })}
          </ul>
        </Panel>

        <Panel title="Temas para escrever" subtitle="Um por semana. Clique para registrar ou editar." pad={false}>
          <div className="divide-y divide-[var(--divider)]">
            {temas.map((t) => {
              const r = bx.reds.get(t.n)
              const m = unpackMeta<RecMeta>(r?.notes)
              const isNext = s.redacao.nextTema?.n === t.n
              return (
                <button key={t.n} onClick={() => setOpen(t)} className={cn('flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-[var(--fill-2)]', isNext && 'bg-[var(--gold-soft)]')}>
                  <span className={cn('bx-num flex size-10 shrink-0 items-center justify-center rounded-xl border text-sm font-semibold', r ? 'border-[#c084fc]/50 bg-[#c084fc]/15 text-[var(--essay)]' : 'border-line text-muted')}>{r ? r.correct : t.n}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] leading-snug font-medium text-ink">{t.tema}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                      <span>{typeof t.week === 'number' ? `Semana ${t.week}` : t.week}</span>
                      {t.tipo && <Chip>{t.tipo}</Chip>}
                      {t.eixo && <Chip>{t.eixo}</Chip>}
                      {r && (
                        <span className="text-faint">
                          · feita em {dm(r.date)}
                          {m.l ? ` · ${m.l} linhas` : ''}
                          {m.m ? ` · ${m.m} min` : ''}
                        </span>
                      )}
                    </span>
                  </span>
                  {isNext && <Chip color="var(--gold)">esta semana</Chip>}
                </button>
              )
            })}
          </div>
        </Panel>
      </div>
      {open && <RedForm bx={bx} tema={open} onClose={() => setOpen(null)} />}
    </Page>
  )
}

function RedForm({ bx, tema, onClose }: { bx: Bx; tema: Tema; onClose: () => void }) {
  const save = useSaveNumbered()
  const toast = useToast()
  const r = bx.reds.get(tema.n)
  const m = unpackMeta<RecMeta>(r?.notes)
  const custom = !TEMAS.some((t) => t.n === tema.n)
  const [d, setD] = useState({ text: tema.tema, date: r?.date ?? bx.today, minutes: m.m ? String(m.m) : '60', lines: m.l ? String(m.l) : '', c1: m.c1 !== undefined ? String(m.c1) : '', c2: m.c2 !== undefined ? String(m.c2) : '', c3: m.c3 !== undefined ? String(m.c3) : '', obs: m.o ?? '' })
  const set = (p: Partial<typeof d>) => setD((x) => ({ ...x, ...p }))
  const scores = [d.c1, d.c2, d.c3].map((x) => (x === '' ? null : Math.min(10, Number(x))))
  const ok = scores.every((x) => x !== null && Number.isFinite(x))
  const nota = ok ? Math.round(((scores as number[]).reduce((a, b) => a + b, 0) / 3) * 10) : null
  const submit = () => {
    if (custom && !d.text.trim()) return toast.error('Escreva o tema.')
    if (nota === null) return toast.error('Dê as três notas de 0 a 10.')
    save.mutate(
      {
        source: SRC.red + tema.n,
        fields: {
          subject_id: bx.subjectByBx.get('red')!.id,
          topic_id: null,
          date: d.date,
          total: 100,
          correct: nota,
          wrong: 0,
          board: 'FGV',
          exam: (custom ? d.text.trim() : tema.tema).slice(0, 200),
          notes: packMeta({ m: Number(d.minutes) || undefined, l: Number(d.lines) || undefined, c1: scores[0]!, c2: scores[1]!, c3: scores[2]!, o: d.obs.trim() || undefined }),
        },
      },
      { onError: (e) => toast.error(e), onSuccess: () => (toast.success(`Redação registrada: nota ${nota}.`), onClose()) },
    )
  }
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={custom && !r ? 'Redação com tema próprio' : 'Registrar redação'}
      description={!custom ? tema.tema : undefined}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          {r ? (
            <button className="flex items-center gap-1.5 text-xs text-faint hover:text-danger" onClick={() => save.mutate({ source: SRC.red + tema.n, fields: null }, { onSuccess: onClose })}>
              <Trash2 className="size-3.5" /> Apagar
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Btn onClick={onClose}>Cancelar</Btn>
            <Btn variant="primary" onClick={submit} loading={save.isPending}>
              Salvar
            </Btn>
          </div>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        {custom && (
          <Field2 label="Tema" className="sm:col-span-3">
            <input className="bx-input" value={d.text} onChange={(e) => set({ text: e.target.value })} autoFocus />
          </Field2>
        )}
        <Field2 label="Data">
          <input type="date" className="bx-input" value={d.date} onChange={(e) => set({ date: e.target.value })} />
        </Field2>
        <Field2 label="Tempo (min)">
          <input className="bx-input" inputMode="numeric" value={d.minutes} onChange={(e) => set({ minutes: e.target.value.replace(/\D/g, '') })} />
        </Field2>
        <Field2 label="Linhas">
          <input className="bx-input" inputMode="numeric" value={d.lines} onChange={(e) => set({ lines: e.target.value.replace(/\D/g, '') })} />
        </Field2>
        <Field2 label="Conteúdo (0–10)">
          <input className="bx-input" inputMode="decimal" value={d.c1} onChange={(e) => set({ c1: e.target.value.replace(/[^\d.]/g, '') })} />
        </Field2>
        <Field2 label="Estrutura (0–10)">
          <input className="bx-input" inputMode="decimal" value={d.c2} onChange={(e) => set({ c2: e.target.value.replace(/[^\d.]/g, '') })} />
        </Field2>
        <Field2 label="Língua (0–10)">
          <input className="bx-input" inputMode="decimal" value={d.c3} onChange={(e) => set({ c3: e.target.value.replace(/[^\d.]/g, '') })} />
        </Field2>
        <Field2 label="Observações" className="sm:col-span-3">
          <textarea className="bx-input" rows={3} value={d.obs} onChange={(e) => set({ obs: e.target.value })} />
        </Field2>
      </div>
      <div className="mt-4 flex items-center gap-3 rounded-xl border border-line bg-[var(--fill)] p-3">
        <span className="bx-kicker">Nota final</span>
        <span className="bx-num text-2xl font-semibold text-ink">{nota ?? '—'}</span>
        <span className="text-xs text-muted">média dos três critérios × 10</span>
      </div>
    </Modal>
  )
}
