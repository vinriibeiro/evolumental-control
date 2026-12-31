import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FileText, PlayCircle, Trash2 } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useConfirm, useToast } from '@/components/ui/feedback'
import { cn } from '@/lib/cn'
import { BxGate } from './Gate'
import { useSaveNumbered, type Bx, type RecMeta } from './data'
import type { Stats } from './stats'
import { PROVAS, PROVAS_RLM, SRC, dm, packMeta, pct, qcProvaLink, qcTrackLink, unpackMeta } from './model'
import { Btn, Check2, Chip, Ext, Field2, Line, Page, Panel, Pct, Stat } from './ui'

export default function ProvasPage() {
  return <BxGate>{(bx, s) => <Provas bx={bx} s={s} />}</BxGate>
}

type Prova = (typeof PROVAS)[number]
type Track = 'port' | 'rlm'

const META: Record<
  Track,
  {
    label: string
    kicker: string
    title: string
    subtitle: string
    accent: string
    prefix: string
    subjectId: 'port' | 'rlm'
    list: Prova[]
  }
> = {
  port: {
    label: 'Português',
    kicker: 'Provas FGV · Língua Portuguesa',
    title: 'Provas FGV',
    subtitle: 'Português e RLM por provas anteriores da FGV. Faça só as questões indicadas na faixa, cronometrando. O % sai sozinho e entra no Painel.',
    accent: 'var(--gold)',
    prefix: SRC.prova,
    subjectId: 'port',
    list: PROVAS,
  },
  rlm: {
    label: 'RLM',
    kicker: 'Provas FGV · Raciocínio Lógico-Matemático',
    title: 'Provas FGV',
    subtitle: '50 provas reais da FGV com link para resolver direto no QConcursos (sem precisar imprimir), além de caderno Tipo 1 e gabarito definitivo. O % entra no Painel e na projeção.',
    accent: '#818cf8',
    prefix: SRC.provaRlm,
    subjectId: 'rlm',
    list: PROVAS_RLM,
  },
}

function Provas({ bx, s }: { bx: Bx; s: Stats }) {
  const [params, setParams] = useSearchParams()
  const track: Track = params.get('materia') === 'rlm' ? 'rlm' : 'port'
  const setTrack = (t: Track) => setParams(t === 'rlm' ? { materia: 'rlm' } : {}, { replace: true })
  const meta = META[track]
  const records = track === 'rlm' ? bx.provasRlm : bx.provas
  const trackStats = track === 'rlm' ? s.rlm : s.port

  const [open, setOpen] = useState<Prova | null>(null)
  const save = useSaveNumbered()
  const toast = useToast()
  const confirm = useConfirm()
  const done = [...records.entries()].sort((a, b) => a[0] - b[0])
  const q = done.reduce((t, [, r]) => t + r.total, 0)
  const c = done.reduce((t, [, r]) => t + r.correct, 0)
  const next = trackStats.nextProva

  const undo = async (p: Prova) => {
    if (!(await confirm({ title: `Desmarcar "${p.name}"?`, message: 'O resultado registrado será apagado.', confirmLabel: 'Desmarcar', danger: true }))) return
    save.mutate({ source: meta.prefix + p.n, fields: null }, { onError: (e) => toast.error(e) })
  }

  return (
    <Page
      kicker={meta.kicker}
      title={meta.title}
      subtitle={meta.subtitle}
      actions={
        <div className="app-tabs flex gap-1 rounded-xl border border-line bg-[var(--fill)] p-1">
          {(['port', 'rlm'] as const).map((t) => {
            const count = t === 'port' ? s.port.provasDone : s.rlm.provasDone
            const total = META[t].list.length
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTrack(t)}
                aria-current={track === t ? 'page' : undefined}
                className={cn(
                  'rounded-[10px] px-3.5 py-1.5 text-[13px] font-medium transition-colors',
                  track === t ? 'bg-surface-3 text-ink shadow-xs' : 'text-muted hover:text-ink',
                )}
              >
                {META[t].label} <span className="bx-num ml-1 text-faint">{count}/{total}</span>
              </button>
            )
          })}
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <Stat label="Provas feitas" value={`${done.length}/${meta.list.length}`} accent={meta.accent} className="col-span-2 lg:col-span-1" />
        <Stat label="Questões feitas" value={q} />
        <Stat label="Acertos" value={c} />
        <Stat label="% médio" value={<Pct value={trackStats.provaAvg} cfg={bx.cfg} />} />
        <Stat label="Melhor" value={<Pct value={trackStats.provaBest} cfg={bx.cfg} />} />
        <Stat label="Tempo médio" value={trackStats.provaMinutes ? `${Math.round(trackStats.provaMinutes)} min` : '—'} />
      </div>

      {done.length > 1 && (
        <Panel title="Evolução" subtitle="% de acerto por prova, na ordem em que você fez">
          <Line points={done.map(([n, r]) => ({ label: `P${n}`, value: r.correct / r.total }))} goal={bx.cfg.goal} color={meta.accent} />
        </Panel>
      )}

      <Panel title={`As ${meta.list.length} provas de ${meta.label}`} subtitle={next ? `Próxima: ${next.n}. ${next.name}` : 'Todas feitas!'} pad={false}>
        <div className="overflow-x-auto px-2 pb-2">
          <table className="bx-table min-w-[1000px]">
            <thead>
              <tr>
                <th className="w-10">Nº</th>
                <th>Prova</th>
                <th>Faixa</th>
                <th className="text-right">Qtd</th>
                <th>Material</th>
                <th className="w-14 text-center">Feita</th>
                <th>Data</th>
                <th className="text-right">Acertos</th>
                <th className="text-right">%</th>
                <th className="text-right">Min</th>
                <th>Anotações</th>
              </tr>
            </thead>
            <tbody>
              {meta.list.map((p) => {
                const r = records.get(p.n)
                const m = unpackMeta<RecMeta>(r?.notes)
                const isNext = next?.n === p.n
                return (
                  <tr key={p.n} className={cn(isNext && '[&>td]:bg-[var(--gold-soft)]')}>
                    <td className="bx-num text-muted">{p.n}</td>
                    <td>
                      <button className="text-left font-medium text-ink hover:text-accent" onClick={() => setOpen(p)}>
                        {p.name}
                      </button>
                      {isNext && <Chip className="ml-2" color={meta.accent}>próxima</Chip>}
                    </td>
                    <td className="text-xs whitespace-nowrap text-muted">{p.range}</td>
                    <td className="bx-num text-right text-muted">{p.qtd}</td>
                    <td>
                      <div className="flex items-center gap-3 whitespace-nowrap">
                        <Ext href={qcProvaLink(p.name)} className="!text-accent" title={`Abrir ${p.name} no QConcursos`}>
                          QConcursos
                        </Ext>
                        <Ext href={p.caderno}>Caderno</Ext>
                        <Ext href={p.gabarito}>Gabarito</Ext>
                        {p.correcao && (
                          <a href={p.correcao} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12.5px] text-muted hover:text-danger" title="Correção no YouTube">
                            <PlayCircle className="size-3.5" />
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="text-center">
                      <Check2 checked={Boolean(r)} onChange={(on) => (on ? setOpen(p) : undo(p))} label={r ? 'Desmarcar prova' : 'Registrar prova'} />
                    </td>
                    <td className="bx-num text-muted">{r ? dm(r.date) : '—'}</td>
                    <td className="bx-num text-right text-ink">{r ? `${r.correct}/${r.total}` : '—'}</td>
                    <td className="text-right">{r ? <Pct value={r.correct / r.total} cfg={bx.cfg} /> : <span className="text-faint">—</span>}</td>
                    <td className="bx-num text-right text-muted">{m.m ?? '—'}</td>
                    <td className="max-w-[260px] truncate text-xs text-muted" title={m.o}>
                      {m.o ?? ''}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Panel>
      {open && <ProvaForm key={`${track}:${open.n}`} bx={bx} track={track} prova={open} onClose={() => setOpen(null)} />}
    </Page>
  )
}

function ProvaForm({ bx, track, prova, onClose }: { bx: Bx; track: Track; prova: Prova; onClose: () => void }) {
  const meta = META[track]
  const records = track === 'rlm' ? bx.provasRlm : bx.provas
  const save = useSaveNumbered()
  const toast = useToast()
  const r = records.get(prova.n)
  const m = unpackMeta<RecMeta>(r?.notes)
  const qtd = prova.qtd ?? r?.total ?? 10
  const [date, setDate] = useState(r?.date ?? bx.today)
  const [correct, setCorrect] = useState(r ? String(r.correct) : '')
  const [minutes, setMinutes] = useState(m.m ? String(m.m) : '')
  const [obs, setObs] = useState(m.o ?? '')
  const c = Number(correct)
  const submit = () => {
    if (correct === '' || c < 0 || c > qtd) return toast.error(`Acertos entre 0 e ${qtd}.`)
    save.mutate(
      {
        source: meta.prefix + prova.n,
        fields: { subject_id: bx.subjectByBx.get(meta.subjectId)!.id, topic_id: null, date, total: qtd, correct: c, wrong: qtd - c, board: 'FGV', exam: prova.name, notes: packMeta({ m: Number(minutes) || undefined, o: obs.trim() || undefined }) },
      },
      { onError: (e) => toast.error(e), onSuccess: () => (toast.success(`${prova.name}: ${pct(c / qtd)}`), onClose()) },
    )
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={prova.name}
      description={`Questões de ${meta.label} ${prova.range} · ${qtd} questões`}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          {r ? (
            <button
              className="flex items-center gap-1.5 text-xs text-faint hover:text-danger"
              onClick={() => save.mutate({ source: meta.prefix + prova.n, fields: null }, { onSuccess: onClose, onError: (e) => toast.error(e) })}
            >
              <Trash2 className="size-3.5" /> Apagar resultado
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
      <div className="mb-4 flex flex-wrap gap-3">
        <Ext href={qcProvaLink(prova.name)} className="!font-semibold !text-accent">
          Resolver prova no QConcursos
        </Ext>
        <Ext href={qcTrackLink(track, prova.name)}>
          Questões {meta.label} FGV
        </Ext>
        <Ext href={prova.caderno}>
          <FileText className="size-3.5" /> Caderno
        </Ext>
        <Ext href={prova.gabarito}>Gabarito</Ext>
        <Ext href={prova.correcao}>Correção no YouTube</Ext>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field2 label="Data">
          <input type="date" className="bx-input" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field2>
        <Field2 label={`Acertos (de ${qtd})`}>
          <input className="bx-input" inputMode="numeric" value={correct} onChange={(e) => setCorrect(e.target.value.replace(/\D/g, ''))} autoFocus />
        </Field2>
        <Field2 label="Tempo (min)">
          <input className="bx-input" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ''))} />
        </Field2>
        <Field2 label="Anotações (assuntos que errou)" className="sm:col-span-3">
          <textarea className="bx-input" rows={3} value={obs} onChange={(e) => setObs(e.target.value)} />
        </Field2>
      </div>
      {correct !== '' && c <= qtd && (
        <p className="mt-4 text-sm text-muted">
          Resultado: <Pct value={c / qtd} cfg={bx.cfg} /> · anote no Caderno de erros as questões que errou.
        </p>
      )}
    </Modal>
  )
}
