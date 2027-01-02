// Camada de dados do Plano BACEN: lê tudo de uma vez e entrega índices prontos para as telas.
import { useCallback, useMemo } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useBackend } from '@/app/data'
import { useAuth } from '@/app/auth'
import { invalidateTables, useAll, useSessions } from '@/hooks/data'
import { useProfile, useSettings } from '@/hooks/useSettings'
import { eq, gte, inList, type DataBackend, type Filter, type SessionWithPauses } from '@/lib/data/types'
import { dayKey, todayKey } from '@/lib/time'
import { netSeconds } from '@/lib/timer/engine'
import type { QuestionRecord, Review, Subject as DbSubject, Topic, ActivityType, SessionSource, TableName } from '@/types/db'
import { addManualSession } from '@/services/sessions'
import seed from './seed.json'
import {
  ALL_SUBJECTS,
  BX_VERSION,
  DEFAULT_CONFIG,
  DEFAULT_CYCLE,
  ERRO_PREFIX,
  PDF,
  PDFS,
  PROVAS,
  RED_PDFS,
  SRC,
  SUBJECT,
  cycleKeyOf,
  decodeSessionNotes,
  encodeSessionNotes,
  groupSource,
  packMeta,
  pdfTrail,
  readSettings,
  redPdfTrail,
  subjectTrail,
  unpackMeta,
  type BxSettings,
  type CycleKey,
  type GroupResult,
} from './model'

export async function stableId(key: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

export interface Study {
  id: string
  start: number
  end: number
  day: string
  seconds: number
  subject: string | null
  cycle: CycleKey | null
  pdf: string | null
  activity: ActivityType
  pages: number
  videos: number
  text: string
  sourceLabel: string | null
}
export interface Erro {
  id: string
  date: string
  subject: string | null
  pdf: string | null
  assunto: string
  questao: string
  motivo: string
  regra: string
  link: string
  redoOn: string
  redone: boolean
  redoneAt: string | null
  row: Review
}
export type RecMeta = { a?: string; o?: string; m?: number; d?: number; l?: number; c1?: number; c2?: number; c3?: number; f?: string }

const TABLES: TableName[] = ['subjects', 'topics', 'question_records', 'reviews', 'study_sessions', 'study_session_pauses', 'profiles']

export function useBx() {
  const settingsAll = useSettings()
  const profile = useProfile()
  const bx = useMemo(() => readSettings(profile.data?.settings?.bx), [profile.data?.settings?.bx])
  const tz = settingsAll.timezone
  const today = todayKey(tz)

  const subjectsQ = useAll('subjects', {})
  const bxSubjects = useMemo(() => (subjectsQ.data ?? []).filter((s) => s.trail_key?.startsWith('bx.')), [subjectsQ.data])
  const subjectIds = bxSubjects.map((s) => s.id)
  const topicsQ = useAll('topics', { filters: [inList('subject_id', subjectIds)] }, { enabled: subjectIds.length > 0 })
  const recordsQ = useAll('question_records', {})
  const reviewsQ = useAll('reviews', { filters: [eq('origin', 'manual')] })
  const sinceIso = new Date(`${bx.config.start}T00:00:00-03:00`).toISOString()
  const sessionsQ = useSessions({ filters: [eq('status', 'completed'), gte('started_at', sinceIso)], order: [{ column: 'started_at' }] })

  const idx = useMemo(() => {
    const subjectByBx = new Map<string, DbSubject>()
    const bxBySubject = new Map<string, string>()
    for (const s of bxSubjects) {
      const id = s.trail_key!.slice(3)
      subjectByBx.set(id, s)
      bxBySubject.set(s.id, id)
    }
    const topicByPdf = new Map<string, Topic>()
    const pdfByTopic = new Map<string, string>()
    const redTopics = new Map<number, Topic>()
    for (const t of topicsQ.data ?? []) {
      const key = t.trail_key?.slice(3)
      if (!key) continue
      if (key.startsWith('red.')) redTopics.set(Number(key.slice(4)), t)
      else {
        topicByPdf.set(key, t)
        pdfByTopic.set(t.id, key)
      }
    }
    const groups = new Map<string, QuestionRecord>()
    const avulsas: QuestionRecord[] = []
    const provas = new Map<number, QuestionRecord>()
    const provasRlm = new Map<number, QuestionRecord>()
    const sims = new Map<number, QuestionRecord>()
    const reds = new Map<number, QuestionRecord>()
    for (const r of recordsQ.data ?? []) {
      const src = r.source ?? ''
      if (src.startsWith(SRC.group)) groups.set(src.slice(SRC.group.length), r)
      else if (src === SRC.avulsa) avulsas.push(r)
      else if (src.startsWith(SRC.prova)) provas.set(Number(src.slice(SRC.prova.length)), r)
      else if (src.startsWith(SRC.provaRlm)) provasRlm.set(Number(src.slice(SRC.provaRlm.length)), r)
      else if (src.startsWith(SRC.sim)) sims.set(Number(src.slice(SRC.sim.length)), r)
      else if (src.startsWith(SRC.red)) reds.set(Number(src.slice(SRC.red.length)), r)
    }
    avulsas.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.created_at.localeCompare(a.created_at)))
    const erros: Erro[] = (reviewsQ.data ?? [])
      .filter((r) => r.notes?.startsWith(ERRO_PREFIX))
      .map((r) => {
        const m = unpackMeta<{ date: string; assunto: string; questao: string; motivo: string; regra: string; link: string }>(r.notes)
        return {
          id: r.id,
          date: m.date ?? r.created_at.slice(0, 10),
          subject: r.subject_id ? (bxBySubject.get(r.subject_id) ?? null) : null,
          pdf: r.topic_id ? (pdfByTopic.get(r.topic_id) ?? null) : null,
          assunto: m.assunto ?? '',
          questao: m.questao ?? r.title,
          motivo: m.motivo ?? '',
          regra: m.regra ?? '',
          link: m.link ?? '',
          redoOn: r.scheduled_for,
          redone: r.status === 'done',
          redoneAt: r.done_at,
          row: r,
        }
      })
      .sort((a, b) => (a.date < b.date ? 1 : -1))
    const studies: Study[] = (sessionsQ.data ?? []).map((s: SessionWithPauses) => {
      const subject = s.subject_id ? (bxBySubject.get(s.subject_id) ?? null) : null
      const notes = decodeSessionNotes(s.notes)
      const start = Date.parse(s.started_at)
      return {
        id: s.id,
        start,
        end: s.ended_at ? Date.parse(s.ended_at) : start,
        day: dayKey(start, tz),
        seconds: netSeconds(s, s.pauses),
        subject,
        cycle: cycleKeyOf(subject),
        pdf: s.topic_id ? (pdfByTopic.get(s.topic_id) ?? null) : null,
        activity: s.activity_type,
        pages: notes.pages,
        videos: notes.videos,
        text: notes.text,
        sourceLabel: s.source?.label ?? null,
      }
    })
    return { subjectByBx, bxBySubject, topicByPdf, pdfByTopic, redTopics, groups, avulsas, provas, provasRlm, sims, reds, erros, studies }
  }, [bxSubjects, topicsQ.data, recordsQ.data, reviewsQ.data, sessionsQ.data, tz])

  const theory = useCallback((key: string) => idx.topicByPdf.get(key)?.status === 'completed', [idx])
  const theoryDate = useCallback((key: string) => {
    const t = idx.topicByPdf.get(key)
    return t?.status === 'completed' && t.completed_at ? dayKey(Date.parse(t.completed_at), tz) : null
  }, [idx, tz])
  const result = useCallback((key: string, g: number): GroupResult | undefined => {
    const r = idx.groups.get(`${key}:${g}`)
    return r ? { correct: r.correct, total: r.total } : undefined
  }, [idx])

  const rawBx = profile.data?.settings?.bx as { v?: number } | undefined
  const rawVersion = typeof rawBx?.v === 'number' ? rawBx.v : 0
  const ready = PDFS.every((p) => idx.topicByPdf.has(p.key)) && ALL_SUBJECTS.every((s) => idx.subjectByBx.has(s.id))
  const loading = subjectsQ.isPending || recordsQ.isPending || reviewsQ.isPending || sessionsQ.isPending || profile.isPending || (subjectIds.length > 0 && topicsQ.isPending)
  const error = subjectsQ.error || topicsQ.error || recordsQ.error || reviewsQ.error || sessionsQ.error || profile.error

  return { ...idx, bx, rawVersion, cfg: bx.config, tz, today, theory, theoryDate, result, ready, loading, error, hourFormat: settingsAll.hourFormat }
}
export type Bx = ReturnType<typeof useBx>

// ---------- mutações ----------

function useMut<A>(fn: (db: DataBackend, uid: string, args: A) => Promise<unknown>, tables: TableName[] = TABLES) {
  const backend = useBackend()
  const auth = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (args: A) => fn(backend, auth.user?.id ?? 'local', args),
    onSettled: () => invalidateTables(qc, tables),
  })
}

/** Atualiza profiles.settings.bx lendo a versão mais recente do servidor (não apaga mudanças de outra aba). */
export function useUpdateBx() {
  return useMut<(s: BxSettings) => BxSettings>(async (db, _uid, change) => {
    const current = await db.getProfile()
    const next = change(readSettings(current.settings?.bx))
    await db.updateProfile({ settings: { ...current.settings, bx: next as unknown as Record<string, unknown> } })
  }, ['profiles'])
}

async function ensureCatalog(db: DataBackend, uid: string) {
  const subjects = await allRows(db, 'subjects')
  const have = new Map(subjects.filter((s) => s.trail_key?.startsWith('bx.')).map((s) => [s.trail_key!, s]))
  const newSubjects = []
  for (const [i, s] of ALL_SUBJECTS.entries()) {
    const existing = have.get(subjectTrail(s.id))
    if (existing) {
      if (existing.name !== s.name || existing.color !== s.color) {
        await db.update('subjects', [eq('id', existing.id)], { name: s.name, color: s.color, exam: 'BACEN · Auditor - Perfil 3: Inteligência de Dados (FGV)' })
      }
      continue
    }
    newSubjects.push({ id: await stableId(`${uid}:${subjectTrail(s.id)}`), name: s.name, color: s.color, trail_key: subjectTrail(s.id), exam: 'BACEN · Auditor - Perfil 3: Inteligência de Dados (FGV)', sort_order: 100 + i })
  }
  if (newSubjects.length) {
    try {
      for (const row of await db.insert('subjects', newSubjects)) have.set(row.trail_key!, row)
    } catch (e) {
      if ((e as { code?: string })?.code !== 'duplicate') throw e
      for (const s of await allRows(db, 'subjects')) if (s.trail_key?.startsWith('bx.')) have.set(s.trail_key, s)
    }
  }
  const sid = (id: string) => have.get(subjectTrail(id))!.id
  const topics = await allRows(db, 'topics', [inList('subject_id', [...have.values()].map((s) => s.id))])
  const haveTopic = new Map(topics.map((t) => [t.trail_key, t]))
  const newTopics = []
  for (const p of PDFS) {
    const existing = haveTopic.get(pdfTrail(p.key))
    if (existing) {
      if (existing.name !== p.title) await db.update('topics', [eq('id', existing.id)], { name: p.title })
      continue
    }
    newTopics.push({ id: await stableId(`${uid}:${pdfTrail(p.key)}`), subject_id: sid(p.subject), name: p.title, sort_order: p.n, trail_key: pdfTrail(p.key) })
  }
  for (const p of RED_PDFS) {
    const existing = haveTopic.get(redPdfTrail(p.n))
    if (existing) {
      if (existing.name !== p.title) await db.update('topics', [eq('id', existing.id)], { name: p.title })
      continue
    }
    newTopics.push({ id: await stableId(`${uid}:${redPdfTrail(p.n)}`), subject_id: sid('red'), name: p.title, sort_order: p.n, trail_key: redPdfTrail(p.n) })
  }
  for (let i = 0; i < newTopics.length; i += 200) {
    try {
      await db.insert('topics', newTopics.slice(i, i + 200))
    } catch (e) {
      if ((e as { code?: string })?.code !== 'duplicate') throw e
    }
  }
  return { have, sid }
}

async function removeChunks(db: DataBackend, table: TableName, col: string, ids: string[]) {
  for (let i = 0; i < ids.length; i += 100) await db.remove(table, [inList(col, ids.slice(i, i + 100))])
}

/**
 * Provisiona o Plano BACEN completo (matérias, PDFs, ciclo de 26h e configurações) na conta do usuário.
 * Seguro para chamar repetidas vezes (idempotente) e isolado por usuário via `uid` + RLS.
 */
export async function provisionBx(db: DataBackend, uid: string, opts: { today?: string; importSheet?: boolean } = {}) {
  const { sid } = await ensureCatalog(db, uid)
  const current = await db.getProfile()
  const nowIso = new Date().toISOString()
  const upgraded = readSettings(current.settings?.bx)
  if (!current.settings?.bx) {
    if (opts.today) upgraded.config.start = opts.today
    upgraded.cycle.since = nowIso
    upgraded.cycle.doneSince = nowIso
  }
  await db.updateProfile({ settings: { ...current.settings, bx: upgraded as unknown as Record<string, unknown> } })
  if (opts.importSheet) await importSeed(db, uid, sid)
}

/** Cria as matérias e os PDFs do plano (só o que falta), iniciando limpo do zero. */
export function useSetup() {
  return useMut<{ today?: string; importSheet?: boolean }>(async (db, uid, args) => {
    await provisionBx(db, uid, args)
  })
}

/**
 * Zera completamente o Plano BACEN para iniciar do zero:
 * apaga sessões e pausas do plano, registros de questões (grupos G1–G4, avulsas, provas PT/RLM,
 * simulados e discursivas), caderno de erros, tópicos concluídos, matérias obsoletas do pré-edital,
 * diário, vídeos assistidos e reinicia o ciclo de 26h no bloco 1 com 0 voltas.
 */
export function useResetBx() {
  return useMut<{ today: string }>(async (db, uid, { today }) => {
    const subjects = await allRows(db, 'subjects')
    const allBxSubjects = subjects.filter((s) => s.trail_key?.startsWith('bx.'))
    const bxSubjectIds = new Set(allBxSubjects.map((s) => s.id))
    const validTrails = new Set(ALL_SUBJECTS.map((s) => subjectTrail(s.id)))

    // 1. Apagar sessões de estudo (e pausas) das matérias do plano
    const sessions = await allRows(db, 'study_sessions')
    const bxSessionIds = sessions.filter((s) => (s.subject_id && bxSubjectIds.has(s.subject_id)) || s.source?.id?.startsWith('bx:')).map((s) => s.id)
    if (bxSessionIds.length) {
      await removeChunks(db, 'study_session_pauses', 'session_id', bxSessionIds)
      await removeChunks(db, 'study_sessions', 'id', bxSessionIds)
    }

    // 2. Apagar todos os registros de questões do plano (G1–G4, avulsas, provas PT/RLM, simulados, discursivas)
    const records = await allRows(db, 'question_records')
    const bxRecordIds = records.filter((r) => r.source?.startsWith('bx:') || (r.subject_id && bxSubjectIds.has(r.subject_id))).map((r) => r.id)
    if (bxRecordIds.length) await removeChunks(db, 'question_records', 'id', bxRecordIds)

    // 3. Apagar caderno de erros do plano
    const reviews = await allRows(db, 'reviews')
    const bxErroIds = reviews.filter((r) => r.notes?.startsWith(ERRO_PREFIX) || (r.subject_id && bxSubjectIds.has(r.subject_id))).map((r) => r.id)
    if (bxErroIds.length) await removeChunks(db, 'reviews', 'id', bxErroIds)

    // 4. Remover matérias obsoletas de versões anteriores do pré-edital (e seus tópicos)
    const obsoleteSubjectIds = allBxSubjects.filter((s) => !validTrails.has(s.trail_key!)).map((s) => s.id)
    if (obsoleteSubjectIds.length) {
      await removeChunks(db, 'topics', 'subject_id', obsoleteSubjectIds)
      await removeChunks(db, 'subjects', 'id', obsoleteSubjectIds)
    }

    // 5. Garantir todas as matérias e PDFs do Edital Perfil 3 e resetar o status dos tópicos
    const { have } = await ensureCatalog(db, uid)
    const currentSubjectIds = [...have.values()].filter((s) => validTrails.has(s.trail_key!)).map((s) => s.id)
    if (currentSubjectIds.length) {
      const topics = await allRows(db, 'topics', [inList('subject_id', currentSubjectIds)])
      const resetIds = topics.filter((t) => t.status !== 'not_started' || t.completed_at !== null).map((t) => t.id)
      for (let i = 0; i < resetIds.length; i += 100) {
        await db.update('topics', [inList('id', resetIds.slice(i, i + 100))], {
          status: 'not_started',
          completed_at: null,
          mastery: 0,
          knowledge: null,
          practiced_at: null,
        })
      }
    }

    // 6. Gravar configurações zeradas (ciclo no bloco 1, 0 voltas, início hoje, prova 11/04/2027)
    const current = await db.getProfile()
    const nowIso = new Date().toISOString()
    const fresh: BxSettings = {
      v: BX_VERSION,
      config: { ...DEFAULT_CONFIG, start: today, end: DEFAULT_CONFIG.end, examDate: DEFAULT_CONFIG.examDate },
      cycle: { blocks: DEFAULT_CYCLE.map((b) => ({ ...b })), since: nowIso, rounds: 0, done: [], doneSince: nowIso, restarts: [] },
      watched: [],
      redPdfs: {},
      diary: {},
    }
    await db.updateProfile({ settings: { ...current.settings, bx: fresh as unknown as Record<string, unknown> } })
  })
}

async function allRows<T extends TableName>(db: DataBackend, table: T, filters: Filter[] = []) {
  const out = []
  for (let offset = 0; ; offset += 1000) {
    const { rows } = await db.list(table, { filters, limit: 1000, offset, order: [{ column: 'id' }] })
    out.push(...rows)
    if (rows.length < 1000) break
  }
  return out
}

async function importSeed(db: DataBackend, uid: string, sid: (id: string) => string) {
  const topics = await allRows(db, 'topics', [])
  const topicId = new Map(topics.map((t) => [t.trail_key, t.id]))
  const knownSubjects = new Set(ALL_SUBJECTS.map((s) => s.id))
  for (const t of seed.theory as Array<{ pdf: string; date?: string }>) {
    const pdf = PDF.get(t.pdf)
    if (!pdf) continue
    await db.update('topics', [eq('trail_key', pdfTrail(t.pdf)), eq('subject_id', sid(pdf.subject))], {
      status: 'completed',
      completed_at: t.date ? new Date(`${t.date}T12:00:00-03:00`).toISOString() : new Date().toISOString(),
    })
  }
  for (const g of seed.groups as Array<{ pdf: string; g: number; correct: number; total: number }>) {
    const pdf = PDF.get(g.pdf)
    if (!pdf) continue
    await upsertRecord(db, uid, groupSource(g.pdf, g.g), {
      subject_id: sid(pdf.subject), topic_id: topicId.get(pdfTrail(g.pdf)) ?? null, date: '2026-12-26', total: g.total, correct: g.correct, wrong: g.total - g.correct, board: 'FGV',
    })
  }
  for (const p of seed.provas as Array<{ n: number; date?: string; correct: number; minutes?: number; notes?: string }>) {
    const prova = PROVAS.find((x) => x.n === p.n)
    if (!prova) continue
    await upsertRecord(db, uid, SRC.prova + p.n, {
      subject_id: sid('port'), topic_id: null, date: p.date ?? '2026-12-31', total: prova.qtd ?? 1, correct: p.correct, wrong: (prova.qtd ?? 1) - p.correct, board: 'FGV', exam: prova.name,
      notes: packMeta({ m: p.minutes ?? undefined, o: p.notes ?? undefined }),
    })
  }
  for (const s of seed.sessions as Array<{ start: string; end: string; net: number; subject: string | null; pdf: string | null; activity: string; pages: number | null; videos: number | null; note: string | null }>) {
    if (s.subject && !knownSubjects.has(s.subject)) continue
    const id = await stableId(`${uid}:sheet-session:${s.start}`)
    if (await db.get('study_sessions', id)) continue
    const start = Date.parse(s.start)
    const end = Date.parse(s.end)
    await db.insert('study_sessions', [{
      id,
      subject_id: s.subject ? sid(s.subject) : null,
      topic_id: s.pdf && PDF.has(s.pdf) ? (topicId.get(pdfTrail(s.pdf)) ?? null) : null,
      activity_type: s.activity as ActivityType,
      mode: 'stopwatch',
      status: 'completed',
      started_at: new Date(start).toISOString(),
      ended_at: new Date(end).toISOString(),
      notes: encodeSessionNotes(s.pages, s.videos, s.note ?? ''),
      cycle_id: null,
      cycle_item_id: null,
    }])
    const pausedMs = Math.max(0, end - start - s.net * 1000)
    if (pausedMs >= 1000) {
      await db.insert('study_session_pauses', [{ session_id: id, kind: 'pause', started_at: new Date(end - pausedMs).toISOString(), ended_at: new Date(end).toISOString() }])
    }
  }
  const current = await db.getProfile()
  const bx = readSettings(current.settings?.bx)
  await db.updateProfile({
    settings: { ...current.settings, bx: { ...bx, cycle: { ...bx.cycle, since: `${seed.cycleSince?.slice(0, 10) ?? bx.config.start}T00:00:00-03:00` }, imported: seed.snapshot } as unknown as Record<string, unknown> },
  })
}

type RecordFields = Pick<QuestionRecord, 'subject_id' | 'topic_id' | 'date' | 'total' | 'correct' | 'wrong'> & Partial<Pick<QuestionRecord, 'board' | 'exam' | 'notes'>>

async function upsertRecord(db: DataBackend, uid: string, source: string, fields: RecordFields) {
  const id = await stableId(`${uid}:${source}`)
  const existing = await db.get('question_records', id)
  if (existing) return (await db.update('question_records', [eq('id', id)], { ...fields, source }))[0]
  return (await db.insert('question_records', [{ id, source, ...fields }]))[0]
}

export function useSetTheory() {
  return useMut<{ pdf: string; done: boolean; date?: string }>(async (db, _uid, { pdf, done, date }) => {
    const p = PDF.get(pdf)!
    const subjects = await allRows(db, 'subjects')
    const subject = subjects.find((s) => s.trail_key === subjectTrail(p.subject))
    if (!subject) return
    await db.update('topics', [eq('trail_key', pdfTrail(pdf)), eq('subject_id', subject.id)], done
      ? { status: 'completed', completed_at: new Date(`${date ?? new Date().toISOString().slice(0, 10)}T12:00:00-03:00`).toISOString() }
      : { status: 'in_progress', completed_at: null })
  }, ['topics'])
}

export interface ManualStudyArgs {
  subject: string
  pdf: string | null
  activity: ActivityType
  startedAt: number
  minutes: number
  pages: number | null
  videos: number | null
  note: string
  source: SessionSource | null
  markTheory?: boolean
  day: string
}

/** Registra tempo de estudo manual (sem usar o cronômetro): entra no ciclo, no Diário e nas metas semanais. */
export function useAddManualStudy() {
  return useMut<ManualStudyArgs>(async (db, _uid, a) => {
    const subjects = await allRows(db, 'subjects')
    const subject = subjects.find((s) => s.trail_key === subjectTrail(a.subject))
    let topicId: string | null = null
    if (a.pdf && subject) {
      const topics = await allRows(db, 'topics', [eq('subject_id', subject.id), eq('trail_key', pdfTrail(a.pdf))])
      topicId = topics[0]?.id ?? null
    }
    await addManualSession(db, {
      subject_id: subject?.id ?? null,
      topic_id: topicId,
      activity_type: a.activity,
      started_at: a.startedAt,
      duration_minutes: a.minutes,
      notes: encodeSessionNotes(a.pages, a.videos, a.note),
      source: a.source,
    })
    if (a.markTheory && a.pdf && subject) {
      await db.update('topics', [eq('trail_key', pdfTrail(a.pdf)), eq('subject_id', subject.id)], {
        status: 'completed',
        completed_at: new Date(`${a.day}T12:00:00-03:00`).toISOString(),
      })
    }
  }, ['study_sessions', 'study_session_pauses', 'topics'])
}

export function useSaveGroup() {
  return useMut<{ pdf: string; g: number; result: GroupResult | null; date: string; subjectId: string; topicId: string | null }>(async (db, uid, a) => {
    const source = groupSource(a.pdf, a.g)
    if (!a.result) return db.remove('question_records', [eq('id', await stableId(`${uid}:${source}`))])
    return upsertRecord(db, uid, source, { subject_id: a.subjectId, topic_id: a.topicId, date: a.date, total: a.result.total, correct: a.result.correct, wrong: a.result.total - a.result.correct, board: 'FGV' })
  }, ['question_records'])
}

/** Provas, simulados e redações: um registro por número. `null` apaga. */
export function useSaveNumbered() {
  return useMut<{ source: string; fields: RecordFields | null }>(async (db, uid, { source, fields }) => {
    if (!fields) return db.remove('question_records', [eq('id', await stableId(`${uid}:${source}`))])
    return upsertRecord(db, uid, source, fields)
  }, ['question_records'])
}

export function useSaveAvulsa() {
  return useMut<{ id?: string; fields: RecordFields | null }>(async (db, _uid, { id, fields }) => {
    if (!fields) return id && db.remove('question_records', [eq('id', id)])
    if (id) return db.update('question_records', [eq('id', id)], fields)
    return db.insert('question_records', [{ ...fields, source: SRC.avulsa }])
  }, ['question_records'])
}

export interface ErroInput {
  date: string
  subjectId: string | null
  topicId: string | null
  assunto: string
  questao: string
  motivo: string
  regra: string
  link: string
  redoOn: string
}
export function useSaveErro() {
  return useMut<{ id?: string; input: ErroInput | null; redone?: boolean }>(async (db, _uid, { id, input, redone }) => {
    if (id && !input && redone === undefined) return db.remove('reviews', [eq('id', id)])
    if (id && redone !== undefined && !input) {
      return db.update('reviews', [eq('id', id)], redone ? { status: 'done', done_at: new Date().toISOString() } : { status: 'planned', done_at: null })
    }
    if (!input) return
    const title = (input.questao || input.assunto || 'Questão errada').slice(0, 280)
    const row = {
      subject_id: input.subjectId,
      topic_id: input.topicId,
      title,
      scheduled_for: input.redoOn,
      origin: 'manual' as const,
      notes: ERRO_PREFIX + JSON.stringify({ date: input.date, assunto: input.assunto, questao: input.questao, motivo: input.motivo, regra: input.regra, link: input.link }).slice(0, 3900),
    }
    if (id) return db.update('reviews', [eq('id', id)], row)
    return db.insert('reviews', [row])
  }, ['reviews'])
}

export function useSetRedPdf() {
  const update = useUpdateBx()
  return (n: number, date: string | null) =>
    update.mutateAsync((s) => {
      const redPdfs = { ...s.redPdfs }
      if (date) redPdfs[String(n)] = date
      else delete redPdfs[String(n)]
      return { ...s, redPdfs }
    })
}

export function subjectLabel(id: string | null | undefined) {
  return id ? (SUBJECT.get(id)?.name ?? ALL_SUBJECTS.find((s) => s.id === id)?.name ?? '—') : '—'
}
