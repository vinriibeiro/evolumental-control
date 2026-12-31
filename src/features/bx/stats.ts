// Indicadores do plano (o que a aba Painel e a aba Ajustes da planilha calculavam).
import { useMemo } from 'react'
import { addDays, eachDay, startOfWeek, zonedDayStart } from '@/lib/time'
import type { Bx } from './data'
import {
  CYCLE_KEYS,
  CYCLE_LABEL,
  CYCLE_MEMBERS,
  PROVAS,
  PROVAS_RLM,
  REASONS,
  SUBJECTS,
  TEMAS,
  WEIGHTS,
  allocateCycle,
  cycleRounds,
  mockSchedule,
  nextStep,
  planWeek,
  planWeeks,
  rate,
  streaks,
  targetDate,
  unpackMeta,
  type CycleKey,
  type Subject,
} from './model'
import type { RecMeta } from './data'

export interface SubjectStats {
  subject: Subject
  theoryDone: number
  theoryPct: number
  groupsDone: number
  blocksPct: number
  questions: number
  correct: number
  rate: number | null
  seconds: number
  next: ReturnType<typeof nextStep>
}

export function computeStats(bx: Bx) {
  const { cfg, today, studies, theory, result } = bx

  // ---- matérias ----
  const avulsaBy = new Map<string, { q: number; c: number }>()
  for (const r of bx.avulsas) {
    const id = r.subject_id ? bx.bxBySubject.get(r.subject_id) : undefined
    if (!id) continue
    const cur = avulsaBy.get(id) ?? { q: 0, c: 0 }
    cur.q += r.total
    cur.c += r.correct
    avulsaBy.set(id, cur)
  }
  const secondsBy = new Map<string, number>()
  for (const s of studies) if (s.subject) secondsBy.set(s.subject, (secondsBy.get(s.subject) ?? 0) + s.seconds)

  const subjects: SubjectStats[] = SUBJECTS.map((subject) => {
    let theoryDone = 0
    let groupsDone = 0
    let q = 0
    let c = 0
    for (const p of subject.pdfs) {
      if (theory(p.key)) theoryDone++
      for (let g = 1; g <= 4; g++) {
        const r = result(p.key, g)
        if (!r) continue
        groupsDone++
        q += r.total
        c += r.correct
      }
    }
    const av = avulsaBy.get(subject.id)
    if (av) {
      q += av.q
      c += av.c
    }
    return {
      subject,
      theoryDone,
      theoryPct: theoryDone / subject.pdfs.length,
      groupsDone,
      blocksPct: groupsDone / (subject.pdfs.length * 4),
      questions: q,
      correct: c,
      rate: q ? c / q : null,
      seconds: secondsBy.get(subject.id) ?? 0,
      next: nextStep(subject, theory, result),
    }
  })

  // ---- português e RLM (provas anteriores FGV + avulsas) ----
  const provasDone = [...bx.provas.values()]
  const portAv = avulsaBy.get('port') ?? { q: 0, c: 0 }
  const portQ = provasDone.reduce((t, r) => t + r.total, 0) + portAv.q
  const portC = provasDone.reduce((t, r) => t + r.correct, 0) + portAv.c
  const nextProva = PROVAS.find((p) => !bx.provas.has(p.n)) ?? null
  const provaRates = provasDone.map((r) => r.correct / r.total)
  const provaMinutes = provasDone.map((r) => unpackMeta<RecMeta>(r.notes).m).filter((m): m is number => typeof m === 'number')

  const provasRlmDone = [...bx.provasRlm.values()]
  const rlmAv = avulsaBy.get('rlm') ?? { q: 0, c: 0 }
  const rlmQ = provasRlmDone.reduce((t, r) => t + r.total, 0) + rlmAv.q
  const rlmC = provasRlmDone.reduce((t, r) => t + r.correct, 0) + rlmAv.c
  const nextProvaRlm = PROVAS_RLM.find((p) => !bx.provasRlm.has(p.n)) ?? null
  const provaRlmRates = provasRlmDone.map((r) => r.correct / r.total)
  const provaRlmMinutes = provasRlmDone.map((r) => unpackMeta<RecMeta>(r.notes).m).filter((m): m is number => typeof m === 'number')

  const matQ = subjects.reduce((t, s) => t + s.questions, 0)
  const matC = subjects.reduce((t, s) => t + s.correct, 0)
  const totalQ = matQ + portQ + rlmQ
  const totalC = matC + portC + rlmC

  // ---- tempo ----
  const secondsByDay = new Map<string, number>()
  for (const s of studies) secondsByDay.set(s.day, (secondsByDay.get(s.day) ?? 0) + s.seconds)
  // semanas de segunda a domingo, como o ciclo
  const weekStart = startOfWeek(today)
  const weekDays = eachDay(weekStart, addDays(weekStart, 6))
  const weekSeconds = weekDays.reduce((t, d) => t + (secondsByDay.get(d) ?? 0), 0)
  const todaySeconds = secondsByDay.get(today) ?? 0
  const totalSeconds = studies.reduce((t, s) => t + s.seconds, 0)
  const planDays = eachDay(cfg.start, addDays(targetDate(cfg), 0))
  const counted = (d: string) => (secondsByDay.get(d) ?? 0) >= cfg.dayMinutes * 60 || Boolean(bx.bx.diary[d]?.studied)
  const streak = streaks(planDays, counted, today)
  const daysStudied = planDays.filter((d) => d <= today && counted(d)).length

  // ---- ciclo ----
  const nowMs = Date.now()
  const origin = zonedDayStart(cfg.start, bx.tz)
  const doneFor = Date.parse(bx.bx.cycle.doneSince ?? bx.bx.cycle.since)
  const rounds = cycleRounds({
    blocks: bx.bx.cycle.blocks,
    origin,
    since: Date.parse(bx.bx.cycle.since),
    restarts: (bx.bx.cycle.restarts ?? []).map((r) => Date.parse(r)),
    now: nowMs,
    done: bx.bx.cycle.done,
    doneSince: doneFor,
    studies,
  })
  const since = rounds.start
  const manualDone = doneFor === since ? bx.bx.cycle.done : []
  const cycleMinutes: Partial<Record<CycleKey, number>> = {}
  const todayByKey: Partial<Record<CycleKey, number>> = {}
  for (const s of studies) {
    if (!s.cycle) continue
    if (s.start >= since) cycleMinutes[s.cycle] = (cycleMinutes[s.cycle] ?? 0) + s.seconds / 60
    if (s.day === today) todayByKey[s.cycle] = (todayByKey[s.cycle] ?? 0) + s.seconds / 60
  }
  const blocks = allocateCycle(bx.bx.cycle.blocks, manualDone, cycleMinutes)
  const cycleTotal = blocks.reduce((t, b) => t + b.minutes, 0)
  const cycleDone = blocks.reduce((t, b) => t + b.studied, 0)
  const nextBlock = blocks.find((b) => !b.done) ?? null

  // ---- projeção: onde ganhar pontos ----
  const rateByKey = (k: CycleKey) => {
    if (k === 'port') return portQ ? portC / portQ : null
    if (k === 'rlm') return rlmQ ? rlmC / rlmQ : null
    const list = subjects.filter((s) => CYCLE_MEMBERS[k].includes(s.subject.id))
    const q = list.reduce((t, s) => t + s.questions, 0)
    return q ? list.reduce((t, s) => t + s.correct, 0) / q : null
  }
  const theoryByKey = (k: CycleKey) => {
    if (k === 'port' || k === 'rlm') return null
    const list = subjects.filter((s) => CYCLE_MEMBERS[k].includes(s.subject.id))
    const total = list.reduce((t, s) => t + s.subject.pdfs.length, 0)
    return total ? list.reduce((t, s) => t + s.theoryDone, 0) / total : 0
  }
  const points = CYCLE_KEYS.map((k) => {
    const r = rateByKey(k)
    const weight = WEIGHTS[k]
    const subjectsOf = SUBJECTS.filter((s) => CYCLE_MEMBERS[k].includes(s.id))
    const focus = k === 'port' || k === 'rlm' ? 'Provas FGV' : subjectsOf.every((s) => s.mode === 'questoes') ? 'Questões' : 'Teoria'
    return { key: k, label: CYCLE_LABEL[k], weight, rate: r, theory: theoryByKey(k), atStake: weight * (1 - (r ?? 0)), focus }
  }).sort((a, b) => b.atStake - a.atStake)
  const measured = points.filter((p) => p.rate !== null)
  const measuredWeight = measured.reduce((t, p) => t + p.weight, 0)
  const projection = measuredWeight ? measured.reduce((t, p) => t + p.weight * (p.rate ?? 0), 0) / measuredWeight : null
  const examTotal = CYCLE_KEYS.reduce((t, k) => t + WEIGHTS[k], 0)

  // ---- erros ----
  const pendingErros = bx.erros.filter((e) => !e.redone)
  const redoToday = pendingErros.filter((e) => e.redoOn <= today)
  const reasonCount = REASONS.map((r) => ({ reason: r, count: bx.erros.filter((e) => e.motivo === r).length })).sort((a, b) => b.count - a.count)
  const errSubject = new Map<string, number>()
  for (const e of bx.erros) if (e.subject) errSubject.set(e.subject, (errSubject.get(e.subject) ?? 0) + 1)
  const worstErrSubject = [...errSubject.entries()].sort((a, b) => b[1] - a[1])[0] ?? null

  // ---- redação ----
  const reds = [...bx.reds.entries()].sort((a, b) => a[0] - b[0])
  const redScores = reds.map(([, r]) => r.correct)
  const nextTema = TEMAS.find((t) => !bx.reds.has(t.n)) ?? null

  // ---- simulados ----
  const schedule = mockSchedule(cfg)
  const sims = [...bx.sims.entries()].sort((a, b) => a[0] - b[0])
  const nextMock = schedule.map((d, i) => ({ n: i + 1, date: d })).find((m) => !bx.sims.has(m.n)) ?? null

  // ---- calendário ----
  const weeks = planWeeks(cfg)
  const firstWeek = startOfWeek(cfg.start)
  const calendar = Array.from({ length: weeks + 2 }, (_, w) => {
    const start = addDays(firstWeek, 7 * w)
    const days = eachDay(start, addDays(start, 6)).map((d) => ({ day: d, seconds: secondsByDay.get(d) ?? 0, future: d > today, inPlan: d >= cfg.start && d <= targetDate(cfg) }))
    return { week: planWeek(cfg, addDays(start, 6)), start, days, seconds: days.reduce((t, d) => t + d.seconds, 0) }
  }).filter((w) => w.start <= targetDate(cfg))

  const last14 = eachDay(addDays(today, -13), today).map((d) => ({ day: d, seconds: secondsByDay.get(d) ?? 0 }))

  return {
    subjects,
    port: { questions: portQ, correct: portC, rate: portQ ? portC / portQ : null, provasDone: provasDone.length, provaAvg: provaRates.length ? provaRates.reduce((a, b) => a + b, 0) / provaRates.length : null, provaBest: provaRates.length ? Math.max(...provaRates) : null, provaMinutes: provaMinutes.length ? provaMinutes.reduce((a, b) => a + b, 0) / provaMinutes.length : null, nextProva },
    rlm: { questions: rlmQ, correct: rlmC, rate: rlmQ ? rlmC / rlmQ : null, provasDone: provasRlmDone.length, provaAvg: provaRlmRates.length ? provaRlmRates.reduce((a, b) => a + b, 0) / provaRlmRates.length : null, provaBest: provaRlmRates.length ? Math.max(...provaRlmRates) : null, provaMinutes: provaRlmMinutes.length ? provaRlmMinutes.reduce((a, b) => a + b, 0) / provaRlmMinutes.length : null, nextProva: nextProvaRlm },
    totals: { questions: totalQ, correct: totalC, rate: totalQ ? totalC / totalQ : null, matQ, portQ, rlmQ, theoryDone: subjects.reduce((t, s) => t + s.theoryDone, 0), theoryTotal: SUBJECTS.reduce((t, s) => t + s.pdfs.length, 0), groupsDone: subjects.reduce((t, s) => t + s.groupsDone, 0) },
    time: { weekSeconds, todaySeconds, totalSeconds, secondsByDay, weekStart, daysStudied, avgPerDay: daysStudied ? totalSeconds / daysStudied : 0 },
    streak,
    cycle: { blocks, total: cycleTotal, done: cycleDone, next: nextBlock, minutesByKey: cycleMinutes, todayByKey, since: new Date(since).toISOString(), rounds: rounds.completed },
    points,
    projection,
    measuredShare: measuredWeight / examTotal,
    erros: { total: bx.erros.length, pending: pendingErros.length, today: redoToday, redone: bx.erros.length - pendingErros.length, reasons: reasonCount, worstSubject: worstErrSubject },
    redacao: { done: reds.length, avg: redScores.length ? redScores.reduce((a, b) => a + b, 0) / redScores.length : null, last: reds.at(-1) ?? null, nextTema },
    sims: { done: sims.length, list: sims, schedule, next: nextMock, best: sims.length ? Math.max(...sims.map(([, r]) => r.correct / r.total)) : null, avg: sims.length ? sims.reduce((t, [, r]) => t + r.correct / r.total, 0) / sims.length : null },
    plan: { week: planWeek(cfg, today), weeks: planWeeks(cfg), daysLeft: Math.max(0, Math.round((Date.parse(targetDate(cfg)) - Date.parse(today)) / 86400000)), target: targetDate(cfg), totalDays: planDays.length, elapsed: planDays.filter((d) => d <= today).length },
    calendar,
    last14,
    weekStartMonday: startOfWeek(today),
  }
}

export function useStats(bx: Bx) {
  return useMemo(() => computeStats(bx), [bx])
}
export type Stats = ReturnType<typeof computeStats>

export function rateOf(r: { correct: number; total: number } | undefined) {
  return rate(r)
}
