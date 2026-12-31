import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Play, Sparkles } from 'lucide-react'
import { useToast } from '@/components/ui/feedback'
import { cn } from '@/lib/cn'
import { BxGate } from './Gate'
import { useSaveGroup, useSetTheory, type Bx } from './data'
import type { Stats } from './stats'
import { SUBJECTS, dm, groupState, isReleased, parseScore, pct, pdfStatus, pdfVideos, qcLink, type Pdf, type Subject } from './model'
import { Check2, Chip, Dot, Ext, Page, Panel, Pct, Ring } from './ui'

export default function EditalPage() {
  return <BxGate>{(bx, s) => <Edital bx={bx} s={s} />}</BxGate>
}

function Edital({ bx, s }: { bx: Bx; s: Stats }) {
  const location = useLocation()
  const navigate = useNavigate()
  const fromHash = location.hash.slice(1)
  const [selected, setSelected] = useState(SUBJECTS.some((x) => x.id === fromHash) ? fromHash : SUBJECTS[0].id)
  useEffect(() => {
    if (SUBJECTS.some((x) => x.id === fromHash)) setSelected(fromHash)
  }, [fromHash])
  const subject = SUBJECTS.find((x) => x.id === selected)!
  const stats = s.subjects.find((x) => x.subject.id === selected)!
  const detail = useRef<HTMLDivElement>(null)

  const openNow = useMemo(() => {
    const out: Array<{ pdf: Pdf; g: number; subject: Subject }> = []
    for (const m of s.subjects) if (m.next.kind === 'group') out.push({ pdf: m.next.pdf, g: m.next.g, subject: m.subject })
    return out
  }, [s.subjects])

  const pick = (id: string) => {
    setSelected(id)
    navigate({ hash: id }, { replace: true })
    requestAnimationFrame(() => detail.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  return (
    <Page
      kicker="Edital nº 01/2026 · BACEN Auditor (Perfil 3: Inteligência de Dados) · PDFs do Estratégia"
      title="Edital"
      subtitle="Marque a teoria ao terminar o PDF: isso libera o G1 dele e o grupo seguinte dos três PDFs anteriores. Português e RLM ficam em Provas FGV (50 provas cada). Dourado = fazer agora."
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {s.subjects.map((m) => (
          <button
            key={m.subject.id}
            onClick={() => pick(m.subject.id)}
            className={cn('bx-panel bx-panel-hover bx-rise flex items-center gap-4 p-4 text-left', selected === m.subject.id && '!border-[color-mix(in_srgb,var(--accent)_45%,transparent)]')}
          >
            <Ring value={m.theoryPct} size={64} stroke={6} color={m.subject.color}>
              <span className="bx-num text-[13px] font-semibold text-ink">{pct(m.theoryPct)}</span>
            </Ring>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="truncate text-sm font-semibold text-ink">{m.subject.name}</span>
              </span>
              <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-muted">
                <span>
                  {m.theoryDone}/{m.subject.pdfs.length} PDFs
                </span>
                <span>{m.groupsDone} blocos</span>
                <span>
                  acerto <Pct value={m.rate} cfg={bx.cfg} />
                </span>
              </span>
              <span className="mt-1 block truncate text-[11.5px]">
                {m.next.kind === 'group' ? (
                  <span className="text-gold">
                    G{m.next.g} · {m.next.pdf.title}
                  </span>
                ) : m.next.kind === 'theory' ? (
                  <span className="text-faint">
                    {m.subject.mode === 'questoes' ? 'Questões' : 'Teoria'}: {m.next.pdf.title}
                  </span>
                ) : (
                  <span className="text-accent">Tudo concluído</span>
                )}
              </span>
            </span>
          </button>
        ))}
      </div>

      {openNow.length > 0 && (
        <Panel title={<span className="flex items-center gap-2"><Sparkles className="size-4 text-gold" /> Fazer agora</span>} subtitle="O grupo liberado mais antigo de cada matéria">
          <div className="flex flex-wrap gap-2">
            {openNow.map((o) => (
              <button key={o.pdf.key + o.g} onClick={() => pick(o.subject.id)} className="bx-chip !h-8 hover:!border-[var(--gold)]" style={{ color: 'var(--gold)', borderColor: 'color-mix(in srgb, var(--gold) 35%, transparent)', background: 'var(--gold-soft)' }}>
                <Dot color={o.subject.color} /> {o.subject.short} · G{o.g} · {o.pdf.title.replace(/^Aula \S+ - /, '')}
              </button>
            ))}
          </div>
        </Panel>
      )}

      <div ref={detail} className="scroll-mt-24">
        <Panel
          id={subject.id}
          title={
            <span className="flex items-center gap-2 text-lg">
              <Dot color={subject.color} /> {subject.name}
              <Chip className="ml-1">{subject.mode === 'questoes' ? 'Direto nas questões' : 'Teoria + questões'}</Chip>
            </span>
          }
          subtitle={`${subject.pdfs.length} PDFs · teoria ${stats.theoryDone}/${subject.pdfs.length} · blocos ${stats.groupsDone}/${subject.pdfs.length * 4} · ${stats.questions} questões`}
          action={
            <div className="flex items-center gap-3 text-[11px] text-muted">
              <Legend state="locked" label="ainda não" />
              <Legend state="open" label="fazer agora" />
              <Legend state="good" label={`≥ ${pct(bx.cfg.goal)}`} />
              <Legend state="mid" label="atenção" />
              <Legend state="bad" label={`< ${pct(bx.cfg.alert)}`} />
            </div>
          }
          pad={false}
        >
          <div className="overflow-x-auto px-2 pb-2">
            <table className="bx-table min-w-[980px]">
              <thead>
                <tr>
                  <th className="w-10">Nº</th>
                  <th>PDF</th>
                  <th className="w-24 text-center">{subject.mode === 'questoes' ? 'Feito' : 'Teoria'}</th>
                  <th className="w-[290px]">Rodízio G1–G4 · acertos/total</th>
                  <th className="text-right">Resultado</th>
                  <th>Links</th>
                  <th className="w-24" />
                </tr>
              </thead>
              <tbody>
                {subject.pdfs.map((pdf, i) => (
                  <PdfRow key={pdf.key} bx={bx} subject={subject} pdf={pdf} index={i} />
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </Page>
  )
}

function Legend({ state, label }: { state: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="bx-cell !h-3.5 !min-w-3.5 !rounded" data-state={state} />
      {label}
    </span>
  )
}

function PdfRow({ bx, subject, pdf, index }: { bx: Bx; subject: Subject; pdf: Pdf; index: number }) {
  const setTheory = useSetTheory()
  const toast = useToast()
  const done = bx.theory(pdf.key)
  const date = bx.theoryDate(pdf.key)
  const results = [1, 2, 3, 4].map((g) => bx.result(pdf.key, g))
  const filled = results.filter(Boolean) as Array<{ correct: number; total: number }>
  const sumC = filled.reduce((t, r) => t + r.correct, 0)
  const sumT = filled.reduce((t, r) => t + r.total, 0)
  const status = pdfStatus(done, results)
  const videos = pdfVideos(pdf)
  return (
    <tr>
      <td className="bx-num text-muted">{pdf.n}</td>
      <td>
        <div className="flex min-w-0 flex-col">
          <span className={cn('truncate font-medium', done ? 'text-ink' : 'text-ink/85')}>{pdf.title}</span>
          <span className="mt-0.5 flex items-center gap-2 text-[11px]">
            <span className={cn(status === 'Concluído' ? 'text-accent' : status === 'Em questões' ? 'text-gold' : status === 'Teoria feita' ? 'text-info' : 'text-faint')}>{status}</span>
            {date && <span className="text-faint">· teoria em {dm(date)}</span>}
          </span>
        </div>
      </td>
      <td className="text-center">
        <Check2
          checked={done}
          label={done ? 'Desmarcar teoria' : 'Marcar teoria concluída'}
          disabled={setTheory.isPending}
          onChange={(on) => setTheory.mutate({ pdf: pdf.key, done: on, date: bx.today }, { onError: (e) => toast.error(e), onSuccess: () => on && toast.success('Teoria marcada. Grupos liberados no rodízio.') })}
        />
      </td>
      <td>
        <div className="flex gap-1.5">
          {[1, 2, 3, 4].map((g) => (
            <GroupCell key={g} bx={bx} subject={subject} pdf={pdf} index={index} g={g} />
          ))}
        </div>
      </td>
      <td className="text-right">
        {sumT ? (
          <span className="flex flex-col items-end">
            <Pct value={sumC / sumT} cfg={bx.cfg} />
            <span className="bx-num text-[11px] text-faint">
              {sumC}/{sumT}
            </span>
          </span>
        ) : (
          <span className="text-faint">—</span>
        )}
      </td>
      <td>
        <div className="flex flex-col gap-0.5">
          {pdf.kw ? <Ext href={qcLink(pdf.kw, bx.cfg)} title={`QConcursos · FGV · ${pdf.kw}`}>Questões FGV</Ext> : <span className="text-[12px] text-faint">só em vídeo</span>}
          {videos && <Ext href={videos}>Vídeos</Ext>}
        </div>
      </td>
      <td className="text-right">
        <Link to={`/foco?pdf=${pdf.key}&atividade=${done || subject.mode === 'questoes' ? 'questions' : 'theory'}`} className="bx-btn bx-btn-ghost bx-btn-sm">
          <Play className="size-3 fill-current" /> Estudar
        </Link>
      </td>
    </tr>
  )
}

function GroupCell({ bx, subject, pdf, index, g }: { bx: Bx; subject: Subject; pdf: Pdf; index: number; g: number }) {
  const save = useSaveGroup()
  const toast = useToast()
  const r = bx.result(pdf.key, g)
  const released = isReleased(subject, index, g, bx.theory)
  const state = groupState(released, r, bx.cfg)
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (editing) input.current?.select()
  }, [editing])

  const commit = () => {
    const value = text.trim()
    setEditing(false)
    if (value === (r ? `${r.correct}/${r.total}` : '')) return
    const parsed = value ? parseScore(value) : null
    if (value && !parsed) return toast.error('Use acertos/total, por exemplo 12/15.')
    save.mutate(
      { pdf: pdf.key, g, result: parsed, date: bx.today, subjectId: bx.subjectByBx.get(subject.id)!.id, topicId: bx.topicByPdf.get(pdf.key)?.id ?? null },
      { onError: (e) => toast.error(e) },
    )
  }

  if (editing)
    return (
      <input
        ref={input}
        className="bx-input !h-[30px] !w-[66px] !px-1.5 text-center text-xs font-semibold"
        value={text}
        placeholder={`__/${bx.cfg.perGroup}`}
        inputMode="numeric"
        aria-label={`G${g} de ${pdf.title}: acertos/total`}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
          if (e.key === 'Escape') setEditing(false)
        }}
      />
    )
  return (
    <button
      type="button"
      className="bx-cell"
      data-state={state}
      disabled={save.isPending}
      title={state === 'locked' ? `G${g} libera quando a teoria do PDF ${index + g} estiver feita (você pode lançar antes, se quiser)` : `G${g} · clique para lançar acertos/total`}
      onClick={() => {
        setText(r ? `${r.correct}/${r.total}` : '')
        setEditing(true)
      }}
    >
      {r ? `${r.correct}/${r.total}` : `G${g}`}
    </button>
  )
}
