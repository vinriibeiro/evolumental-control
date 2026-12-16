import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { Select } from '@/components/ui/Field'
import type { Review } from '@/types/db'
import { exerciseSet, groupOf, lessonsOf, sequence } from './groups'
import { subjects, type Unit } from './plan'

export function RoundPreview({
  subject,
  unread,
  reviews,
  fromTopic,
}: {
  subject: string
  unread?: Unit
  reviews: Review[]
  fromTopic: (id: string | null) => Unit | undefined
}) {
  const [choice, setChoice] = useState<number>()
  const lessons = lessonsOf(subject)
  const steps = sequence(subject)
  const plan = steps.map((step) => ({
    ...step,
    row: reviews.find((r) => groupOf(r) === step.letter && fromTopic(r.topic_id)?.book === step.book),
  }))
  const current = plan.find((s) => s.row && ['planned', 'postponed'].includes(s.row.status))
  const round = choice ?? current?.round ?? (unread ? lessons.indexOf(unread.book) : steps.at(-1)?.round)
  return (
    <section className="space-y-3 rounded-2xl border border-line bg-surface p-5 text-sm">
      <div>
        <h2 className="text-base font-semibold">Ordem das revisões</h2>
        <p className="mt-1 text-xs text-muted">{subjects[subject]}</p>
      </div>
      {lessons.length ? (
        <>
          <p>Antes de começar o próximo PDF da disciplina, faça 25 questões por grupo, do PDF mais antigo ao mais recente.</p>
          <label className="block text-xs font-medium text-muted">
            Prévia da rodada
            <Select className="mt-1 w-full text-sm text-ink" value={round} onChange={(e) => setChoice(+e.target.value)}>
              {Array.from({ length: lessons.length + 3 }, (_, i) => (
                <option key={i} value={i}>
                  {lessons[i] ? 'Após o PDF ' + (i + 1) + ' · ' + lessons[i].title : 'Revisão final ' + (i - lessons.length + 1)}
                </option>
              ))}
            </Select>
          </label>
          <ol className="divide-y divide-line">
            {plan
              .filter((s) => s.round === round)
              .map(({ letter, book, index, row }) => (
                <li key={letter} className="flex items-center gap-3 py-2">
                  <strong className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-accent-strong">
                    {letter}
                  </strong>
                  <div className="min-w-0">
                    <p className="font-medium">
                      PDF {index + 1} · {book.title}
                    </p>
                    <p className="text-xs text-muted">
                      {exerciseSet(book, letter).source}
                      {row?.status === 'done' ? ' · Feito' : row && ['planned', 'postponed'].includes(row.status) ? ' · Liberado' : ''}
                    </p>
                  </div>
                </li>
              ))}
          </ol>
          <p className="text-xs leading-relaxed text-muted">
            A e B usam as questões 1 a 25 e 26 a 50 do Gran. Complete o que faltar no Qconcursos. Para C e D, faça 25 novas no
            Qconcursos por grupo, priorizando a FGV.
          </p>
        </>
      ) : (
        <p>Pratique a escrita e confira o modelo de resposta. A discursiva fica fora das baterias de questões.</p>
      )}
      <a
        className="inline-flex items-center gap-1 font-medium text-accent-strong hover:underline"
        href="https://www.bcb.gov.br/acessoinformacao/concursospublicos"
        target="_blank"
        rel="noreferrer"
      >
        Conferir edital no BC <ExternalLink size={14} />
      </a>
    </section>
  )
}
