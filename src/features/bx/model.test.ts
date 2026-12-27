import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CYCLE,
  EXAM_QUESTIONS,
  PDFS,
  SUBJECT,
  allocateCycle,
  decodeSessionNotes,
  encodeSessionNotes,
  groupState,
  isReleased,
  mockSchedule,
  nextStep,
  parseScore,
  pdfStatus,
  planWeek,
  planWeeks,
  cycleRounds,
  readSettings,
  streaks,
} from './model'

describe('conteúdo vindo da planilha', () => {
  it('tem os 95 PDFs, o ciclo de 26h em 19 blocos e as 120 questões da prova', () => {
    expect(PDFS).toHaveLength(95)
    expect(DEFAULT_CYCLE).toHaveLength(19)
    expect(DEFAULT_CYCLE.reduce((t, b) => t + b.minutes, 0)).toBe(26 * 60)
    expect(DEFAULT_CYCLE.filter((b) => b.subject === 'port').every((b) => b.minutes === 60)).toBe(true)
    expect(EXAM_QUESTIONS).toBe(120)
  })
})

describe('rodízio G1–G4', () => {
  const s = SUBJECT.get('engsw')!
  const keys = s.pdfs.map((p) => p.key)
  const theoryOf = (n: number) => (key: string) => keys.indexOf(key) < n

  it('teoria do PDF i libera o G1 dele e o grupo seguinte dos três anteriores', () => {
    const t = theoryOf(4) // PDFs 1 a 4 com teoria
    expect(isReleased(s, 3, 1, t)).toBe(true) // G1 do PDF 4
    expect(isReleased(s, 2, 2, t)).toBe(true) // G2 do PDF 3
    expect(isReleased(s, 1, 3, t)).toBe(true)
    expect(isReleased(s, 0, 4, t)).toBe(true)
    expect(isReleased(s, 1, 4, t)).toBe(false) // depende do PDF 5
    expect(isReleased(s, 4, 1, t)).toBe(false)
  })

  it('ao terminar a teoria da matéria, os grupos do fim também abrem', () => {
    const all = () => true
    expect(isReleased(s, s.pdfs.length - 1, 4, all)).toBe(true)
    expect(isReleased(s, s.pdfs.length - 1, 4, theoryOf(s.pdfs.length - 1))).toBe(false)
  })

  it('o próximo passo é o grupo liberado mais antigo, senão a próxima teoria', () => {
    const results = new Map<string, { correct: number; total: number }>([[`${keys[0]}:1`, { correct: 12, total: 15 }]])
    const r = (k: string, g: number) => results.get(`${k}:${g}`)
    expect(nextStep(s, theoryOf(1), r)).toMatchObject({ kind: 'theory', pdf: { key: keys[1] } })
    const step = nextStep(s, theoryOf(2), r)
    expect(step.kind).toBe('group')
    if (step.kind === 'group') {
      expect(step.g).toBe(2)
      expect(step.pdf.key).toBe(keys[0]) // rodada 2: o PDF mais antigo antes do G1 do PDF 2
    }
  })

  it('cores e status como na planilha', () => {
    const cfg = { goal: 0.8, alert: 0.6 }
    expect(groupState(false, undefined, cfg)).toBe('locked')
    expect(groupState(true, undefined, cfg)).toBe('open')
    expect(groupState(true, { correct: 12, total: 15 }, cfg)).toBe('good')
    expect(groupState(true, { correct: 10, total: 15 }, cfg)).toBe('mid')
    expect(groupState(true, { correct: 5, total: 15 }, cfg)).toBe('bad')
    expect(pdfStatus(true, [{ correct: 1, total: 2 }, undefined, undefined, undefined])).toBe('Em questões')
    expect(pdfStatus(true, [])).toBe('Teoria feita')
  })

  it('lê acertos/total', () => {
    expect(parseScore('12/15')).toEqual({ correct: 12, total: 15 })
    expect(parseScore(' 8 de 10 ')).toEqual({ correct: 8, total: 10 })
    expect(parseScore('16/15')).toBeNull()
    expect(parseScore('abc')).toBeNull()
  })
})

describe('ciclo', () => {
  it('o tempo do cronômetro abate os blocos da matéria em ordem (estado de 27/12 na planilha)', () => {
    const blocks = allocateCycle(DEFAULT_CYCLE, [], { port: 60, engsw: 61, infra: 6 })
    expect(blocks[0]).toMatchObject({ studied: 60, done: true })
    expect(blocks[1]).toMatchObject({ studied: 60, done: true })
    expect(blocks[2]).toMatchObject({ studied: 6, left: 114, done: false })
    expect(blocks[3]).toMatchObject({ studied: 0, done: false })
    expect(blocks[13]).toMatchObject({ subject: 'engsw', studied: 1, left: 59 })
  })
  it('bloco marcado como feito conta inteiro e não consome o cronômetro', () => {
    const blocks = allocateCycle(DEFAULT_CYCLE, [0], { port: 30 })
    expect(blocks[0]).toMatchObject({ done: true, manual: true })
    expect(blocks[3]).toMatchObject({ studied: 30, left: 30 })
  })
})

describe('calendário', () => {
  it('simulados no domingo, a cada 2 semanas e semanais na reta final (datas da planilha)', () => {
    expect(mockSchedule({ start: '2026-12-26', end: '2027-03-28', examDate: null, mockCount: 7 })).toEqual([
      '2027-01-10',
      '2027-01-24',
      '2027-02-07',
      '2027-02-21',
      '2027-03-07',
      '2027-03-14',
      '2027-03-21',
    ])
  })
  it('semanas de segunda a domingo: 26–27/12 é aquecimento e o plano tem 13 semanas', () => {
    expect(planWeek({ start: '2026-12-26' }, '2026-12-27')).toBe(0)
    expect(planWeek({ start: '2026-12-26' }, '2026-12-28')).toBe(1)
    expect(planWeek({ start: '2026-12-26' }, '2027-01-03')).toBe(1)
    expect(planWeek({ start: '2026-12-26' }, '2027-01-04')).toBe(2)
    expect(planWeeks({ start: '2026-12-26', end: '2027-03-28' })).toBe(13)
  })
  it('o ciclo é contínuo: não volta ao bloco 1 na segunda e abre a próxima volta sozinho ao fechar os 19 blocos', () => {
    const h = 3600 * 1000
    const sat = Date.parse('2026-12-26T03:00:00Z')
    const half = DEFAULT_CYCLE.slice(0, 10).map((b, i) => ({ start: sat + i * h, end: sat + i * h + b.minutes * 60000, cycle: b.subject, seconds: b.minutes * 60 }))
    const base = { blocks: DEFAULT_CYCLE, origin: sat, since: sat, restarts: [] }
    // metade do ciclo no fim de semana: segue na mesma volta depois da segunda-feira
    expect(cycleRounds({ ...base, studies: half, now: sat + 7 * 24 * h })).toEqual({ start: sat, completed: 0 })
    // o ciclo inteiro fecha: a volta seguinte começa no fim da última sessão
    const full = DEFAULT_CYCLE.map((b, i) => ({ start: sat + i * h, end: sat + i * h + b.minutes * 60000, cycle: b.subject, seconds: b.minutes * 60 }))
    const last = full[full.length - 1]
    expect(cycleRounds({ ...base, studies: full, now: sat + 30 * h })).toEqual({ start: last.end, completed: 1 })
    // "Reiniciar ciclo" com progresso conta como volta concluída
    expect(cycleRounds({ ...base, studies: half, restarts: [sat + 20 * h], now: sat + 21 * h })).toEqual({ start: sat + 20 * h, completed: 1 })
  })
  it('sequência não quebra porque hoje ainda não foi estudado', () => {
    const days = ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']
    const studied = new Set(['2026-12-25', '2026-12-26'])
    expect(streaks(days, (d) => studied.has(d), '2026-12-27')).toEqual({ current: 2, best: 2 })
    studied.add('2026-12-27')
    expect(streaks(days, (d) => studied.has(d), '2026-12-27')).toEqual({ current: 3, best: 3 })
  })
})

describe('dados auxiliares', () => {
  it('páginas e vídeos nas observações da sessão', () => {
    const n = encodeSessionNotes(20, 1, 'Parei na página 27')
    expect(n).toBe('[p=20;v=1]\nParei na página 27')
    expect(decodeSessionNotes(n)).toEqual({ pages: 20, videos: 1, text: 'Parei na página 27' })
    expect(decodeSessionNotes('texto livre')).toEqual({ pages: 0, videos: 0, text: 'texto livre' })
    expect(encodeSessionNotes(null, null, '  ')).toBeNull()
  })
  it('configurações vazias usam os padrões da planilha', () => {
    const s = readSettings(undefined)
    expect(s.config.weeklyHours).toBe(26)
    expect(s.config.goal).toBe(0.8)
    expect(s.cycle.blocks).toHaveLength(19)
  })
})
