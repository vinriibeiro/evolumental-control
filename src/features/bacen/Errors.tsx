import { qcUrl, qcFilters } from './qconcursos'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BookMarked, CheckCircle2, Plus, RotateCcw, Search } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/feedback'
import { useInsert, useUpdate } from '@/hooks/data'
import { formatDayKey } from '@/lib/time'
import type { QuestionRecord, Topic } from '@/types/db'
import { CardForm } from '@/pages/flashcards/CardForm'
import { byKey, cycleName, pageLabel, subjects, units, type Unit } from './plan'

const prefix = 'Erro · '
const retest = 'Refazer · '
const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
type Props = { records: QuestionRecord[]; today: string; topics: Map<string | null, Topic>; open: (u: Unit) => void }
export function Errors({ records, today, topics, open }: Props) {
  const toast = useToast()
  const add = useInsert('question_records')
  const edit = useUpdate('question_records')
  const [subject, pick] = useState('')
  const [query, search] = useState('')
  const [tab, select] = useState('Pendentes')
  const [form, show] = useState(false)
  const [editing, setEditing] = useState<QuestionRecord>()
  const [discipline, choose] = useState('01')
  const [key, setKey] = useState('')
  const [board, setBoard] = useState('FGV')
  const [notes, setNotes] = useState('')
  const [retried, setRetried] = useState('')
  const [retry, setRetry] = useState<QuestionRecord>()
  const [card, setCard] = useState<QuestionRecord>()
  const byId = new Map([...topics].map(([k, t]) => [t.id, k]))
  const unit = (r: QuestionRecord) => byKey.get(byId.get(r.topic_id ?? '') ?? r.source?.slice(prefix.length) ?? '')
  const errors = records.filter((r) => r.wrong > 0 && !r.source?.startsWith(retest))
  const attemptsById = new Map<string, QuestionRecord[]>()
  for (const r of records) {
    if (!r.source?.startsWith(retest)) continue
    const id = r.source.slice(retest.length)
    const group = attemptsById.get(id) ?? []
    group.push(r)
    attemptsById.set(id, group)
  }
  const attempts = (r: QuestionRecord) => attemptsById.get(r.id) ?? []
  const solved = (r: QuestionRecord) => attempts(r)[0]?.wrong === 0
  const resolved = errors.filter(solved).length
  const list = (tab === 'Histórico' ? records : errors.filter((r) => solved(r) === (tab === 'Resolvidos')))
    .filter((r) => {
      const u = unit(r)
      return (
        (!subject || u?.book.subject === subject) && norm([u?.book.title, u?.label, r.notes, r.board].join(' ')).includes(norm(query))
      )
    })
    .sort((a, b) => (tab === 'Pendentes' ? a.correct / a.total - b.correct / b.total : 0))
  function prepare(r?: QuestionRecord) {
    const u = r && unit(r)
    setEditing(r)
    choose(u?.book.subject || subject || '01')
    setKey(u?.key ?? '')
    setBoard(r ? (r.board ?? '') : 'FGV')
    setNotes(r?.notes ?? '')
    show(true)
  }
  const save = async () => {
    try {
      const topic = topics.get(key)
      const patch = { board: board.trim() || null, notes: notes.trim() }
      if (editing) await edit.mutateAsync({ id: editing.id, patch })
      else
        await add.mutateAsync({
          ...patch,
          exam: cycleName,
          date: today,
          topic_id: topic?.id ?? null,
          subject_id: topic?.subject_id ?? null,
          source: prefix + key,
          total: 1,
          wrong: 1,
          correct: 0,
        })
      show(false)
      pick('')
      search('')
      select('Pendentes')
      toast.success('Erro salvo.')
    } catch (e) {
      toast.error(e)
    }
  }
  async function resolve(r: QuestionRecord, correct: number) {
    const topic = topics.get(unit(r)?.key ?? '')
    try {
      await add.mutateAsync({
        exam: cycleName,
        date: today,
        board: r.board,
        topic_id: topic?.id ?? null,
        subject_id: topic?.subject_id ?? null,
        source: retest + r.id,
        total: r.wrong,
        correct,
        wrong: r.wrong - correct,
      })
      setRetry(undefined)
      toast.success(correct === r.wrong ? 'Erro resolvido.' : 'Mantido na fila para refazer.')
    } catch (e) {
      toast.error(e)
    }
  }
  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center gap-5 rounded-2xl border border-line bg-surface p-5">
        <span className="rounded-2xl bg-teal-100 p-4 text-teal-900">
          <BookMarked size={24} />
        </span>
        <div className="min-w-48 flex-1">
          <h2 className="text-xl font-semibold">{errors.length - resolved} para refazer</h2>
          <p className="text-sm text-muted">{resolved} resolvidos · Prioridade para os menores percentuais de acerto</p>
        </div>
        <Button variant="primary" icon={<Plus size={17} />} onClick={() => prepare()}>
          Novo erro
        </Button>
      </section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-xl border border-line bg-surface p-1">
          {['Pendentes', 'Resolvidos', 'Histórico'].map((t) => (
            <Button key={t} aria-pressed={tab === t} size="sm" variant={tab === t ? 'primary' : 'ghost'} onClick={() => select(t)}>
              {t}
            </Button>
          ))}
        </div>
        <Link to="/flashcards" className="text-sm font-medium text-accent-strong">
          Revisar flashcards →
        </Link>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="relative">
          <Search size={16} className="absolute top-3 left-3 text-muted" />
          <Input
            aria-label="Buscar erro"
            className="pl-9"
            placeholder="Buscar por erro, assunto ou banca"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <Select aria-label="Filtrar por disciplina" value={subject} onChange={(e) => pick(e.target.value)}>
          <option value="">Todas as disciplinas</option>
          {Object.keys(subjects)
            .sort()
            .map((id) => (
              <option key={id} value={id}>
                {subjects[id]}
              </option>
            ))}
        </Select>
      </div>
      {!list.length && (
        <div className="rounded-2xl border border-dashed border-line bg-surface p-10 text-center">
          <CheckCircle2 className="mx-auto mb-3 text-accent" />
          <h3 className="font-semibold">
            {errors.length || query || subject ? 'Nenhum registro neste filtro' : 'Seu caderno está vazio'}
          </h3>
          <p className="mt-1 text-sm text-muted">Registre uma questão aqui ou lance o resultado de uma bateria nos tópicos.</p>
        </div>
      )}
      {list.map((r) => {
        const u = unit(r)
        const t = topics.get(u?.key ?? '')
        const history = tab === 'Histórico'
        const online = r.source?.startsWith('Qconcursos · Grupo ')
        const battery = online || r.source?.startsWith('Gran · Grupo ')
        return (
          <article key={r.id} className="rounded-2xl border border-line bg-surface p-5 text-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-muted">
                  {u ? subjects[u.book.subject] + ' · ' : ''}
                  {battery ? r.source + (online && r.board ? ' · ' + r.board : '') : r.board || 'Banca livre'} · {formatDayKey(r.date)}
                  {r.source?.startsWith(retest) ? ' · Nova tentativa' : ''}
                </p>
                <h3 className="mt-1 text-base font-semibold">
                  {u ? u.book.title + (battery ? '' : ' · ' + pageLabel(u)) : 'Questão registrada'}
                </h3>
                {!battery && <p>{u?.label}</p>}
              </div>
              <span className="shrink-0 rounded-lg bg-surface-2 px-3 py-2 font-semibold">
                {Math.round((r.correct / r.total) * 100)}%
              </span>
            </div>
            <p className="mt-2 text-xs text-muted">
              {r.correct} de {r.total} acertos · {r.wrong} erros{!history ? ' · ' + attempts(r).length + ' novas tentativas' : ''}
            </p>
            {r.notes && (
              <details className="mt-3 rounded-lg bg-surface-2 p-3">
                <summary className="font-medium">Ver erro e correção</summary>
                <p className="mt-2 whitespace-pre-wrap wrap-anywhere">{r.notes}</p>
              </details>
            )}
            {!history && (
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  icon={<RotateCcw size={14} />}
                  onClick={() => {
                    setRetried('')
                    setRetry(r)
                  }}
                >
                  Refazer
                </Button>
                <Button size="sm" onClick={() => prepare(r)}>
                  Editar
                </Button>
                <Button size="sm" onClick={() => setCard(r)}>
                  Criar flashcard
                </Button>
                {u && (
                  <a
                    className="self-center text-accent-strong underline"
                    href={qcUrl(qcFilters(u)[0].path)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Questões FGV ↗
                  </a>
                )}
                {u && t && (
                  <Button size="sm" variant="ghost" onClick={() => open(u)}>
                    Abrir tópico
                  </Button>
                )}
              </div>
            )}
          </article>
        )
      })}
      {form && (
        <Modal
          open
          title={editing ? 'Editar erro' : 'Novo erro'}
          onClose={() => show(false)}
          footer={
            <Button
              variant="primary"
              disabled={(!editing && !key) || !notes.trim()}
              loading={add.isPending || edit.isPending}
              onClick={() => void save()}
            >
              Salvar erro
            </Button>
          }
        >
          <div className="space-y-3 text-sm">
            {!editing && (
              <>
                <label className="block">
                  Disciplina
                  <Select
                    value={discipline}
                    onChange={(e) => {
                      choose(e.target.value)
                      setKey('')
                    }}
                  >
                    {Object.keys(subjects)
                      .sort()
                      .map((id) => (
                        <option key={id} value={id}>
                          {subjects[id]}
                        </option>
                      ))}
                  </Select>
                </label>
                <label className="block">
                  Tópico
                  <Select aria-label="Tópico" value={key} onChange={(e) => setKey(e.target.value)}>
                    <option value="">Selecione o trecho</option>
                    {units
                      .filter((u) => u.book.subject === discipline)
                      .map((u) => (
                        <option key={u.key} value={u.key}>
                          {u.book.title} · {pageLabel(u)} · {u.label}
                        </option>
                      ))}
                  </Select>
                </label>
              </>
            )}
            <label className="block">
              Banca
              <Input value={board} onChange={(e) => setBoard(e.target.value)} maxLength={120} />
            </label>
            <label className="block">
              Erro e correção
              <Textarea
                rows={5}
                maxLength={4000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Qual questão? Por que errei? Qual é a regra correta?"
              />
            </label>
            {!editing && (
              <p className="text-xs text-muted">Conta como uma questão errada. Erros lançados pelos tópicos já aparecem aqui.</p>
            )}
          </div>
        </Modal>
      )}
      {retry && (
        <Modal open title="Refazer sem consulta" onClose={() => setRetry(undefined)}>
          <p>
            {retry.source?.includes(' · Grupo ') ? unit(retry)?.book.title : unit(retry)?.label} · {retry.wrong} questão(ões)
          </p>
          <p className="my-3 text-sm text-muted">
            Refaça as questões do registro antes de conferir a correção. Registre cada nova tentativa.
          </p>
          <details className="mb-4 text-sm">
            <summary>Conferir correção</summary>
            <p className="mt-2 whitespace-pre-wrap wrap-anywhere">
              {retry.notes || 'Consulte o comentário da questão no seu material.'}
            </p>
          </details>
          {retry.wrong > 1 && (
            <div className="mb-4 flex items-end gap-2">
              <label className="text-sm">
                Acertos nesta tentativa
                <Input type="number" min={0} max={retry.wrong} value={retried} onChange={(e) => setRetried(e.target.value)} />
              </label>
              <Button
                disabled={add.isPending || retried === '' || !Number.isInteger(+retried) || +retried < 0 || +retried > retry.wrong}
                onClick={() => void resolve(retry, +retried)}
              >
                Registrar
              </Button>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button disabled={add.isPending} onClick={() => void resolve(retry, 0)}>
              {retry.wrong > 1 ? 'Errei todas' : 'Errei novamente'}
            </Button>
            <Button variant="primary" disabled={add.isPending} onClick={() => void resolve(retry, retry.wrong)}>
              {retry.wrong > 1 ? 'Acertei todas' : 'Acertei'}
            </Button>
          </div>
        </Modal>
      )}
      {card && <CardForm open onClose={() => setCard(undefined)} defaults={{ subjectId: card.subject_id, topicId: card.topic_id }} />}
    </div>
  )
}
