// @vitest-environment node
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { LocalBackend } from '@/lib/data/local'
import { eq } from '@/lib/data/types'
import { provisionBx, stableId } from './data'
import { ALL_SUBJECTS, BX_VERSION, DEFAULT_CYCLE, PDFS, RED_PDFS, readSettings, subjectTrail } from './model'

describe('provisionBx (novo cadastro com Plano BACEN completo e isolado por usuário)', () => {
  it('cria matérias, 117 PDFs + 8 aulas de discursiva, ciclo de 26h e data de início no dia do cadastro', async () => {
    const db = new LocalBackend(`bx-new-user-${crypto.randomUUID()}`)
    await provisionBx(db, 'user-novo-1', { today: '2027-01-05' })

    const subjects = (await db.list('subjects', { limit: 100 })).rows
    const topics = (await db.list('topics', { limit: 500 })).rows
    const profile = await db.getProfile()
    const bx = readSettings(profile.settings?.bx)

    expect(subjects).toHaveLength(ALL_SUBJECTS.length)
    expect(topics).toHaveLength(PDFS.length + RED_PDFS.length)
    expect(bx.v).toBe(BX_VERSION)
    expect(bx.config.start).toBe('2027-01-05')
    expect(bx.config.examDate).toBe('2027-04-11')
    expect(bx.config.weeklyHours).toBe(26)
    expect(bx.cycle.blocks).toHaveLength(DEFAULT_CYCLE.length)
    expect(bx.cycle.blocks.reduce((sum, b) => sum + b.minutes, 0)).toBe(26 * 60)
    expect(bx.cycle.rounds).toBe(0)
    expect(bx.cycle.done).toEqual([])
  })

  it('isola completamente dois usuários diferentes (IDs determinísticos distintos e zero vazamento)', async () => {
    const dbA = new LocalBackend(`bx-user-a-${crypto.randomUUID()}`)
    const dbB = new LocalBackend(`bx-user-b-${crypto.randomUUID()}`)

    await provisionBx(dbA, 'uid-vinicius', { today: '2027-01-02' })
    await provisionBx(dbB, 'uid-brother', { today: '2027-01-10' })

    const subA = (await dbA.list('subjects', { limit: 100 })).rows
    const subB = (await dbB.list('subjects', { limit: 100 })).rows
    const idsA = new Set(subA.map((s) => s.id))
    const idsB = new Set(subB.map((s) => s.id))

    expect(subA).toHaveLength(ALL_SUBJECTS.length)
    expect(subB).toHaveLength(ALL_SUBJECTS.length)
    // Nenhum ID de matéria colide entre os dois usuários no Supabase
    for (const id of idsA) expect(idsB.has(id)).toBe(false)

    // Cada usuário mantém sua própria data de início e progresso independente
    const profA = readSettings((await dbA.getProfile()).settings?.bx)
    const profB = readSettings((await dbB.getProfile()).settings?.bx)
    expect(profA.config.start).toBe('2027-01-02')
    expect(profB.config.start).toBe('2027-01-10')

    // Progresso no usuário A não altera o usuário B
    const dadosA = await stableId(`uid-vinicius:${subjectTrail('dados')}`)
    const topicsA = (await dbA.list('topics', { filters: [eq('subject_id', dadosA)], limit: 50 })).rows
    await dbA.update('topics', [eq('id', topicsA[0].id)], { status: 'completed', completed_at: '2027-01-02T12:00:00Z' })

    const topicsB = (await dbB.list('topics', { limit: 500 })).rows
    expect(topicsB.every((t) => t.status === 'not_started')).toBe(true)
  })

  it('é idempotente: rodar novamente não duplica itens nem sobrescreve o progresso ou data inicial', async () => {
    const db = new LocalBackend(`bx-idempotent-${crypto.randomUUID()}`)
    await provisionBx(db, 'uid-repeat', { today: '2027-01-03' })

    const beforeSubjects = (await db.list('subjects', { limit: 100 })).rows
    const beforeTopics = (await db.list('topics', { limit: 500 })).rows
    await db.update('topics', [eq('id', beforeTopics[0].id)], { status: 'completed', completed_at: '2027-01-04T15:00:00Z' })

    // Segunda chamada em data posterior não pode resetar nada nem duplicar
    await provisionBx(db, 'uid-repeat', { today: '2027-02-01' })

    const afterSubjects = (await db.list('subjects', { limit: 100 })).rows
    const afterTopics = (await db.list('topics', { limit: 500 })).rows
    const bx = readSettings((await db.getProfile()).settings?.bx)

    expect(afterSubjects).toHaveLength(beforeSubjects.length)
    expect(afterTopics).toHaveLength(beforeTopics.length)
    expect(bx.config.start).toBe('2027-01-03')
    expect(afterTopics.find((t) => t.id === beforeTopics[0].id)?.status).toBe('completed')
  })
})
