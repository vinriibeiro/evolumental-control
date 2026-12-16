// @vitest-environment node
import 'fake-indexeddb/auto'
import { describe, it, expect } from 'vitest'
import { LocalBackend } from '@/lib/data/local'
import { approve, groupOf, finishGroup, exerciseSet, sequence, letters, reconcile } from './groups'
import { stableId, install, defaultOrder, books, units, windows, reserve } from './plan'
import { qcFilters, qcUrl, validQc } from './qconcursos'

describe('BACEN', () => {
  it('preserva a origem, mantém os sumários e aponta cada leitura para o Qconcursos', () => {
    expect(books).toHaveLength(101)
    expect(new Set(units.map((u) => u.key)).size).toBe(509)
    expect(books.find((b) => b.key === '05-T2-01')?.subject).toBe('06')
    for (const u of units) {
      expect(u.end).toBeGreaterThanOrEqual(u.start)
      expect(u.end).toBeLessThanOrEqual(u.book.pages)
      expect(u.headings.length).toBeGreaterThan(0)
      const filter = qcFilters(u)[0]
      expect(filter?.path, u.key).toBeTruthy()
      const url = new URL(qcUrl(filter.path))
      expect(url.searchParams.get('examining_board_ids[]')).toBe('63')
      expect(validQc(url.href)).toBe(true)
      expect(new URL(qcUrl(filter.path, false)).search).toBe('')
    }
    expect(validQc('https://www.qconcursos.com.evil.example/')).toBe(false)
    expect(validQc('javascript:alert(1)')).toBe(false)
  })
  it('retoma instalação e confirmação sem duplicar nem substituir ciclo ativo', async () => {
    const db = new LocalBackend('bacen-test')
    const [saved] = await db.insert('study_cycles', [{ name: 'Antigo', status: 'active' }])
    await install(db, 50)
    await install(db, 60)
    expect(await db.count('study_cycle_items', [])).toBe(defaultOrder.length)
    expect(await db.count('subjects', [])).toBe(11)
    expect(await db.count('topics', [])).toBe(units.length)
    expect((await db.get('study_cycles', saved.id))?.status).toBe('active')
    const plan = { first: '2026-12-16', days: [1, 3, 5], minutes: 50, blocks: 2, weeks: 1 }
    expect(windows(plan)).toHaveLength(9)
    expect(await reserve(db, plan)).toBe(9)
    expect(await reserve(db, plan)).toBe(0)
    const topics = (await db.list('topics', { limit: 1000 })).rows
    expect(topics.every((t) => t.status === 'not_started' && t.completed_at == null)).toBe(true)
    expect(await reconcile(db, plan.first)).toBe(0)
    expect(await db.count('reviews', [])).toBe(0)
    expect(await db.count('question_records', [])).toBe(0)
    const byBook = (book: (typeof books)[number]) =>
      topics.find((t) => t.trail_key === 'bacen.' + book.key + '.' + book.units[0].start)!
    const topic = byBook(books[0])
    await approve(db, topic, '2026-12-16')
    expect(await db.count('reviews', [])).toBe(0)
    await approve(db, topic, '2026-12-16', true)
    await approve(db, topic, '2026-12-17', true)
    const first = (await db.list('reviews')).rows
    expect(first.map(groupOf)).toEqual(['A'])
    expect(first[0].scheduled_for).toBe('2026-12-16')
    const old = await stableId(topic.id + '-7')
    await db.insert('reviews', [
      {
        id: old,
        origin: 'auto',
        scheduled_for: '2026-12-23',
        topic_id: topic.id,
        subject_id: topic.subject_id,
        title: 'D+7 · Fixação · Teste',
      },
      { scheduled_for: '2026-12-23', topic_id: topic.id, subject_id: topic.subject_id, title: 'Manual' },
    ])
    await reconcile(db, '2026-12-17')
    expect((await db.get('reviews', old))?.status).toBe('cancelled')
    expect((await db.list('reviews')).rows.find((r) => r.title === 'Manual')?.status).toBe('planned')
    await finishGroup(db, first[0], books[0], '2026-12-17', [1, 9], 'Rever interpretação')
    await finishGroup(db, first[0], books[0], '2026-12-17', [1, 9], 'Rever interpretação')
    const outcomes = (await db.list('question_records')).rows
    expect(outcomes).toHaveLength(1)
    expect(outcomes[0]).toMatchObject({ wrong: 2, correct: 23, total: 25, board: null })
    expect(outcomes[0].notes).toContain('1, 9')
    const completeNext = async (book: (typeof books)[number], group: string) => {
      const rows = (await db.list('reviews')).rows.filter(
        (r) => r.subject_id === byBook(book).subject_id && r.status === 'planned' && groupOf(r),
      )
      expect(rows).toHaveLength(1)
      expect(rows[0].topic_id).toBe(byBook(book).id)
      expect(groupOf(rows[0])).toBe(group)
      const qc = exerciseSet(book, groupOf(rows[0])!).qc
      if (qc) await expect(finishGroup(db, rows[0], book, '2026-12-20', [], '')).rejects.toThrow('Qconcursos')
      await finishGroup(db, rows[0], book, '2026-12-20', [], '', { correct: qc - 1, board: 'FGV' })
    }
    for (let i = 1; i <= 3; i++) {
      await approve(db, byBook(books[i]), '2026-12-19', true)
      await expect(approve(db, byBook(books[i + 1]), '2026-12-19', true)).rejects.toThrow('grupo pendente')
      for (let j = 0; j <= i; j++) await completeNext(books[j], letters[i - j])
      expect(await reconcile(db, '2026-12-20')).toBe(0)
    }
    await approve(db, byBook(books.at(-1)!), '2026-12-30', true)
    expect((await db.list('reviews')).rows.some((r) => r.scheduled_for === '2026-12-30')).toBe(false)
    const short = books.filter((b) => b.subject === '10')
    await approve(db, byBook(short[0]), '2026-12-18', true)
    await completeNext(short[0], 'A')
    await approve(db, byBook(short[1]), '2026-12-19', true)
    for (const [i, g] of [
      [0, 'B'],
      [1, 'A'],
      [0, 'C'],
      [1, 'B'],
      [0, 'D'],
      [1, 'C'],
      [1, 'D'],
    ] as const)
      await completeNext(short[i], g)
    expect(
      (await db.list('reviews')).rows.filter((r) => r.subject_id === byBook(short[0]).subject_id && r.status === 'done'),
    ).toHaveLength(8)
    const software = books.filter((b) => b.subject === '07')
    for (let i = 0; i < 5; i++) {
      await approve(db, byBook(software[i]), '2026-12-18', true)
      for (let j = Math.max(0, i - 3); j <= i; j++) await completeNext(software[j], letters[i - j])
    }
    const mixed = (await db.list('question_records')).rows.filter(
      (r) => r.topic_id === byBook(software[3]).id && r.source?.endsWith('Grupo B'),
    )
    expect(mixed).toHaveLength(2)
    expect(mixed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ total: 5, correct: 5, board: null, source: 'Gran · Grupo B' }),
        expect.objectContaining({ total: 20, correct: 19, board: 'FGV', source: 'Qconcursos · Grupo B' }),
      ]),
    )
    await db.wipe()
  })
  it('ordena os PDFs da mesma disciplina do mais antigo ao mais recente e termina os grupos finais', () => {
    const plan = sequence('07')
    for (const [round, expected] of [
      ['A1'],
      ['B1', 'A2'],
      ['C1', 'B2', 'A3'],
      ['D1', 'C2', 'B3', 'A4'],
      ['D2', 'C3', 'B4', 'A5'],
    ].entries()) {
      expect(plan.filter((x) => x.round === round).map((x) => x.letter + (x.index + 1))).toEqual(expected)
    }
    expect(sequence('11')).toEqual([])
    expect(sequence('10').map((x) => x.letter + (x.index + 1))).toEqual(['A1', 'B1', 'A2', 'C1', 'B2', 'D1', 'C2', 'D2'])
  })
  it('usa até 50 questões consecutivas do Gran e completa baterias de 25 pelo Qconcursos', () => {
    expect(books.reduce((s, b) => s + b.total, 0)).toBe(5123)
    for (const b of books.filter((b) => b.total > 0)) {
      const sets = letters.map((l) => exerciseSet(b, l))
      expect(sets.flatMap((s) => s.gran)).toEqual(Array.from({ length: Math.min(50, b.total) }, (_, i) => i + 1))
      expect(sets.map((s) => s.qc + s.gran.length)).toEqual([25, 25, 25, 25])
      expect(sets.slice(2).map((s) => s.qc)).toEqual([25, 25])
    }
  })
})
