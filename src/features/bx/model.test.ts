import { describe, expect, it } from 'vitest'
import {
  BX_VERSION,
  DEFAULT_CONFIG,
  DEFAULT_CYCLE,
  EXAM_QUESTIONS,
  PDFS,
  PROVAS,
  PROVAS_RLM,
  RED_PDFS,
  SUBJECT,
  SUBJECTS,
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
  qcProvaLink,
  qcTrackLink,
  readSettings,
  streaks,
} from './model'

describe('conteúdo do Edital BACEN 2026 (Perfil 3: Inteligência de Dados)', () => {
  it('tem 12 disciplinas teóricas (117 PDFs), 50 provas de PT, 50 provas de RLM, 8 aulas de Discursiva, ciclo de 26h em 19 blocos e 90 questões', () => {
    expect(SUBJECTS).toHaveLength(12)
    expect(PDFS).toHaveLength(117)
    expect(PROVAS).toHaveLength(50)
    expect(PROVAS_RLM).toHaveLength(50)
    expect(RED_PDFS).toHaveLength(8)
    expect(DEFAULT_CYCLE).toHaveLength(19)
    expect(DEFAULT_CYCLE.reduce((t, b) => t + b.minutes, 0)).toBe(26 * 60)
    expect(DEFAULT_CYCLE.filter((b) => b.subject === 'port').every((b) => b.minutes === 60)).toBe(true)
    expect(DEFAULT_CYCLE.filter((b) => b.subject === 'rlm').every((b) => b.minutes === 60)).toBe(true)
    expect(EXAM_QUESTIONS).toBe(90)
    expect(DEFAULT_CONFIG.examDate).toBe('2027-04-11')
    expect(DEFAULT_CONFIG.end).toBe('2027-04-11')
    // Garante que nenhuma disciplina de Bizu ou Passo Estratégico entrou no catálogo
    for (const s of SUBJECTS) {
      expect(s.name).not.toMatch(/Bizu|Passo Estrat[eé]gico/i)
      for (const p of s.pdfs) expect(p.title).not.toMatch(/Bizu|Passo Estrat[eé]gico/i)
    }
    // Todas as 50 provas de RLM têm faixa, quantidade e links oficiais
    for (const p of PROVAS_RLM) {
      expect(p.qtd).toBeGreaterThanOrEqual(4)
      expect(p.caderno).toMatch(/^https:\/\/conhecimento\.fgv\.br\//)
      expect(p.gabarito).toMatch(/^https:\/\/conhecimento\.fgv\.br\//)
    }
  })
})

describe('rodízio G1–G4', () => {
  const s = SUBJECT.get('dados')!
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

  it('cores e status do rodízio', () => {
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
  it('o tempo do cronômetro abate os blocos da matéria em ordem', () => {
    const blocks = allocateCycle(DEFAULT_CYCLE, [], { port: 60, dados: 95, estat: 10 })
    expect(blocks[0]).toMatchObject({ subject: 'port', studied: 60, done: true })
    expect(blocks[1]).toMatchObject({ subject: 'dados', studied: 90, done: true })
    expect(blocks[2]).toMatchObject({ subject: 'estat', studied: 10, left: 110, done: false })
    expect(blocks[3]).toMatchObject({ subject: 'rlm', studied: 0, done: false })
    expect(blocks[12]).toMatchObject({ subject: 'dados', studied: 5, left: 85 })
  })
  it('bloco marcado como feito conta inteiro e não consome o cronômetro', () => {
    const blocks = allocateCycle(DEFAULT_CYCLE, [0], { port: 30 })
    expect(blocks[0]).toMatchObject({ done: true, manual: true })
    expect(blocks[6]).toMatchObject({ subject: 'port', studied: 30, left: 30 })
  })
})

describe('calendário', () => {
  it('simulados no domingo até a data da prova (11/04/2027)', () => {
    const dates = mockSchedule({ start: '2026-12-26', end: '2027-04-11', examDate: '2027-04-11', mockCount: 8 })
    expect(dates).toHaveLength(8)
    expect(dates[0]).toBe('2027-01-10')
    expect(dates.at(-1)).toBe('2027-04-04')
  })
  it('semanas de segunda a domingo: 31/12–03/01 é aquecimento e o plano tem 14 semanas até a prova', () => {
    expect(planWeek({ start: '2026-12-31' }, '2027-01-03')).toBe(0)
    expect(planWeek({ start: '2026-12-31' }, '2027-01-04')).toBe(1)
    expect(planWeek({ start: '2026-12-31' }, '2027-01-10')).toBe(1)
    expect(planWeek({ start: '2026-12-31' }, '2027-01-11')).toBe(2)
    expect(planWeeks({ start: '2026-12-31', end: '2027-04-11' })).toBe(14)
  })
  it('o ciclo é contínuo: não volta ao bloco 1 na segunda e abre a próxima volta sozinho ao fechar os 19 blocos', () => {
    const h = 3600 * 1000
    const sat = Date.parse('2026-12-26T03:00:00Z')
    const half = DEFAULT_CYCLE.slice(0, 10).map((b, i) => ({ start: sat + i * h, end: sat + i * h + b.minutes * 60000, cycle: b.subject, seconds: b.minutes * 60 }))
    const base = { blocks: DEFAULT_CYCLE, origin: sat, since: sat, restarts: [] }
    expect(cycleRounds({ ...base, studies: half, now: sat + 7 * 24 * h })).toEqual({ start: sat, completed: 0 })
    const full = DEFAULT_CYCLE.map((b, i) => ({ start: sat + i * h, end: sat + i * h + b.minutes * 60000, cycle: b.subject, seconds: b.minutes * 60 }))
    const last = full[full.length - 1]
    expect(cycleRounds({ ...base, studies: full, now: sat + 30 * h })).toEqual({ start: last.end, completed: 1 })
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

describe('dados auxiliares e migração pós-edital', () => {
  it('páginas e vídeos nas observações da sessão', () => {
    const n = encodeSessionNotes(20, 1, 'Parei na página 27')
    expect(n).toBe('[p=20;v=1]\nParei na página 27')
    expect(decodeSessionNotes(n)).toEqual({ pages: 20, videos: 1, text: 'Parei na página 27' })
    expect(decodeSessionNotes('texto livre')).toEqual({ pages: 0, videos: 0, text: 'texto livre' })
    expect(encodeSessionNotes(null, null, '  ')).toBeNull()
  })
  it('gera links diretos para resolver provas e questões de RLM/Português no QConcursos', () => {
    expect(qcProvaLink('DATAPREV 2026 - Inteligência da Informação')).toBe(
      'https://www.qconcursos.com/questoes-de-concursos/provas?examining_board_ids%5B%5D=63&publication_year%5B%5D=2026&q=DATAPREV',
    )
    expect(qcProvaLink('SEFAZ-PR 2025 - Auditor Fiscal da Receita Estadual')).toBe(
      'https://www.qconcursos.com/questoes-de-concursos/provas?examining_board_ids%5B%5D=63&publication_year%5B%5D=2025&q=SEFAZ-PR',
    )
    expect(qcProvaLink('TCE-PE - Analista TI')).toBe(
      'https://www.qconcursos.com/questoes-de-concursos/provas?examining_board_ids%5B%5D=63&q=TCE-PE',
    )
    expect(qcTrackLink('rlm', 'MPRJ 2025 - Analista TI')).toContain('/disciplinas/matematica-raciocinio-logico/questoes?examining_board_ids%5B%5D=63')
    expect(qcTrackLink('rlm', 'MPRJ 2025 - Analista TI')).toContain('publication_year%5B%5D=2025')
    expect(qcTrackLink('port', 'TJ-RJ 2026 - Analista de Sistemas')).toContain('/disciplinas/letras-portugues/questoes?examining_board_ids%5B%5D=63')
  })
  it('configurações vazias usam os padrões do Pós-Edital Perfil 3', () => {
    const s = readSettings(undefined)
    expect(s.v).toBe(BX_VERSION)
    expect(s.config.weeklyHours).toBe(26)
    expect(s.config.examDate).toBe('2027-04-11')
    expect(s.config.goal).toBe(0.8)
    expect(s.cycle.blocks).toHaveLength(19)
  })
  it('migra configurações pré-edital (v1) preservando diário e atualizando ciclo e data da prova', () => {
    const legacy = {
      config: { start: '2026-12-26', end: '2027-03-28', examDate: null, weeklyHours: 26, essayGoal: 13, mockCount: 7 },
      cycle: { blocks: [{ subject: 'engsw', minutes: 60 }, { subject: 'infra', minutes: 120 }], since: '2026-12-26T00:00:00-03:00', rounds: 1, done: [0] },
      diary: { '2026-12-26': { studied: true, note: 'Dia 1' } },
    }
    const migrated = readSettings(legacy)
    expect(migrated.v).toBe(BX_VERSION)
    expect(migrated.config.examDate).toBe('2027-04-11')
    expect(migrated.config.end).toBe('2027-04-11')
    expect(migrated.cycle.blocks).toEqual(DEFAULT_CYCLE)
    expect(migrated.cycle.done).toEqual([])
    expect(migrated.diary['2026-12-26']).toEqual({ studied: true, note: 'Dia 1' })
  })
})
