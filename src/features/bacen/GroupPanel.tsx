import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Field'
import { useToast } from '@/components/ui/feedback'
import { useTransaction } from '@/hooks/data'
import type { Review, Topic } from '@/types/db'
import type { Unit } from './plan'
import { batchSize, exerciseSet, finishGroup, groupOf } from './groups'
import { Qconcursos } from './Qconcursos'

export function GroupPanel({
  review,
  unit,
  topic,
  today,
  onFinish,
}: {
  review: Review
  unit: Unit
  topic: Topic
  today: string
  onFinish: (more: boolean) => void
}) {
  const { book } = unit
  const group = groupOf(review)!
  const { gran, qc } = exerciseSet(book, group)
  const [checking, setChecking] = useState(false)
  const [wrong, setWrong] = useState<number[]>([])
  const [note, setNote] = useState('')
  const [online, setOnline] = useState('')
  const [board, setBoard] = useState('FGV')
  const valid = !qc || (online !== '' && Number.isInteger(+online) && +online >= 0 && +online <= qc)
  const correct = gran.length - wrong.length + (qc ? +online : 0)
  const toast = useToast()
  const done = useTransaction(['reviews', 'question_records'], (db) =>
    finishGroup(db, review, book, today, wrong, note, qc ? { correct: +online, board } : undefined),
  )
  const save = async () => {
    try {
      const count = await done.mutateAsync(undefined)
      toast.success(`Grupo ${group} concluído · ${correct}/${batchSize} acertos.` + (count ? ' Próximo grupo liberado.' : ''))
      onFinish(!!count)
    } catch (e) {
      toast.error(e)
    }
  }
  return (
    <section className="space-y-4 rounded-xl border border-line bg-surface p-4">
      <h3 className="text-lg font-semibold text-accent-strong">
        Grupo {group} · {batchSize} questões
      </h3>
      {!!gran.length && (
        <>
          <p>
            <b>
              Gran · questões {gran[0]} a {gran.at(-1)}
            </b>
            {book.questions ? ' · p. ' + book.questions : ''}
          </p>
          {checking && <p>Gabarito na p. {book.answer}. Marque as erradas ou em branco. As demais contam como acertos.</p>}
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-8">
            {gran.map((n) => (
              <button
                type="button"
                key={n}
                aria-label={'Questão ' + n}
                aria-pressed={wrong.includes(n)}
                disabled={!checking || done.isPending}
                className={
                  'min-h-10 rounded-lg border text-sm font-semibold tabular-nums ' +
                  (wrong.includes(n) ? 'border-danger bg-danger/10 text-danger' : 'border-line bg-surface-2')
                }
                onClick={() =>
                  setWrong((prev) => (prev.includes(n) ? prev.filter((x) => x !== n) : [...prev, n].sort((a, b) => a - b)))
                }
              >
                {n}
              </button>
            ))}
          </div>
        </>
      )}
      {!!qc && (
        <>
          <p>
            <b>
              {gran.length ? 'Complete com ' : 'Resolva '}
              {qc} {qc === 1 ? 'questão' : 'questões'} no Qconcursos.
            </b>{' '}
            Priorize a FGV e selecione questões inéditas sobre {book.title}.
          </p>
          <Qconcursos unit={unit} topic={topic} wholeLesson />
        </>
      )}
      {checking ? (
        <>
          {!!qc && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                Acertos no Qconcursos (de {qc})
                <Input type="number" min={0} max={qc} value={online} onChange={(e) => setOnline(e.target.value)} />
              </label>
              <label>
                Banca no Qconcursos
                <Input maxLength={120} placeholder="Várias bancas" value={board} onChange={(e) => setBoard(e.target.value)} />
              </label>
              <p className="text-xs text-muted sm:col-span-2">Se usou várias bancas, deixe a banca em branco.</p>
            </div>
          )}
          {valid && (
            <p>
              {correct} acertos · {batchSize - correct} para refazer
            </p>
          )}
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={3000}
            placeholder={qc ? 'Anote os códigos das questões erradas e a correção' : 'Anote a correção para o caderno de erros'}
          />
          <Button variant="primary" loading={done.isPending} disabled={!valid} onClick={() => void save()}>
            Salvar grupo {group}
            {valid ? ' · ' + Math.round((100 * correct) / batchSize) + '%' : ''}
          </Button>
        </>
      ) : (
        <Button variant="primary" onClick={() => setChecking(true)}>
          Terminei de resolver · corrigir
        </Button>
      )}
    </section>
  )
}
