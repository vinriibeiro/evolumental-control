import { useMemo, useState } from 'react'
import { BookX, CheckCircle2, ExternalLink, Pencil, Plus, RotateCcw, Search, Trash2 } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useConfirm, useToast } from '@/components/ui/feedback'
import { addDays } from '@/lib/time'
import { cn } from '@/lib/cn'
import { BxGate } from './Gate'
import { useSaveErro, type Bx, type Erro } from './data'
import type { Stats } from './stats'
import { ALL_SUBJECTS, PDF, REASONS, SUBJECT, SUBJECT_INFO, dm, qcLink } from './model'
import { Bar, Btn, Chip, Dot, Empty, Field2, Page, Panel, Stat } from './ui'

export default function ErrosPage() {
  return <BxGate>{(bx, s) => <Erros bx={bx} s={s} />}</BxGate>
}

const TABS = ['Refazer hoje', 'Pendentes', 'Refeitas', 'Todos'] as const
type Tab = (typeof TABS)[number]
const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function Erros({ bx, s }: { bx: Bx; s: Stats }) {
  const save = useSaveErro()
  const toast = useToast()
  const confirm = useConfirm()
  const [tab, setTab] = useState<Tab>(s.erros.today.length ? 'Refazer hoje' : 'Pendentes')
  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState('')
  const [form, setForm] = useState<Erro | 'new' | null>(null)

  const list = useMemo(() => {
    const base = tab === 'Refazer hoje' ? s.erros.today : tab === 'Pendentes' ? bx.erros.filter((e) => !e.redone) : tab === 'Refeitas' ? bx.erros.filter((e) => e.redone) : bx.erros
    const q = norm(query)
    return base.filter((e) => (!subject || e.subject === subject) && (!q || norm([e.assunto, e.questao, e.regra, e.motivo, e.pdf ? PDF.get(e.pdf)?.title : ''].join(' ')).includes(q)))
  }, [tab, s.erros.today, bx.erros, query, subject])

  const counts = { 'Refazer hoje': s.erros.today.length, Pendentes: s.erros.pending, Refeitas: s.erros.redone, Todos: s.erros.total }
  const maxReason = Math.max(1, ...s.erros.reasons.map((r) => r.count))
  const bySubject = ALL_SUBJECTS.map((x) => ({ x, n: bx.erros.filter((e) => e.subject === x.id).length })).filter((r) => r.n > 0).sort((a, b) => b.n - a.n)
  const maxSub = Math.max(1, ...bySubject.map((r) => r.n))

  const redo = (e: Erro, redone: boolean) => save.mutate({ id: e.id, input: null, redone }, { onError: (x) => toast.error(x), onSuccess: () => redone && toast.success('Boa! Questão refeita.') })
  const remove = async (e: Erro) => {
    if (!(await confirm({ title: 'Apagar este erro?', message: e.questao || e.assunto, confirmLabel: 'Apagar', danger: true }))) return
    save.mutate({ id: e.id, input: null }, { onError: (x) => toast.error(x) })
  }

  return (
    <Page
      kicker="Toda questão errada vira uma linha"
      title="Caderno de erros"
      subtitle={`Anote o motivo e a regra certa com suas palavras. A questão volta para você refazer em ${bx.cfg.redoDays} dias. Ao refazer e acertar, marque Refeita.`}
      actions={
        <Btn variant="primary" icon={<Plus className="size-4" />} onClick={() => setForm('new')}>
          Anotar erro
        </Btn>
      }
    >
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Erros anotados" value={s.erros.total} accent="var(--danger)" />
        <Stat label="Refazer hoje" value={<span className={s.erros.today.length ? 'text-danger' : ''}>{s.erros.today.length}</span>} hint="incluindo atrasados" />
        <Stat label="Refeitas" value={s.erros.redone} hint={s.erros.total ? `${Math.round((s.erros.redone / s.erros.total) * 100)}% do caderno` : undefined} accent="var(--accent)" />
        <Stat label="Motivo mais comum" value={<span className="text-base leading-tight">{s.erros.reasons[0]?.count ? s.erros.reasons[0].reason : '—'}</span>} />
        <Stat label="Matéria com mais erros" value={<span className="text-base leading-tight">{s.erros.worstSubject ? SUBJECT_INFO.get(s.erros.worstSubject[0])?.short : '—'}</span>} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="app-tabs flex gap-1">
              {TABS.map((t) => (
                <button key={t} onClick={() => setTab(t)} aria-current={tab === t ? 'page' : undefined} className={cn('rounded-[10px] px-3.5 py-1.5 text-[13px] font-medium', tab === t ? 'bg-surface-3 text-ink' : 'text-muted hover:text-ink')}>
                  {t} <span className="bx-num ml-1 text-faint">{counts[t]}</span>
                </button>
              ))}
            </div>
            <div className="relative ml-auto min-w-52 flex-1 sm:flex-none">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
              <input className="bx-input !pl-9" placeholder="Buscar assunto, regra…" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <select className="bx-input !w-auto" value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Filtrar matéria">
              <option value="">Todas as matérias</option>
              {ALL_SUBJECTS.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.short}
                </option>
              ))}
            </select>
          </div>

          {list.length === 0 ? (
            <Panel>
              <Empty icon={<BookX />} title={tab === 'Refazer hoje' ? 'Nada para refazer hoje' : 'Nenhum erro aqui'}>
                {bx.erros.length === 0 ? 'Errou uma questão? Clique em "Anotar erro" e escreva a regra certa com suas palavras.' : 'Mude a aba ou o filtro para ver outros erros.'}
              </Empty>
            </Panel>
          ) : (
            <div className="space-y-3">
              {list.map((e) => {
                const due = !e.redone && e.redoOn <= bx.today
                const info = SUBJECT_INFO.get(e.subject ?? '')
                return (
                  <article key={e.id} className={cn('bx-panel bx-rise p-4 sm:p-5', due && '!border-[color-mix(in_srgb,var(--danger)_35%,transparent)]')}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                          {info && (
                            <span className="flex items-center gap-1.5 font-medium text-ink">
                              <Dot color={info.color} /> {info.short}
                            </span>
                          )}
                          <span>· {dm(e.date)}</span>
                          {e.motivo && <Chip color="var(--warning)">{e.motivo}</Chip>}
                          {e.redone ? <Chip color="var(--accent)">Refeita {e.redoneAt ? dm(e.redoneAt.slice(0, 10)) : ''}</Chip> : <Chip color={due ? 'var(--danger)' : undefined}>{due ? 'Refazer hoje' : `Refazer em ${dm(e.redoOn)}`}</Chip>}
                        </div>
                        <h3 className="mt-2 text-[15px] font-semibold text-ink">{e.assunto || (e.pdf ? PDF.get(e.pdf)?.title : '') || 'Questão'}</h3>
                        {e.questao && <p className="mt-0.5 text-xs text-muted">{e.questao}</p>}
                        {e.regra && <p className="mt-3 rounded-xl border-l-2 border-accent/60 bg-accent/[0.05] px-3 py-2 text-[13px] leading-relaxed text-ink/90">{e.regra}</p>}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {e.link && (
                          <a href={e.link} target="_blank" rel="noreferrer" className="bx-btn bx-btn-ghost bx-btn-sm" title="Abrir questão">
                            <ExternalLink className="size-3.5" />
                          </a>
                        )}
                        {e.redone ? (
                          <Btn size="sm" icon={<RotateCcw className="size-3.5" />} onClick={() => redo(e, false)}>
                            Reabrir
                          </Btn>
                        ) : (
                          <Btn size="sm" variant={due ? 'primary' : 'ghost'} icon={<CheckCircle2 className="size-3.5" />} onClick={() => redo(e, true)}>
                            Refiz e acertei
                          </Btn>
                        )}
                        <button className="bx-btn bx-btn-ghost bx-btn-sm !px-2" onClick={() => setForm(e)} aria-label="Editar">
                          <Pencil className="size-3.5" />
                        </button>
                        <button className="bx-btn bx-btn-ghost bx-btn-sm !px-2 hover:!text-danger" onClick={() => remove(e)} aria-label="Apagar">
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <Panel title="Mapa de erros" subtitle="Por que você erra">
            <div className="space-y-2.5">
              {s.erros.reasons.map((r) => (
                <div key={r.reason}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-ink">{r.reason}</span>
                    <span className="bx-num text-muted">{r.count}</span>
                  </div>
                  <Bar value={r.count / maxReason} color="var(--warning)" />
                </div>
              ))}
            </div>
          </Panel>
          <Panel title="Onde você erra">
            {bySubject.length === 0 ? (
              <p className="text-xs text-muted">Sem erros anotados.</p>
            ) : (
              <div className="space-y-2.5">
                {bySubject.map((r) => (
                  <div key={r.x.id}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="flex items-center gap-1.5 text-ink">
                        <Dot color={r.x.color} /> {r.x.short}
                      </span>
                      <span className="bx-num text-muted">{r.n}</span>
                    </div>
                    <Bar value={r.n / maxSub} color={r.x.color} />
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>

      {form && <ErroForm bx={bx} erro={form === 'new' ? null : form} onClose={() => setForm(null)} />}
    </Page>
  )
}

function ErroForm({ bx, erro, onClose }: { bx: Bx; erro: Erro | null; onClose: () => void }) {
  const save = useSaveErro()
  const toast = useToast()
  const [d, setD] = useState({
    date: erro?.date ?? bx.today,
    subject: erro?.subject ?? 'port',
    pdf: erro?.pdf ?? '',
    assunto: erro?.assunto ?? '',
    questao: erro?.questao ?? '',
    motivo: erro?.motivo ?? REASONS[0],
    regra: erro?.regra ?? '',
    link: erro?.link ?? '',
    redoOn: erro?.redoOn ?? addDays(bx.today, bx.cfg.redoDays),
  })
  const set = (p: Partial<typeof d>) => setD((x) => ({ ...x, ...p }))
  const pdfs = SUBJECT.get(d.subject)?.pdfs ?? []
  const kw = d.pdf ? PDF.get(d.pdf)?.kw : null
  const submit = () => {
    if (!d.assunto.trim() && !d.questao.trim() && !d.pdf) return toast.error('Diga ao menos o assunto ou a questão.')
    save.mutate(
      {
        id: erro?.id,
        input: {
          date: d.date,
          subjectId: bx.subjectByBx.get(d.subject)?.id ?? null,
          topicId: d.pdf ? (bx.topicByPdf.get(d.pdf)?.id ?? null) : null,
          assunto: d.assunto.trim() || (d.pdf ? PDF.get(d.pdf)!.title : ''),
          questao: d.questao.trim(),
          motivo: d.motivo,
          regra: d.regra.trim(),
          link: d.link.trim(),
          redoOn: d.redoOn,
        },
      },
      {
        onError: (e) => toast.error(e),
        onSuccess: () => {
          toast.success(erro ? 'Erro atualizado.' : `Anotado. Volta para você em ${dm(d.redoOn)}.`)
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
      persistent
      title={erro ? 'Editar erro' : 'Anotar questão errada'}
      description="Escreva a regra certa com suas palavras — é isso que faz o erro não se repetir."
      footer={
        <>
          <Btn onClick={onClose}>Cancelar</Btn>
          <Btn variant="primary" onClick={submit} loading={save.isPending}>
            Salvar
          </Btn>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field2 label="Data">
          <input type="date" className="bx-input" value={d.date} onChange={(e) => set({ date: e.target.value })} />
        </Field2>
        <Field2 label="Matéria">
          <select className="bx-input" value={d.subject} onChange={(e) => set({ subject: e.target.value, pdf: '' })}>
            {ALL_SUBJECTS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </Field2>
        {pdfs.length > 0 && (
          <Field2 label="PDF" className="sm:col-span-2">
            <select className="bx-input" value={d.pdf} onChange={(e) => set({ pdf: e.target.value })}>
              <option value="">—</option>
              {pdfs.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.title}
                </option>
              ))}
            </select>
          </Field2>
        )}
        <Field2 label="Assunto">
          <input className="bx-input" value={d.assunto} onChange={(e) => set({ assunto: e.target.value })} placeholder="Ex.: crase antes de pronome" autoFocus />
        </Field2>
        <Field2 label="Questão (nº, prova ou trecho)">
          <input className="bx-input" value={d.questao} onChange={(e) => set({ questao: e.target.value })} placeholder="Ex.: Q12 · DATAPREV 2026" />
        </Field2>
        <Field2 label="Motivo do erro">
          <select className="bx-input" value={d.motivo} onChange={(e) => set({ motivo: e.target.value })}>
            {REASONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </Field2>
        <Field2 label="Refazer em" hint={`Padrão: ${bx.cfg.redoDays} dias (Ajustes)`}>
          <input type="date" className="bx-input" value={d.redoOn} onChange={(e) => set({ redoOn: e.target.value })} />
        </Field2>
        <Field2 label="O que errei e qual é a regra certa" className="sm:col-span-2">
          <textarea className="bx-input" rows={4} value={d.regra} onChange={(e) => set({ regra: e.target.value })} placeholder="Ex.: Não há crase antes de verbo. 'A partir de' nunca tem crase." />
        </Field2>
        <Field2 label="Link da questão" className="sm:col-span-2" hint={kw ? <a className="text-accent" href={qcLink(kw, bx.cfg)} target="_blank" rel="noreferrer">Buscar questões FGV de “{kw}” ↗</a> : undefined}>
          <input className="bx-input" value={d.link} onChange={(e) => set({ link: e.target.value })} placeholder="https://www.qconcursos.com/…" />
        </Field2>
      </div>
    </Modal>
  )
}
