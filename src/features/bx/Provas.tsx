import { useState } from 'react'
import { FileText, PlayCircle, Trash2 } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useConfirm, useToast } from '@/components/ui/feedback'
import { cn } from '@/lib/cn'
import { BxGate } from './Gate'
import { useSaveNumbered, type Bx, type RecMeta } from './data'
import type { Stats } from './stats'
import { PROVAS, SRC, dm, packMeta, pct, unpackMeta } from './model'
import { Btn, Check2, Chip, Ext, Field2, Line, Page, Panel, Pct, Stat } from './ui'

export default function ProvasPage() {
  return <BxGate>{(bx, s) => <Provas bx={bx} s={s} />}</BxGate>
}
type Prova = (typeof PROVAS)[number]

function Provas({ bx, s }: { bx: Bx; s: Stats }) {
  const [open, setOpen] = useState<Prova | null>(null)
  const save = useSaveNumbered()
  const toast = useToast()
  const confirm = useConfirm()
  const done = [...bx.provas.entries()].sort((a, b) => a[0] - b[0])
  const q = done.reduce((t, [, r]) => t + r.total, 0)
  const c = done.reduce((t, [, r]) => t + r.correct, 0)
  const next = s.port.nextProva

  const undo = async (p: Prova) => {
    if (!(await confirm({ title: `Desmarcar "${p.name}"?`, message: 'O resultado registrado será apagado.', confirmLabel: 'Desmarcar', danger: true }))) return
    save.mutate({ source: SRC.prova + p.n, fields: null }, { onError: (e) => toast.error(e) })
  }

  return (
    <Page kicker="Provas FGV · Língua Portuguesa" title="Provas de português" subtitle="Faça só as questões de português indicadas na faixa, cronometrando. Registre acertos e tempo: o % sai sozinho e entra no Painel.">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <Stat label={`Provas feitas`} value={`${done.length}/${PROVAS.length}`} accent="var(--gold)" className="col-span-2 lg:col-span-1" />
        <Stat label="Questões feitas" value={q} />
        <Stat label="Acertos" value={c} />
        <Stat label="% médio" value={<Pct value={s.port.provaAvg} cfg={bx.cfg} />} />
        <Stat label="Melhor" value={<Pct value={s.port.provaBest} cfg={bx.cfg} />} />
        <Stat label="Tempo médio" value={s.port.provaMinutes ? `${Math.round(s.port.provaMinutes)} min` : '—'} />
      </div>

      {done.length > 1 && (
        <Panel title="Evolução" subtitle="% de acerto por prova, na ordem em que você fez">
          <Line points={done.map(([n, r]) => ({ label: `P${n}`, value: r.correct / r.total }))} goal={bx.cfg.goal} color="var(--gold)" />
        </Panel>
      )}

      <Panel title="As 50 provas" subtitle={next ? `Próxima: ${next.n}. ${next.name}` : 'Todas feitas!'} pad={false}>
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
              {PROVAS.map((p) => {
                const r = bx.provas.get(p.n)
                const m = unpackMeta<RecMeta>(r?.notes)
                const isNext = next?.n === p.n
                return (
                  <tr key={p.n} className={cn(isNext && '[&>td]:bg-[var(--gold-soft)]')}>
                    <td className="bx-num text-muted">{p.n}</td>
                    <td>
                      <button className="text-left font-medium text-ink hover:text-accent" onClick={() => setOpen(p)}>
                        {p.name}
                      </button>
                      {isNext && <Chip className="ml-2" color="var(--gold)">próxima</Chip>}
                    </td>
                    <td className="text-xs whitespace-nowrap text-muted">{p.range}</td>
                    <td className="bx-num text-right text-muted">{p.qtd}</td>
                    <td>
                      <div className="flex items-center gap-3 whitespace-nowrap">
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
      {open && <ProvaForm bx={bx} prova={open} onClose={() => setOpen(null)} />}
    </Page>
  )
}

function ProvaForm({ bx, prova, onClose }: { bx: Bx; prova: Prova; onClose: () => void }) {
  const save = useSaveNumbered()
  const toast = useToast()
  const r = bx.provas.get(prova.n)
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
        source: SRC.prova + prova.n,
        fields: { subject_id: bx.subjectByBx.get('port')!.id, topic_id: null, date, total: qtd, correct: c, wrong: qtd - c, board: 'FGV', exam: prova.name, notes: packMeta({ m: Number(minutes) || undefined, o: obs.trim() || undefined }) },
      },
      { onError: (e) => toast.error(e), onSuccess: () => (toast.success(`${prova.name}: ${pct(c / qtd)}`), onClose()) },
    )
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={prova.name}
      description={`Questões de português ${prova.range} · ${qtd} questões`}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          {r ? (
            <button
              className="flex items-center gap-1.5 text-xs text-faint hover:text-danger"
              onClick={() => save.mutate({ source: SRC.prova + prova.n, fields: null }, { onSuccess: onClose, onError: (e) => toast.error(e) })}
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
