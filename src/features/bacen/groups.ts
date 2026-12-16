import { fetchAll } from '@/hooks/data'
import { eq, inList, type DataBackend } from '@/lib/data/types'
import type { Review, Topic, Insert } from '@/types/db'
import { books, byKey, cycleName, isRead, stableId, units } from './plan'

export const letters = ['A', 'B', 'C', 'D'] as const
export type Letter = (typeof letters)[number]
type Book = (typeof books)[number]
const prefix = 'bacen:grupo:'
export function groupOf(review?: Review): Letter | undefined {
  return letters.find((g) => review?.notes === prefix + g)
}
export const batchSize = 25
export function exerciseSet(book: Book, letter: Letter) {
  const start = letters.indexOf(letter) * batchSize
  const size = start >= 2 * batchSize ? 0 : Math.max(0, Math.min(batchSize, book.total - start))
  const gran = Array.from({ length: size }, (_, i) => start + i + 1)
  const qc = batchSize - size
  const source = [size && `Gran ${start + 1}–${start + size}`, qc && `${qc} no Qconcursos`].filter(Boolean).join(' + ')
  return { gran, qc, source }
}
export function lessonsOf(subject: string) {
  return books.filter((b) => b.subject === subject && b.total > 0)
}
// Em cada rodada a aula mais antiga vem primeiro. As três últimas rodadas
// completam os grupos que ficaram sem um novo PDF para abrir a rodada.
export function sequence(subject: string) {
  return lessonsOf(subject)
    .flatMap((book, index) =>
      letters.map((letter, step) => ({
        book,
        index,
        letter,
        round: index + step,
      })),
    )
    .sort((a, b) => a.round - b.round || a.index - b.index)
}
export function groupTitle(book: Book, letter: Letter) {
  return `Grupo ${letter} · ${book.title} · ${exerciseSet(book, letter).source}`
}
function nextGroup(subject: string, topics: Topic[], reviews: Review[]) {
  const topicsByKey = new Map(topics.map((t) => [t.trail_key, t]))
  const lessons = lessonsOf(subject).map((book) => {
    const parts = units.filter((u) => u.book === book).map((u) => topicsByKey.get(u.key))
    return parts.every(isRead) ? parts[0] : undefined
  })
  const rows = reviews.filter((r) => groupOf(r) && lessons.some((t) => t && t.id === r.topic_id))
  if (rows.some((r) => ['planned', 'postponed'].includes(r.status))) return
  for (const { book, index, letter, round } of sequence(subject)) {
    const topic = lessons[index]
    if (!topic || !(round < lessons.length ? lessons[round] : lessons.every(Boolean))) continue
    if (!rows.some((r) => r.topic_id === topic.id && groupOf(r) === letter)) return { topic, book, letter }
  }
}
async function release(db: DataBackend, topics: Topic[], reviews: Review[], day: string) {
  if (!topics.length) return 0
  const next = nextGroup(byKey.get(topics[0].trail_key!)!.book.subject, topics, reviews)
  if (!next) return 0
  const { topic, book, letter } = next
  await db.insert('reviews', [
    {
      id: await stableId(topic.id + '-gran-' + letter),
      subject_id: topic.subject_id,
      topic_id: topic.id,
      origin: 'auto',
      scheduled_for: day,
      notes: prefix + letter,
      title: groupTitle(book, letter),
    },
  ])
  return 1
}
function subjectTopics(topics: Topic[], subject: string) {
  return topics.filter((t) => byKey.get(t.trail_key ?? '')?.book.subject === subject)
}
export async function approve(db: DataBackend, topic: Topic, day: string, whole = false) {
  const book = byKey.get(topic.trail_key ?? '')!.book
  const filters = [eq('subject_id', topic.subject_id)]
  const topics = subjectTopics(await fetchAll(db, 'topics', { filters }), book.subject)
  const parts = topics.filter((t) => byKey.get(t.trail_key!)?.book === book)
  if (parts.length !== book.units.length) throw Error('Há trechos faltando. Reinstale os tópicos do plano.')
  const pending = parts.filter((t) => !isRead(t) && (whole || t.id === topic.id))
  const reviews = book.total ? await fetchAll(db, 'reviews', { filters }) : []
  if (pending.length && reviews.some((r) => groupOf(r) && ['planned', 'postponed'].includes(r.status))) {
    throw Error('Resolva o grupo pendente desta disciplina antes de avançar para outro PDF.')
  }
  for (const part of pending) part.status = 'completed'
  const complete = parts.every(isRead)
  if (pending.length)
    await db.update(
      'topics',
      [
        inList(
          'id',
          pending.map((t) => t.id),
        ),
      ],
      { status: 'completed', completed_at: new Date().toISOString(), knowledge: 'self' },
    )
  const added = complete && book.total ? await release(db, topics, reviews, day) : 0
  return { complete, added }
}

export function oldSchedule(r: Review) {
  return r.origin === 'auto' && ['planned', 'postponed'].includes(r.status) && /^D\+(1|7|45) · /.test(r.title)
}
export async function reconcile(db: DataBackend, day: string) {
  const [topics, rows] = await Promise.all([fetchAll(db, 'topics'), fetchAll(db, 'reviews')])
  const keys = new Set(topics.filter((t) => byKey.has(t.trail_key ?? '')).map((t) => t.id))
  const old = rows.filter((r) => r.topic_id && keys.has(r.topic_id) && oldSchedule(r))
  const ids = await Promise.all(old.map((r) => stableId(r.topic_id + '-' + r.title.split(' ')[0].slice(2))))
  let added = 0
  for (const subject of new Set(books.map((b) => b.subject))) {
    added += await release(db, subjectTopics(topics, subject), rows, day)
  }
  const verified = old.filter((r, i) => r.id === ids[i])
  for (let i = 0; i < verified.length; i += 50) {
    await db.update(
      'reviews',
      [
        inList(
          'id',
          verified.slice(i, i + 50).map((r) => r.id),
        ),
        inList('status', ['planned', 'postponed']),
      ],
      { status: 'cancelled' },
    )
  }
  return added
}

type OnlineResult = { correct: number; board: string }
export async function finishGroup(
  db: DataBackend,
  review: Review,
  book: Book,
  day: string,
  wrong: number[],
  note: string,
  online?: OnlineResult,
) {
  const group = groupOf(review)
  if (!group || !review.topic_id) throw Error('Grupo inválido.')
  const { gran, qc } = exerciseSet(book, group)
  if (new Set(wrong).size !== wrong.length || wrong.some((n) => !gran.includes(n))) throw Error('Confira as questões marcadas.')
  if (qc && (!online || !Number.isInteger(online.correct) || online.correct < 0 || online.correct > qc))
    throw Error('Confira os acertos no Qconcursos.')
  const common = { topic_id: review.topic_id, subject_id: review.subject_id, date: day, exam: cycleName }
  const results: Insert<'question_records'>[] = []
  if (gran.length) {
    results.push({
      ...common,
      id: await stableId(review.id + '-resultado'),
      source: 'Gran · Grupo ' + group,
      board: null,
      total: gran.length,
      wrong: wrong.length,
      correct: gran.length - wrong.length,
      notes:
        [wrong.length ? 'Refazer no Gran · ' + book.title + ' · ' + group + ' · ' + wrong.join(', ') : '', note.trim()]
          .filter(Boolean)
          .join('\n') || null,
    })
  }
  if (qc && online) {
    results.push({
      ...common,
      id: await stableId(review.id + '-qconcursos'),
      source: 'Qconcursos · Grupo ' + group,
      board: online.board.trim() || null,
      total: qc,
      wrong: qc - online.correct,
      correct: online.correct,
      notes: note.trim() || null,
    })
  }
  // As duas fontes têm IDs estáveis e estatísticas separadas, mesmo em uma bateria mista.
  const missing = []
  for (const row of results) if (!(await db.get('question_records', row.id!))) missing.push(row)
  if (missing.length) await db.insert('question_records', missing)
  await db.update('reviews', [eq('id', review.id), inList('status', ['planned', 'postponed'])], {
    status: 'done',
    done_at: new Date().toISOString(),
  })
  const filters = [eq('subject_id', review.subject_id)]
  const topics = subjectTopics(await fetchAll(db, 'topics', { filters }), book.subject)
  return release(db, topics, await fetchAll(db, 'reviews', { filters }), day)
}
