import { GroupPanel } from './GroupPanel'
import { approve, groupOf } from './groups'
import { Qconcursos } from './Qconcursos'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Check, Play } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/Field'
import { useToast } from '@/components/ui/feedback'
import { useInsert, useTransaction, useUpdate } from '@/hooks/data'
import { useCycleLink } from '@/hooks/useCycleLink'
import { useStartStudy } from '@/features/timer/useStartStudy'
import { CardForm } from '@/pages/flashcards/CardForm'
import { addManualSession, adoptUnlinkedStudy, findCycleLink, refreshTaskDone } from '@/services/sessions'
import { useSettings } from '@/hooks/useSettings'
import { formatDayKey, zonedTime } from '@/lib/time'
import type { Topic, Review, QuestionRecord } from '@/types/db'
import { accuracy, cycleName, isRead, pageLabel, subjects, type Unit } from './plan'

export function Study({
  unit,
  topic,
  today,
  review,
  reviews,
  records,
  onClose,
  next,
  nextGroup,
  taskId,
  taskMinutes,
}: {
  unit: Unit
  topic: Topic
  today: string
  review?: Review
  reviews: Review[]
  records: QuestionRecord[]
  onClose: () => void
  next?: () => void
  nextGroup?: () => void
  taskId?: string
  taskMinutes?: number
}) {
  const { book } = unit
  const navigate = useNavigate()
  const group = groupOf(review)
  const math = book.subject === '02'
  const essay = book.subject === '11'
  const toast = useToast()
  const read = isRead(topic)
  const study = useStartStudy()
  const cycle = useCycleLink(topic.subject_id)
  const ok = useTransaction(['topics', 'reviews'], async (db, whole: boolean) => approve(db, topic, date, whole))
  const complete = useUpdate('reviews')
  const update = useUpdate('topics')
  const insert = useInsert('question_records')
  const [total, setTotal] = useState('')
  const [correct, setCorrect] = useState('')
  const [notes, setNotes] = useState('')
  const [mark, setMark] = useState(topic.notes ?? '')
  const [date, setDate] = useState(today)
  const [sessionDay, setSessionDay] = useState(today)
  const timezone = useSettings().timezone
  const [time, setTime] = useState('08:00')
  const [minutes, setMinutes] = useState('')
  const manual = useTransaction(['topics', 'study_sessions', 'study_cycles', 'calendar_tasks'], async (db, amount: number) => {
    const link = await findCycleLink(db, topic.subject_id)
    const row = await addManualSession(db, {
      subject_id: topic.subject_id,
      topic_id: topic.id,
      activity_type: review ? 'review' : read ? 'questions' : 'theory',
      started_at: zonedTime(sessionDay, time, timezone),
      duration_minutes: amount,
      notes: null,
    })
    if (taskId) {
      const task = await db.get('calendar_tasks', taskId)
      if (task?.date === sessionDay && task.origin_key?.startsWith('bacen:')) {
        await db.update('study_sessions', [{ column: 'id', op: 'eq', value: row.id }], { task_id: taskId })
        await refreshTaskDone(db, taskId)
      }
    }
    if (link) return adoptUnlinkedStudy(db, link.cycle_id, link.cycle_item_id, [{ ...row, pauses: [] }])
  })
  const [board, setBoard] = useState('FGV')
  const [mode, setMode] = useState('Questões por assunto')
  const [show, setShow] = useState(!review)
  const [card, setCard] = useState(false)
  const stats = accuracy(records)
  const pending = review && ['planned', 'postponed'].includes(review.status)
  const valid =
    total !== '' &&
    correct !== '' &&
    Number.isInteger(+total) &&
    Number.isInteger(+correct) &&
    +total > 0 &&
    +total <= 100000 &&
    +correct >= 0 &&
    +correct <= +total
  const saveMark = async () => {
    if (mark !== (topic.notes ?? '')) await update.mutateAsync({ id: topic.id, patch: { notes: mark || null } })
  }
  const confirm = async (whole = false) => {
    try {
      await saveMark()
      if (group) return
      if (pending) {
        await complete.mutateAsync({ id: review.id, patch: { status: 'done', done_at: new Date().toISOString() } })
        toast.success('Revisão concluída.')
        onClose()
      } else if (!read) {
        const result = await ok.mutateAsync(whole)
        toast.success(
          result.complete
            ? 'Aula concluída.' + (result.added ? ' Próximo grupo disponível em Revisões.' : '')
            : 'Trecho concluído. Termine a aula para liberar os grupos.',
        )
      }
    } catch (e) {
      toast.error(e)
    }
  }
  const practice = async () => {
    try {
      await insert.mutateAsync({
        topic_id: topic.id,
        subject_id: topic.subject_id,
        date: today,
        total: +total,
        correct: +correct,
        wrong: +total - Number(correct),
        board: board.trim() || null,
        source: mode,
        exam: cycleName,
        notes: notes.trim() || null,
      })
      setTotal('')
      setCorrect('')
      setNotes('')
      toast.success('Desempenho registrado.')
    } catch (e) {
      toast.error(e)
    }
  }
  const prompt = essay
    ? 'Faça um esboço sem consultar o modelo. Confira tese, argumentos e conclusão.'
    : math
      ? 'Resolva a bateria sem consultar a solução e refaça os cálculos que errou.'
      : 'Explique de memória o que aprendeu e dê um exemplo. Depois confira suas marcações e corrija as lacunas.'
  return (
    <>
      <Modal
        open={!card}
        title={book.title}
        description={subjects[book.subject] + ' · ' + (group ? 'Aula ' + book.key.slice(3) : pageLabel(unit))}
        size="lg"
        onClose={onClose}
        footer={
          <>
            {study.live ? (
              <Link className="mr-auto self-center text-sm underline" to="/sala">
                Ver sessão
              </Link>
            ) : (
              <Button
                className="mr-auto"
                icon={<Play size={15} />}
                loading={study.pending}
                onClick={() =>
                  void study.start({
                    subject_id: topic.subject_id,
                    topic_id: topic.id,
                    activity_type: review ? 'review' : read ? 'questions' : 'theory',
                    minutes: taskMinutes ? Math.min(taskMinutes, cycle?.remainingMinutes ?? taskMinutes) : cycle?.remainingMinutes,
                    task_id: taskId,
                    after: 'stay',
                    source: {
                      kind: review ? 'review' : 'topic',
                      id: review?.id ?? topic.id,
                      label: review?.title ?? topic.name,
                      href: '/bacen/acervo?ler=' + unit.key + (review ? '&revisao=' + review.id : ''),
                    },
                  })
                }
              >
                Cronometrar
              </Button>
            )}
            {group ? (
              <Button onClick={onClose}>Fechar</Button>
            ) : pending || !read ? (
              <Button
                variant="primary"
                icon={<Check size={16} />}
                loading={ok.isPending || complete.isPending || update.isPending}
                disabled={!pending && (!date || date > today)}
                onClick={() => void confirm()}
              >
                {pending ? 'Concluir revisão' : 'OK, li o trecho'}
              </Button>
            ) : nextGroup ? (
              <Button variant="primary" onClick={nextGroup}>
                Resolver próximo grupo
              </Button>
            ) : next ? (
              <Button variant="primary" onClick={next}>
                Próximo trecho
              </Button>
            ) : (
              <Button onClick={onClose}>Fechar</Button>
            )}
          </>
        }
      >
        <div className="space-y-4 text-sm">
          {group && review ? (
            <GroupPanel
              review={review}
              unit={unit}
              topic={topic}
              today={today}
              onFinish={(more) => (more ? navigate('/revisoes', { replace: true }) : onClose())}
            />
          ) : (
            <>
              <div className="rounded-xl bg-surface-2 p-4">
                <p className="text-xs text-muted">
                  Gran BACEN / {book.key.slice(0, 2)} · {book.key.slice(3)} · {pageLabel(unit)}
                </p>
                <ul className="my-2 list-disc space-y-1 pl-5 font-medium">
                  {unit.headings.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
                {book.questions && (
                  <p className="text-xs text-muted">
                    Questões da aula a partir da p. {book.questions}
                    {book.answer ? ' · Gabarito na p. ' + book.answer : ''}
                  </p>
                )}
                {book.answer && !book.questions && <p>Gabarito na p. {book.answer}</p>}
              </div>
              {review && (
                <p className="font-medium text-accent-strong">
                  {review.title.split(' · ').slice(0, 2).join(' · ')} · {formatDayKey(review.scheduled_for)}
                </p>
              )}
              <p>
                {review || read
                  ? prompt
                  : 'Leia no seu material e marque os pontos difíceis. ' +
                    (math
                      ? 'Ao fechar a aula, resolva os grupos na ordem indicada.'
                      : essay
                        ? 'Escreva uma resposta antes de conferir o modelo.'
                        : 'Tente resumir o trecho sem consultar.')}
              </p>
            </>
          )}
          <details className="rounded-xl border border-line p-3">
            <summary className="cursor-pointer font-medium">Registrar tempo sem cronômetro</summary>
            <p className="mt-2 text-xs text-muted">
              {cycle ? 'O tempo será descontado do bloco atual.' : 'Tempo avulso, fora do bloco atual.'} O OK da leitura é separado.
            </p>
            <div className="my-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <label className="col-span-2 sm:col-span-1">
                Dia da sessão
                <Input type="date" max={today} value={sessionDay} onChange={(e) => setSessionDay(e.target.value)} />
              </label>
              <label>
                Início
                <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
              </label>
              <label>
                Minutos
                <Input type="number" min={1} max={1440} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
              </label>
            </div>
            <Button
              size="sm"
              disabled={!sessionDay || !time || sessionDay > today || !Number.isInteger(+minutes) || +minutes <= 0 || +minutes > 1440}
              loading={manual.isPending}
              onClick={() =>
                void manual
                  .mutateAsync(+minutes)
                  .then((r) => {
                    setMinutes('')
                    toast.success(r?.advanced ? 'Tempo salvo. O ciclo avançou.' : 'Tempo salvo.')
                  })
                  .catch(toast.error)
              }
            >
              Registrar tempo
            </Button>
          </details>
          {!group && <Qconcursos unit={unit} topic={topic} />}
          {!group && (
            <>
              {!show ? (
                <Button onClick={() => setShow(true)}>Já tentei · conferir anotações</Button>
              ) : (
                <>
                  <label className="block">
                    Minhas marcações e questões para refazer
                    <Textarea
                      maxLength={4000}
                      value={mark}
                      onChange={(e) => setMark(e.target.value)}
                      placeholder="Ex. p. 12, questão 3. Onde errei e qual regra aplicar?"
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      loading={update.isPending}
                      disabled={mark === (topic.notes ?? '')}
                      onClick={() =>
                        void saveMark()
                          .then(() => toast.success('Anotações salvas.'))
                          .catch(toast.error)
                      }
                    >
                      Salvar anotações
                    </Button>
                    <Button size="sm" onClick={() => setCard(true)}>
                      Criar flashcard
                    </Button>
                  </div>
                </>
              )}
              {!read && !review && (
                <label className="block">
                  Data da leitura
                  <Input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
                </label>
              )}
              <div className="flex flex-wrap gap-2">
                {!read && !review && (
                  <div className="w-full space-y-2">
                    <p className="text-xs text-muted">
                      {book.total
                        ? 'Conclua o PDF e resolva as baterias de 25 antes da próxima leitura desta disciplina.'
                        : 'Aula discursiva · prática de escrita sem grupos de questões.'}
                    </p>
                    {book.units.length > 1 && (
                      <Button size="sm" disabled={!date || date > today || ok.isPending} onClick={() => void confirm(true)}>
                        Já li a aula inteira · marcar tudo
                      </Button>
                    )}
                  </div>
                )}
                {read && reviews.some((r) => groupOf(r) && r.status === 'planned') && (
                  <Link to="/revisoes" className="font-medium text-accent-strong underline">
                    Resolver grupos liberados
                  </Link>
                )}
                {reviews.map((r) => (
                  <span key={r.id} className="rounded-md bg-surface-2 p-2 text-xs">
                    {r.status === 'done' ? '✓ ' : r.status === 'cancelled' ? 'Cancelada · ' : ''}
                    {r.title.split(' · ')[0]} · {formatDayKey(r.scheduled_for)}
                  </span>
                ))}
              </div>
              <details className="rounded-xl border border-line p-3" open={!!review || read}>
                <summary className="cursor-pointer font-semibold">
                  Registrar questões {stats.total ? ' · ' + stats.correct + '/' + stats.total + ' acertos' : ''}
                </summary>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <label>
                    Resolvidas
                    <Input type="number" min={1} max={100000} value={total} onChange={(e) => setTotal(e.target.value)} />
                  </label>
                  <label>
                    Acertos
                    <Input type="number" min={0} max={total} value={correct} onChange={(e) => setCorrect(e.target.value)} />
                  </label>
                  <label>
                    Banca
                    <Input maxLength={120} placeholder="Ex. FGV" value={board} onChange={(e) => setBoard(e.target.value)} />
                  </label>
                  <label>
                    Atividade
                    <Select value={mode} onChange={(e) => setMode(e.target.value)}>
                      {['Questões por assunto', 'Revisão geral', 'Simulado', 'Refazer erros'].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </Select>
                  </label>
                  <label className="col-span-2">
                    Caderno de erros
                    <Textarea
                      value={notes}
                      maxLength={4000}
                      placeholder="O que induziu ao erro? Como reconhecer a resposta correta?"
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </label>
                </div>
                <Button size="sm" disabled={!valid} loading={insert.isPending} onClick={() => void practice()}>
                  Salvar resultado{valid ? ' · ' + Math.round((+correct / +total) * 100) + '%' : ''}
                </Button>
                {show &&
                  records.map((r) => (
                    <p key={r.id} className="mt-2 text-xs text-muted">
                      {formatDayKey(r.date)} ·{' '}
                      {r.source?.startsWith('Refazer · ') ? 'Nova tentativa' : r.source?.startsWith('Erro · ') ? 'Erro' : r.source} ·{' '}
                      {r.correct}/{r.total} {r.notes}
                    </p>
                  ))}
              </details>
            </>
          )}
        </div>
      </Modal>
      {card && <CardForm open onClose={() => setCard(false)} defaults={{ subjectId: topic.subject_id, topicId: topic.id }} />}
    </>
  )
}
