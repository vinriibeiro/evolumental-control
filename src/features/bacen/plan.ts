import catalog from './catalog.json'
import { fetchAll } from '@/hooks/data'
import { addDays, weekday } from '@/lib/time'
import { eq, type DataBackend } from '@/lib/data/types'
import type { Topic, Insert, QuestionRecord } from '@/types/db'

export const subjects: Record<string, string> = catalog.subjects
export const books = catalog.books
export const units = books.flatMap((book) =>
  book.units.map((part) => ({
    ...part,
    book,
    key: `bacen.${book.key}.${part.start}`,
    label: part.headings[0] === book.title && part.headings.length > 1 ? part.headings[1] : part.headings[0],
  })),
)
export type Unit = (typeof units)[number]
export const byKey = new Map(units.map((u) => [u.key, u]))
export const cycleName = 'BACEN · Auditor TI'
export const rotation = ['07', '01', '09', '02', '05', '03', '08', '04', '06', '11', '07', '02', '09', '10', '05', '01', '08', '06']
// Ordem inicial das matérias do ciclo: a primeira aparição de cada uma na rotação.
export const defaultOrder = [...new Set(rotation)]
export const colors = [
  '#3977a4',
  '#0369a1',
  '#9333ea',
  '#0e7490',
  '#2563eb',
  '#138675',
  '#0f766e',
  '#4f46e5',
  '#a16207',
  '#be185d',
  '#7c3aed',
]
export const pageLabel = (u: Unit) => `p. ${u.start}–${u.end}`
export const isRead = (t?: Topic) => t?.status === 'completed' || t?.status === 'reviewing'

// O mesmo usuário pode retomar uma instalação ou confirmação interrompida sem clonar registros.
export async function stableId(key: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

export type Schedule = { first: string; days: number[]; blocks: number; minutes: number; weeks: number }
export function windows(plan: Schedule) {
  const rows: Insert<'calendar_tasks'>[] = []
  for (let i = 0; i < 7 * plan.weeks; i++) {
    const date = addDays(plan.first, i)
    if (!plan.days.includes(weekday(date))) continue
    for (let j = 0; j <= plan.blocks; j++) {
      rows.push({
        date,
        category: 'estudos',
        priority: 3,
        origin_key: `bacen:${date}:${j}`,
        title: j ? `BACEN · Bloco ${j} do dia` : 'BACEN · Leitura ou revisão',
        duration_minutes: j ? plan.minutes : 20,
        description: j
          ? 'Retome o ciclo ativo na posição em que parou.'
          : 'Resolva os grupos de questões pendentes. Se não houver nenhum, continue a leitura do ciclo.',
      })
    }
  }
  return rows
}

export async function reserve(db: DataBackend, plan: Schedule) {
  const saved = new Set((await fetchAll(db, 'calendar_tasks')).map((t) => t.origin_key))
  const rows = windows(plan).filter((t) => !saved.has(t.origin_key ?? null))
  if (rows.length) await db.insert('calendar_tasks', rows)
  return rows.length
}

export async function install(db: DataBackend, minutes: number, order: string[] = defaultOrder) {
  const existing = await fetchAll(db, 'subjects')
  const missing = Object.entries(subjects).filter(([id]) => !existing.some((s) => s.trail_key === 'bacen.' + id))
  const created = missing.length
    ? await db.insert(
        'subjects',
        missing.map(([id, name]) => ({
          name,
          exam: cycleName,
          color: colors[Number(id) - 1],
          trail_key: 'bacen.' + id,
          sort_order: Number(id),
        })),
      )
    : []
  const ids = new Map([...existing, ...created].map((s) => [s.trail_key, s.id]))
  const saved = new Set((await fetchAll(db, 'topics')).map((t) => t.trail_key))
  const topics = units
    .map((u, index) => ({
      subject_id: ids.get('bacen.' + u.book.subject),
      trail_key: u.key,
      status: 'not_started' as const,
      sort_order: index,
      name: `${u.book.title} · ${pageLabel(u)}` + (u.label === u.book.title ? '' : ' · ' + u.label),
      description: u.headings.join('\n'),
    }))
    .filter((t) => !saved.has(t.trail_key))
  if (topics.length) await db.insert('topics', topics)
  const id = await stableId(ids.get('bacen.01') + '-cycle')
  const previous = await db.get('study_cycles', id)
  if (!previous)
    await db.insert('study_cycles', [
      { id, name: cycleName, description: 'Pré-edital · TI, conhecimentos básicos e discursiva. Pesos ajustáveis.', status: 'paused' },
    ])
  if (!(await db.count('study_cycle_items', [eq('cycle_id', id)]))) {
    await db.insert(
      'study_cycle_items',
      order.map((subject, sort_order) => ({
        cycle_id: id,
        subject_id: ids.get('bacen.' + subject),
        sort_order,
        duration_minutes: minutes,
        break_minutes: 10,
        activity_type: subject === '11' ? ('other' as const) : ('theory' as const),
      })),
    )
  }
  if (!(await db.count('study_cycles', [eq('status', 'active')])))
    await db.update('study_cycles', [eq('id', id)], { status: 'active' })
}

export function accuracy(records: QuestionRecord[]) {
  const total = records.reduce((n, r) => n + r.total, 0)
  const correct = records.reduce((n, r) => n + r.correct, 0)
  return { total, correct, percent: total ? Math.round((100 * correct) / total) : null }
}
