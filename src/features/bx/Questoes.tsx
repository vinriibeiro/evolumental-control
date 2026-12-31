import { useState } from 'react'
import { ListChecks, Pencil, Plus, Trash2 } from 'lucide-react'
import { useConfirm, useToast } from '@/components/ui/feedback'
import { addDays } from '@/lib/time'
import type { QuestionRecord } from '@/types/db'
import { BxGate } from './Gate'
import { useSaveAvulsa, type Bx, type RecMeta } from './data'
import type { Stats } from './stats'
import { ALL_SUBJECTS, PDF, SUBJECT, SUBJECT_INFO, dm, packMeta, pct, unpackMeta } from './model'
import { Bar, Btn, Dot, Empty, Field2, Page, Panel, Pct, Stat } from './ui'

export default function QuestoesPage() {
  return <BxGate>{(bx, s) => <Questoes bx={bx} s={s} />}</BxGate>
}

type Draft = { id?: string; date: string; subject: string; pdf: string; assunto: string; fonte: string; total: string; correct: string; minutes: string; obs: string }

function Questoes({ bx, s }: { bx: Bx; s: Stats }) {
  const save = useSaveAvulsa()
  const toast = useToast()
  const confirm = useConfirm()
  const empty = (): Draft => ({ date: bx.today, subject: 'port', pdf: '', assunto: '', fonte: 'QConcursos', total: String(bx.cfg.portPerDay), correct: '', minutes: '', obs: '' })
  const [draft, setDraft] = useState<Draft>(empty)
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))

  const rows = bx.avulsas
  const total = rows.reduce((t, r) => t + r.total, 0)
  const correct = rows.reduce((t, r) => t + r.correct, 0)
  const todayQ = rows.filter((r) => r.date === bx.today).reduce((t, r) => t + r.total, 0)
  const portToday = rows.filter((r) => r.date === bx.today && r.subject_id === bx.subjectByBx.get('port')?.id).reduce((t, r) => t + r.total, 0)

  // resumo por matéria: avulsas + rodízio do edital (português e RLM: provas + avulsas)
  const summary = ALL_SUBJECTS.filter((x) => x.id !== 'red').map((x) => {
    const sid = bx.subjectByBx.get(x.id)?.id
    const mine = rows.filter((r) => r.subject_id === sid)
    const st = s.subjects.find((m) => m.subject.id === x.id)
    const q = x.id === 'port' ? s.port.questions : x.id === 'rlm' ? s.rlm.questions : (st?.questions ?? 0)
    const c = x.id === 'port' ? s.port.correct : x.id === 'rlm' ? s.rlm.correct : (st?.correct ?? 0)
    const last7 = mine.filter((r) => r.date > addDays(bx.today, -7)).reduce((t, r) => t + r.total, 0)
    const lastDates = [...mine.map((r) => r.date), ...[...bx.groups.values()].filter((r) => r.subject_id === sid).map((r) => r.date)].sort()
    const last = lastDates.at(-1) ?? null
    const idle = last ? Math.round((Date.parse(bx.today) - Date.parse(last)) / 86400000) : null
    return { x, q, c, rate: q ? c / q : null, last7, last, idle }
  })
  const weakest = summary.filter((r) => r.q >= 10 && r.rate !== null).sort((a, b) => (a.rate ?? 0) - (b.rate ?? 0))[0]

  const submit = () => {
    const t = Number(draft.total)
    const c = Number(draft.correct)
    if (!t || t < 1) return toast.error('Informe quantas questões você fez.')
    if (draft.correct === '' || c < 0 || c > t) return toast.error('Acertos precisam estar entre 0 e o total.')
    const sid = bx.subjectByBx.get(draft.subject)?.id ?? null
    save.mutate(
      {
        id: draft.id,
        fields: {
          subject_id: sid,
          topic_id: draft.pdf ? (bx.topicByPdf.get(draft.pdf)?.id ?? null) : null,
          date: draft.date,
          total: t,
          correct: c,
          wrong: t - c,
          board: 'FGV',
          exam: draft.fonte || null,
          notes: packMeta({ a: draft.assunto || undefined, m: Number(draft.minutes) || undefined, o: draft.obs || undefined }),
        },
      },
      {
        onError: (e) => toast.error(e),
        onSuccess: () => {
          toast.success(draft.id ? 'Bateria atualizada.' : 'Bateria registrada.')
          setDraft((d) => ({ ...empty(), subject: d.subject, fonte: d.fonte, total: d.id ? empty().total : d.total }))
        },
      },
    )
  }
  const edit = (r: QuestionRecord) => {
    const m = unpackMeta<RecMeta>(r.notes)
    setDraft({
      id: r.id,
      date: r.date,
      subject: (r.subject_id && bx.bxBySubject.get(r.subject_id)) || 'port',
      pdf: (r.topic_id && bx.pdfByTopic.get(r.topic_id)) || '',
      assunto: m.a ?? '',
      fonte: r.exam ?? '',
      total: String(r.total),
      correct: String(r.correct),
      minutes: m.m ? String(m.m) : '',
      obs: m.o ?? '',
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const remove = async (r: QuestionRecord) => {
    if (!(await confirm({ title: 'Apagar esta bateria?', message: `${r.total} questões em ${dm(r.date)}.`, confirmLabel: 'Apagar', danger: true }))) return
    save.mutate({ id: r.id, fields: null }, { onError: (e) => toast.error(e) })
  }
  const pdfs = SUBJECT.get(draft.subject)?.pdfs ?? []

  return (
    <Page kicker="Fora do rodízio do Edital e das Provas" title="Questões avulsas" subtitle="Uma linha por bateria (QConcursos, TEC, listas). Entra no % de acerto do Painel: não repita aqui o que já lançou no rodízio G1–G4 ou em Provas.">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Questões feitas" value={total} accent="var(--accent)" />
        <Stat label="Acertos" value={correct} />
        <Stat label="% de acerto" value={<Pct value={total ? correct / total : null} cfg={bx.cfg} />} />
        <Stat label="Feitas hoje" value={todayQ} hint={`português ${portToday} de ${bx.cfg.portPerDay}`}>
          <Bar value={portToday / bx.cfg.portPerDay} color="var(--gold)" />
        </Stat>
        <Stat label="Matéria mais fraca" value={<span className="text-lg">{weakest ? weakest.x.short : '—'}</span>} hint={weakest ? `${pct(weakest.rate)} em ${weakest.q} questões` : 'precisa de 10+ questões'} />
      </div>

      <Panel title={draft.id ? 'Editar bateria' : 'Registrar bateria'} action={draft.id ? <Btn size="sm" onClick={() => setDraft(empty())}>Cancelar edição</Btn> : undefined}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <Field2 label="Data">
            <input type="date" className="bx-input" value={draft.date} onChange={(e) => set({ date: e.target.value })} />
          </Field2>
          <Field2 label="Matéria" className="lg:col-span-2">
            <select className="bx-input" value={draft.subject} onChange={(e) => set({ subject: e.target.value, pdf: '' })}>
              {ALL_SUBJECTS.filter((x) => x.id !== 'red').map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </Field2>
          {pdfs.length > 0 ? (
            <Field2 label="PDF (opcional)" className="lg:col-span-3">
              <select className="bx-input" value={draft.pdf} onChange={(e) => set({ pdf: e.target.value, assunto: e.target.value ? PDF.get(e.target.value)!.title : draft.assunto })}>
                <option value="">—</option>
                {pdfs.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.title}
                  </option>
                ))}
              </select>
            </Field2>
          ) : (
            <Field2 label="Assunto" className="lg:col-span-3">
              <input className="bx-input" value={draft.assunto} onChange={(e) => set({ assunto: e.target.value })} placeholder="Ex.: crase, concordância, interpretação" />
            </Field2>
          )}
          <Field2 label="Fonte">
            <input className="bx-input" value={draft.fonte} onChange={(e) => set({ fonte: e.target.value })} list="bx-fontes" />
            <datalist id="bx-fontes">
              <option value="QConcursos" />
              <option value="TEC Concursos" />
              <option value="Lista do Estratégia" />
              <option value="Gran" />
            </datalist>
          </Field2>
          <Field2 label="Questões">
            <input className="bx-input" inputMode="numeric" value={draft.total} onChange={(e) => set({ total: e.target.value.replace(/\D/g, '') })} />
          </Field2>
          <Field2 label="Acertos">
            <input className="bx-input" inputMode="numeric" value={draft.correct} onChange={(e) => set({ correct: e.target.value.replace(/\D/g, '') })} autoFocus={!draft.id} />
          </Field2>
          <Field2 label="Tempo (min)">
            <input className="bx-input" inputMode="numeric" value={draft.minutes} onChange={(e) => set({ minutes: e.target.value.replace(/\D/g, '') })} />
          </Field2>
          <Field2 label="Observação" className="lg:col-span-2">
            <input className="bx-input" value={draft.obs} onChange={(e) => set({ obs: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && submit()} />
          </Field2>
          <div className="flex items-end">
            <Btn variant="primary" className="w-full" icon={<Plus className="size-4" />} onClick={submit} loading={save.isPending}>
              {draft.id ? 'Salvar' : 'Registrar'}
            </Btn>
          </div>
        </div>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Panel title="Baterias" subtitle={`${rows.length} registros`} pad={false}>
          {rows.length === 0 ? (
            <Empty icon={<ListChecks />} title="Nenhuma bateria ainda">
              Registre aqui as questões que você faz fora do rodízio, como as 15 de português por dia.
            </Empty>
          ) : (
            <div className="max-h-[560px] overflow-auto px-2 pb-2">
              <table className="bx-table min-w-[640px]">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Matéria · assunto</th>
                    <th>Fonte</th>
                    <th className="text-right">Acertos</th>
                    <th className="text-right">%</th>
                    <th className="text-right">Min</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const m = unpackMeta<RecMeta>(r.notes)
                    const sub = r.subject_id ? bx.bxBySubject.get(r.subject_id) : null
                    return (
                      <tr key={r.id}>
                        <td className="bx-num text-muted">{dm(r.date)}</td>
                        <td>
                          <span className="flex items-center gap-2 text-ink">
                            <Dot color={SUBJECT_INFO.get(sub ?? '')?.color ?? 'var(--faint)'} />
                            <span className="truncate">{SUBJECT_INFO.get(sub ?? '')?.short ?? '—'}</span>
                          </span>
                          {(m.a || m.o) && <span className="block max-w-[280px] truncate text-[11px] text-faint">{[m.a, m.o].filter(Boolean).join(' · ')}</span>}
                        </td>
                        <td className="text-xs text-muted">{r.exam ?? '—'}</td>
                        <td className="bx-num text-right text-ink">
                          {r.correct}/{r.total}
                        </td>
                        <td className="text-right">
                          <Pct value={r.correct / r.total} cfg={bx.cfg} />
                        </td>
                        <td className="bx-num text-right text-muted">{m.m ?? '—'}</td>
                        <td className="text-right whitespace-nowrap">
                          <button className="bx-btn bx-btn-ghost bx-btn-sm !px-2" onClick={() => edit(r)} aria-label="Editar">
                            <Pencil className="size-3.5" />
                          </button>{' '}
                          <button className="bx-btn bx-btn-ghost bx-btn-sm !px-2 hover:!text-danger" onClick={() => remove(r)} aria-label="Apagar">
                            <Trash2 className="size-3.5" />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <Panel title="Resumo por matéria" subtitle="Rodízio + avulsas (Português e RLM: provas + avulsas)" pad={false}>
          <div className="overflow-x-auto px-2 pb-2">
            <table className="bx-table">
              <thead>
                <tr>
                  <th>Matéria</th>
                  <th className="text-right">Questões</th>
                  <th className="text-right">%</th>
                  <th className="text-right">7 dias</th>
                  <th className="text-right">Sem treinar</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((r) => (
                  <tr key={r.x.id}>
                    <td>
                      <span className="flex items-center gap-2 text-ink">
                        <Dot color={r.x.color} /> <span className="truncate">{r.x.short}</span>
                      </span>
                    </td>
                    <td className="bx-num text-right text-muted">{r.q}</td>
                    <td className="text-right">
                      <Pct value={r.rate} cfg={bx.cfg} />
                    </td>
                    <td className="bx-num text-right text-muted">{r.last7 || '—'}</td>
                    <td className={`bx-num text-right ${r.idle !== null && r.idle >= 7 ? 'text-danger' : 'text-muted'}`}>{r.idle === null ? '—' : `${r.idle}d`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </Page>
  )
}
