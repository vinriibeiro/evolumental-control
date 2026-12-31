// Plano BACEN · Auditor — Perfil 3: Inteligência de Dados (FGV · Edital nº 01/2026).
// Este arquivo é só regra de negócio (funções puras, testadas em model.test.ts).
//
// Onde cada coisa fica no banco (sem tabelas novas):
//   matérias e PDFs ............ subjects / topics com trail_key 'bx.<matéria>' e 'bx.<matéria>.<nn>'
//   teoria do PDF concluída .... topics.status = 'completed' (completed_at = data)
//   grupos G1–G4, avulsas,
//   provas PT/RLM, simulados,
//   discursivas ................ question_records com source 'bx:g:…', 'bx:av', 'bx:prova:n', 'bx:rlm:n', 'bx:sim:n', 'bx:red:n'
//   caderno de erros ........... reviews (scheduled_for = refazer em; status done = refeita) com notes 'bx:erro|{…}'
//   tempo de estudo ............ study_sessions (o mesmo cronômetro do app)
//   ciclo, ajustes, vídeos,
//   diário ..................... profiles.settings.bx
import content from './content.json'
import { addDays, diffDays, weekday } from '@/lib/time'

/** Dias entre duas datas (b − a). */
export const daysBetween = diffDays

export type Mode = 'teoria' | 'questoes'
export interface Pdf {
  key: string
  n: number
  title: string
  kw: string | null
  subject: string
  index: number
}
export interface Subject {
  id: string
  name: string
  short: string
  cycle: string
  mode: Mode
  color: string
  yt: string
  pdfs: Pdf[]
}

export const SUBJECTS: Subject[] = content.subjects.map((s) => ({
  ...s,
  mode: s.mode as Mode,
  pdfs: s.pdfs.map((p, index) => ({ ...p, key: `${s.id}.${String(p.n).padStart(2, '0')}`, subject: s.id, index })),
}))
export const SUBJECT = new Map(SUBJECTS.map((s) => [s.id, s]))
export const PDFS = SUBJECTS.flatMap((s) => s.pdfs)
export const PDF = new Map(PDFS.map((p) => [p.key, p]))

/** Matérias que não têm PDFs no edital mas entram no cronômetro (Português e RLM por provas FGV + Discursiva). */
export const EXTRA = [
  { id: 'port', name: 'Português', short: 'Português', color: '#e8c26b' },
  { id: 'rlm', name: 'Raciocínio Lógico-Matemático', short: 'RLM', color: '#818cf8' },
  { id: 'red', name: 'Discursiva', short: 'Discursiva', color: '#c084fc' },
] as const
export const ALL_SUBJECTS: Array<{ id: string; name: string; short: string; color: string }> = [...SUBJECTS, ...EXTRA]
export const SUBJECT_INFO = new Map(ALL_SUBJECTS.map((s) => [s.id, s]))

/** "Blocos" do ciclo (12 disciplinas do Edital nº 01/2026): Legislação + Ética e Decisão + Setor Público dividem bloco; Discursiva fica fora do ciclo. */
export const CYCLE_KEYS = [
  'port',
  'rlm',
  'ingles',
  'legetica',
  'dados',
  'estat',
  'engdados',
  'ml',
  'prog',
  'bi',
  'govseg',
  'decset',
] as const
export type CycleKey = (typeof CYCLE_KEYS)[number]
export const CYCLE_LABEL: Record<CycleKey, string> = {
  port: 'Língua Portuguesa',
  rlm: 'Raciocínio Lógico-Matemático',
  ingles: 'Língua Inglesa',
  legetica: 'Legislação e Ética',
  dados: 'Fundamentos, Arquitetura, Modelagem e Bancos de Dados',
  estat: 'Probabilidade, Estatística, Econometria e Inferência',
  engdados: 'Engenharia, Integração e Processamento de Dados',
  ml: 'Aprendizado de Máquina, Ciência de Dados e IA',
  prog: 'Programação e Engenharia de Software Aplicada a Dados',
  bi: 'Análise, Inteligência de Negócios e Visualização de Dados',
  govseg: 'Qualidade, Governança, Privacidade, Segurança e IA Responsável',
  decset: 'Inteligência de Decisão, Setor Público e Contexto Institucional',
}
export const CYCLE_SHORT: Record<CycleKey, string> = {
  port: 'Português',
  rlm: 'RLM',
  ingles: 'Inglês',
  legetica: 'Legislação e Ética',
  dados: 'Bancos de Dados',
  estat: 'Estatística e Econometria',
  engdados: 'Engenharia de Dados',
  ml: 'ML, Ciência de Dados e IA',
  prog: 'Programação e Eng. SW',
  bi: 'Análise, BI e Visualização',
  govseg: 'Governança, Seg. e IA',
  decset: 'Decisão e Setor Público',
}
export const CYCLE_COLOR: Record<CycleKey, string> = {
  port: '#e8c26b',
  rlm: '#818cf8',
  ingles: SUBJECT.get('ingles')!.color,
  legetica: SUBJECT.get('legis')!.color,
  dados: SUBJECT.get('dados')!.color,
  estat: SUBJECT.get('estat')!.color,
  engdados: SUBJECT.get('engdados')!.color,
  ml: SUBJECT.get('ml')!.color,
  prog: SUBJECT.get('prog')!.color,
  bi: SUBJECT.get('bi')!.color,
  govseg: SUBJECT.get('govseg')!.color,
  decset: SUBJECT.get('decisao')!.color,
}
/** Matérias do cronômetro que abatem cada bloco do ciclo. */
export const CYCLE_MEMBERS: Record<CycleKey, string[]> = {
  port: ['port'],
  rlm: ['rlm'],
  ingles: ['ingles'],
  legetica: ['legis', 'etica'],
  dados: ['dados'],
  estat: ['estat'],
  engdados: ['engdados'],
  ml: ['ml'],
  prog: ['prog'],
  bi: ['bi'],
  govseg: ['govseg'],
  decset: ['decisao', 'setpub'],
}
export function cycleKeyOf(subjectId: string | null | undefined): CycleKey | null {
  if (!subjectId) return null
  return (CYCLE_KEYS.find((k) => CYCLE_MEMBERS[k].includes(subjectId)) ?? null) as CycleKey | null
}
/** Questões de cada bloco no Edital nº 01/2026 (Perfil 3 · FGV): 30 Gerais + 60 Específicas = 90 questões. */
export const WEIGHTS = content.weights as Record<CycleKey, number>
export const EXAM_QUESTIONS = CYCLE_KEYS.reduce((t, k) => t + WEIGHTS[k], 0)

export const PROVAS = content.provas
export const PROVAS_RLM = content.provasRlm
export const RED_PDFS = content.redacao.pdfs
export const TEMAS = content.redacao.temas
export const YOUTUBE = content.youtube
export const REASONS = content.reasons
export const DEFAULT_CYCLE = content.cycle as Array<{ subject: CycleKey; minutes: number }>
export const BX_VERSION = 3

// ---------- configurações (profiles.settings.bx) ----------

export interface BxConfig {
  start: string
  end: string
  examDate: string | null
  goal: number
  alert: number
  weeklyHours: number
  portPerDay: number
  dayMinutes: number
  streakGoal: number
  essayGoal: number
  perGroup: number
  qcFromYear: number
  redoDays: number
  mockCount: number
  cutoff: number | null
}
export interface BxSettings {
  v?: number
  config: BxConfig
  cycle: {
    blocks: Array<{ subject: CycleKey; minutes: number }>
    /** Último reinício manual (ou o início do plano). */
    since: string
    rounds: number
    /** Blocos marcados como "Feito" na volta que começou em `doneSince`. */
    done: number[]
    doneSince?: string
    /** Reinícios manuais ("Reiniciar ciclo"). */
    restarts?: string[]
  }
  /** Vídeos marcados como assistidos (ids do conteúdo e 'pdf:<chave>'). */
  watched: string[]
  /** PDFs de teoria da discursiva já lidos: número → data. */
  redPdfs: Record<string, string>
  /** Diário: dia → estudei sem cronômetro / observação. */
  diary: Record<string, { studied?: boolean; note?: string }>
  /** Quando os dados da planilha foram importados. */
  imported?: string
}

export const DEFAULT_CONFIG: BxConfig = { ...(content.defaults as BxConfig) }

const VALID_CYCLE_KEYS = new Set<string>(CYCLE_KEYS)

export function readSettings(raw: unknown): BxSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<BxSettings>
  const cycle = (r.cycle ?? {}) as Partial<BxSettings['cycle']>
  const upgrading = r.v !== BX_VERSION
  const rawCfg = (r.config ?? {}) as Partial<BxConfig>
  const config: BxConfig = {
    ...DEFAULT_CONFIG,
    ...rawCfg,
    ...(upgrading
      ? {
          examDate: rawCfg.examDate ?? DEFAULT_CONFIG.examDate,
          end: !rawCfg.end || rawCfg.end === '2027-03-28' ? DEFAULT_CONFIG.end : rawCfg.end,
          essayGoal: !rawCfg.essayGoal || rawCfg.essayGoal === 13 ? DEFAULT_CONFIG.essayGoal : rawCfg.essayGoal,
          mockCount: !rawCfg.mockCount || rawCfg.mockCount === 7 ? DEFAULT_CONFIG.mockCount : rawCfg.mockCount,
        }
      : {}),
  }
  const hasValidBlocks =
    Array.isArray(cycle.blocks) && cycle.blocks.length > 0 && cycle.blocks.every((b) => VALID_CYCLE_KEYS.has(b.subject))
  return {
    v: BX_VERSION,
    config,
    cycle: {
      blocks: hasValidBlocks ? cycle.blocks! : DEFAULT_CYCLE,
      since: cycle.since ?? `${DEFAULT_CONFIG.start}T00:00:00-03:00`,
      rounds: cycle.rounds ?? 0,
      done: hasValidBlocks && Array.isArray(cycle.done) ? cycle.done : [],
      doneSince: cycle.doneSince,
      restarts: Array.isArray(cycle.restarts) ? cycle.restarts : [],
    },
    watched: Array.isArray(r.watched) ? r.watched : [],
    redPdfs: r.redPdfs ?? {},
    diary: r.diary ?? {},
    imported: r.imported,
  }
}

// ---------- chaves estáveis ----------

export const subjectTrail = (id: string) => `bx.${id}`
export const pdfTrail = (key: string) => `bx.${key}`
export const redPdfTrail = (n: number) => `bx.red.${String(n).padStart(2, '0')}`
export const groupSource = (pdf: string, g: number) => `bx:g:${pdf}:${g}`
export const SRC = { avulsa: 'bx:av', prova: 'bx:prova:', provaRlm: 'bx:rlm:', sim: 'bx:sim:', red: 'bx:red:', group: 'bx:g:' } as const
export const ERRO_PREFIX = 'bx:erro|'

/** Metadados pequenos guardados em `notes` (JSON) dos registros do plano. */
export function packMeta(meta: Record<string, unknown>): string | null {
  const clean = Object.fromEntries(Object.entries(meta).filter(([, v]) => v !== undefined && v !== null && v !== ''))
  return Object.keys(clean).length ? JSON.stringify(clean) : null
}
export function unpackMeta<T extends Record<string, unknown>>(notes: string | null | undefined): Partial<T> {
  if (!notes) return {}
  try {
    const v = JSON.parse(notes.startsWith(ERRO_PREFIX) ? notes.slice(ERRO_PREFIX.length) : notes)
    return v && typeof v === 'object' ? (v as Partial<T>) : {}
  } catch {
    return { obs: notes } as unknown as Partial<T>
  }
}

/** Páginas e vídeos da sessão ficam na primeira linha das observações: "[p=20;v=1]". */
export function encodeSessionNotes(pages: number | null, videos: number | null, text: string): string | null {
  const tag = [pages ? `p=${pages}` : '', videos ? `v=${videos}` : ''].filter(Boolean).join(';')
  const body = text.trim()
  if (!tag && !body) return null
  return tag ? `[${tag}]${body ? '\n' + body : ''}` : body
}
export function decodeSessionNotes(notes: string | null | undefined): { pages: number; videos: number; text: string } {
  const m = notes?.match(/^\[((?:[pv]=\d+;?)+)\]\n?/)
  if (!m) return { pages: 0, videos: 0, text: notes ?? '' }
  const get = (k: string) => Number(m[1].match(new RegExp(`${k}=(\\d+)`))?.[1] ?? 0)
  return { pages: get('p'), videos: get('v'), text: (notes ?? '').slice(m[0].length) }
}

// ---------- Edital: rodízio de grupos G1–G4 ----------

export type GroupResult = { correct: number; total: number }
export type GroupState = 'locked' | 'open' | 'good' | 'mid' | 'bad'

/**
 * Regra da planilha: marcar a teoria do PDF i libera o G1 dele e o grupo seguinte dos três PDFs anteriores
 * (o grupo g do PDF i abre quando o PDF i+g−1 tem a teoria feita). Novidade: quando todos os PDFs da matéria
 * têm a teoria feita, os grupos que sobraram no fim também abrem (na planilha eles nunca abriam).
 */
export function isReleased(subject: Subject, pdfIndex: number, g: number, theory: (key: string) => boolean): boolean {
  const trigger = subject.pdfs[pdfIndex + g - 1]
  if (trigger) return theory(trigger.key)
  return subject.pdfs.every((p) => theory(p.key))
}

export function rate(r: GroupResult | undefined) {
  return r && r.total > 0 ? r.correct / r.total : null
}

export function groupState(released: boolean, result: GroupResult | undefined, cfg: Pick<BxConfig, 'goal' | 'alert'>): GroupState {
  const pct = rate(result)
  if (pct !== null) return pct >= cfg.goal ? 'good' : pct >= cfg.alert ? 'mid' : 'bad'
  return released ? 'open' : 'locked'
}

export type PdfStatus = 'A fazer' | 'Teoria feita' | 'Em questões' | 'Concluído'
export function pdfStatus(theory: boolean, results: Array<GroupResult | undefined>): PdfStatus {
  const filled = results.filter(Boolean).length
  if (filled === 4) return 'Concluído'
  if (filled > 0) return 'Em questões'
  return theory ? 'Teoria feita' : 'A fazer'
}

/** Próximo passo da matéria: o grupo liberado mais antigo (menor rodada) ou a próxima teoria. */
export function nextStep(
  subject: Subject,
  theory: (key: string) => boolean,
  result: (key: string, g: number) => GroupResult | undefined,
): { kind: 'group'; pdf: Pdf; g: number } | { kind: 'theory'; pdf: Pdf } | { kind: 'done' } {
  let best: { pdf: Pdf; g: number; order: number } | null = null
  subject.pdfs.forEach((pdf, i) => {
    for (let g = 1; g <= 4; g++) {
      if (result(pdf.key, g) || !isReleased(subject, i, g, theory)) continue
      const order = (i + g - 1) * 1000 + i // mesma ordem da planilha: rodada, depois o PDF mais antigo
      if (!best || order < best.order) best = { pdf, g, order }
    }
  })
  if (best) return { kind: 'group', pdf: (best as { pdf: Pdf }).pdf, g: (best as { g: number }).g }
  const pending = subject.pdfs.find((p) => !theory(p.key))
  return pending ? { kind: 'theory', pdf: pending } : { kind: 'done' }
}

/** Aceita "12/15", "12 / 15" ou "12 de 15". */
export function parseScore(text: string): GroupResult | null {
  const m = text.trim().match(/^(\d{1,4})\s*(?:\/|de)\s*(\d{1,4})$/i)
  if (!m) return null
  const correct = Number(m[1])
  const total = Number(m[2])
  if (total < 1 || correct > total) return null
  return { correct, total }
}

// ---------- Ciclo ----------

export interface CycleBlock {
  index: number
  subject: CycleKey
  minutes: number
  studied: number
  left: number
  done: boolean
  manual: boolean
}

/**
 * Mesma conta da planilha: o tempo do cronômetro de cada matéria desde o início do ciclo abate os blocos dela
 * em ordem; um bloco marcado como Feito conta inteiro e não consome o tempo do cronômetro.
 */
export function allocateCycle(blocks: BxSettings['cycle']['blocks'], done: number[], studiedByKey: Partial<Record<CycleKey, number>>): CycleBlock[] {
  const left: Partial<Record<CycleKey, number>> = { ...studiedByKey }
  return blocks.map((b, index) => {
    const manual = done.includes(index)
    if (manual) return { index, subject: b.subject, minutes: b.minutes, studied: b.minutes, left: 0, done: true, manual }
    const avail = Math.max(0, left[b.subject] ?? 0)
    const studied = Math.min(b.minutes, avail)
    left[b.subject] = avail - studied
    const rest = Math.round(b.minutes - studied)
    return { index, subject: b.subject, minutes: b.minutes, studied, left: Math.max(0, rest), done: rest <= 0, manual }
  })
}

// ---------- Calendário do plano ----------

/** Primeira segunda-feira do plano (o próprio início, se cair numa segunda). As semanas vão de segunda a domingo. */
export function planAnchor(cfg: Pick<BxConfig, 'start'>) {
  return addDays(cfg.start, (8 - weekday(cfg.start)) % 7)
}
/** Semana do plano (1, 2, …); 0 = dias de aquecimento antes da primeira segunda. */
export function planWeek(cfg: Pick<BxConfig, 'start'>, today: string) {
  const anchor = planAnchor(cfg)
  return today < anchor ? 0 : Math.floor(diffDays(anchor, today) / 7) + 1
}
export function planWeeks(cfg: Pick<BxConfig, 'start' | 'end'>) {
  return Math.max(1, Math.floor((diffDays(planAnchor(cfg), cfg.end) + 1) / 7))
}

/**
 * Voltas do ciclo. O ciclo é contínuo: não depende da semana. Quando os 19 blocos fecham, a próxima volta
 * começa sozinha no fim da sessão que completou o ciclo. "Reiniciar ciclo" também abre uma volta nova
 * (e conta como concluída, como na planilha, se a volta tinha algum progresso).
 */
export function cycleRounds(opts: {
  blocks: BxSettings['cycle']['blocks']
  origin: number
  since: number
  restarts: number[]
  now: number
  done?: number[]
  doneSince?: number
  studies: Array<{ start: number; end: number; cycle: CycleKey | null; seconds: number }>
}) {
  const manual = [...new Set([opts.since, ...opts.restarts])].filter((b) => b > opts.origin && b <= opts.now).sort((a, b) => a - b)
  const sessions = opts.studies.filter((s) => s.cycle && s.start >= opts.origin && s.start <= opts.now).sort((a, b) => a.start - b.start)
  let start = opts.origin
  let completed = 0
  let minutes: Partial<Record<CycleKey, number>> = {}
  let mi = 0
  const flags = () => (opts.doneSince === start ? (opts.done ?? []) : [])
  const manualUntil = (t: number) => {
    while (mi < manual.length && manual[mi] <= t) {
      if (manual[mi] > start) {
        if (Object.keys(minutes).length || flags().length) completed++
        start = manual[mi]
        minutes = {}
      }
      mi++
    }
  }
  for (const s of sessions) {
    manualUntil(s.start)
    if (s.start < start) continue
    minutes[s.cycle!] = (minutes[s.cycle!] ?? 0) + s.seconds / 60
    if (allocateCycle(opts.blocks, flags(), minutes).every((b) => b.done)) {
      completed++
      start = Math.max(s.end, s.start)
      minutes = {}
    }
  }
  manualUntil(opts.now)
  return { start, completed }
}
export function targetDate(cfg: Pick<BxConfig, 'end' | 'examDate'>) {
  return cfg.examDate || cfg.end
}

/** Simulados a cada 2 semanas e semanais na reta final, sempre no domingo (fórmula da planilha). */
export function mockSchedule(cfg: Pick<BxConfig, 'start' | 'end' | 'examDate' | 'mockCount'>): string[] {
  const first = (() => {
    const d = addDays(cfg.start, 14)
    return addDays(d, (7 - weekday(d)) % 7)
  })()
  const fimx = addDays(targetDate(cfg), -7)
  const last = addDays(fimx, -weekday(fimx))
  const weeks = Math.max(0, Math.round(diffDays(first, last) / 7))
  const gaps = Math.max(0, cfg.mockCount - 1)
  const doubles = Math.min(gaps, Math.max(0, weeks - gaps))
  return Array.from({ length: cfg.mockCount }, (_, idx) => addDays(first, 7 * Math.min(weeks, 2 * Math.min(idx, doubles) + Math.max(0, idx - doubles))))
}

/** Sequência atual e recorde: um dia conta se o cronômetro somou o mínimo ou se foi marcado "Estudei". */
export function streaks(days: string[], counted: (day: string) => boolean, today: string) {
  let best = 0
  let run = 0
  for (const d of days) {
    if (d > today) break
    run = counted(d) ? run + 1 : 0
    best = Math.max(best, run)
  }
  // a sequência atual não quebra por causa de hoje ainda não estudado
  let current = 0
  let d = counted(today) ? today : addDays(today, -1)
  while (days.length && d >= days[0] && counted(d)) {
    current++
    d = addDays(d, -1)
  }
  return { current, best: Math.max(best, current) }
}

// ---------- formatação ----------

export function hm(minutes: number) {
  const m = Math.max(0, Math.round(minutes))
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`
}
export function pct(v: number | null | undefined, digits = 0) {
  return v === null || v === undefined || !Number.isFinite(v) ? '—' : `${(v * 100).toFixed(digits)}%`
}
export function tone(v: number | null | undefined, cfg: Pick<BxConfig, 'goal' | 'alert'>): 'good' | 'mid' | 'bad' | 'none' {
  if (v === null || v === undefined) return 'none'
  return v >= cfg.goal ? 'good' : v >= cfg.alert ? 'mid' : 'bad'
}
export const TONE_COLOR = { good: 'var(--accent)', mid: 'var(--warning)', bad: 'var(--danger)', none: 'var(--faint)' } as const

// ---------- links externos ----------

export function qcLink(kw: string, cfg: Pick<BxConfig, 'qcFromYear'>, now = new Date()) {
  const years = []
  for (let y = now.getFullYear(); y >= cfg.qcFromYear; y--) years.push(`&publication_year%5B%5D=${y}`)
  return `https://www.qconcursos.com/questoes-de-concursos/questoes?examining_board_ids%5B%5D=63&exclude_outdated=true&exclude_nullified=true&sort=newest${years.join('')}&q=${encodeURIComponent(kw)}`
}
/** Link para localizar e resolver uma prova específica da FGV direto no QConcursos (sem imprimir). */
export function qcProvaLink(name: string) {
  const head = name.split(' - ')[0].trim()
  const year = head.match(/\b(20\d{2})\b/)?.[1] ?? name.match(/\b(20\d{2})\b/)?.[1] ?? null
  const org = head.replace(/\b20\d{2}\b/, '').replace(/\s+/g, ' ').trim()
  const yearParam = year ? `&publication_year%5B%5D=${year}` : ''
  return `https://www.qconcursos.com/questoes-de-concursos/provas?examining_board_ids%5B%5D=63${yearParam}&q=${encodeURIComponent(org)}`
}
/** Link direto para questões FGV da disciplina (Português ou RLM) no ano da prova no QConcursos. */
export function qcTrackLink(track: 'port' | 'rlm', name?: string) {
  const slug = track === 'rlm' ? 'matematica-raciocinio-logico' : 'letras-portugues'
  const year = name?.match(/\b(20\d{2})\b/)?.[1] ?? null
  const yearParam = year ? `&publication_year%5B%5D=${year}` : ''
  return `https://www.qconcursos.com/questoes-de-concursos/disciplinas/${slug}/questoes?examining_board_ids%5B%5D=63&exclude_outdated=true&exclude_nullified=true&sort=newest${yearParam}`
}
export function ytSearch(query: string) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query).replace(/%20/g, '+')}`
}
export function pdfVideos(pdf: Pdf) {
  const s = SUBJECT.get(pdf.subject)!
  return pdf.kw ? ytSearch(`${pdf.kw} ${s.yt}`) : null
}

// ---------- datas ----------

const utcNoon = (d: string) => new Date(`${d}T12:00:00Z`)
/** "domingo, 27 de dezembro" */
export function longDay(d: string) {
  return new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(utcNoon(d))
}
/** "dom" */
export function dow(d: string) {
  return new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' }).format(utcNoon(d)).replace('.', '')
}
/** "27/12" */
export function dm(d: string | null | undefined) {
  return d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '—'
}
