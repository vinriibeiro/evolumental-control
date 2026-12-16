import { exerciseSet, groupOf, letters, lessonsOf, sequence } from './groups'
import { RoundPreview } from './RoundPreview'
import { qcUrl, qcFilters } from './qconcursos'
import { useState } from 'react'
import { Navigate, Link, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Circle,
  ExternalLink,
  ListChecks,
  RotateCw,
  Target,
} from 'lucide-react'
import { useAll } from '@/hooks/data'
import { useLookups } from '@/hooks/domain'
import { useSettings } from '@/hooks/useSettings'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Field'
import { Spinner } from '@/components/ui/feedback'
import { formatDayKey, todayKey } from '@/lib/time'
import { eq } from '@/lib/data/types'
import { sortItems, summarize } from '@/lib/cycle'
import { accuracy, books, byKey, colors, cycleName, isRead, pageLabel, rotation, subjects, units, type Unit } from './plan'
import { Setup } from './Setup'
import { Errors } from './Errors'
import { Progress } from '@/components/ui/layout'
import { Study } from './Study'

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
const panel = 'rounded-2xl border border-line bg-surface'
const meta = 'text-[11px] font-semibold uppercase tracking-[.14em] text-muted'
const link = 'inline-flex items-center gap-1 text-sm font-medium text-accent-strong hover:underline'

export default function BacenPage() {
  const { section } = useParams()
  const [params, setParams] = useSearchParams()
  const [setup, setSetup] = useState(false)
  const [search, filter] = useState('')
  const [only, setOnly] = useState(false)
  const today = todayKey(useSettings().timezone)
  const lookup = useLookups()
  const cycles = useAll('study_cycles', { filters: [eq('status', 'active')] })
  const active = cycles.data?.[0]
  const items = useAll('study_cycle_items', { filters: [eq('cycle_id', active?.id ?? '')] }, { enabled: !!active })
  const reviews = useAll('reviews', { order: [{ column: 'scheduled_for' }, { column: 'id' }] })
  const attempts = useAll('question_records', {
    filters: [eq('exam', cycleName)],
    order: [
      { column: 'date', ascending: false },
      { column: 'created_at', ascending: false },
    ],
  })
  const tasks = useAll('calendar_tasks', { filters: [eq('done', false)] })
  const byTrail = new Map(lookup.topics.map((t) => [t.trail_key, t]))
  const topic = (u: Unit) => byTrail.get(u.key)
  const isDone = (u: Unit) => isRead(topic(u))
  const installed = units.every((u) => topic(u))
  const records = attempts.data ?? []
  const stats = accuracy(records.filter((r) => r.board?.trim().toUpperCase() === 'FGV'))
  const score = (u: Unit) => accuracy(records.filter((r) => r.topic_id === topic(u)?.id))
  const fromTopic = (id: string | null) => byKey.get(lookup.topicById.get(id ?? '')?.trail_key ?? '')
  const pending = (reviews.data ?? []).filter((r) => fromTopic(r.topic_id) && ['planned', 'postponed'].includes(r.status))
  const due = pending
    .filter((r) => r.scheduled_for <= today)
    .sort((a, b) => a.scheduled_for.localeCompare(b.scheduled_for) || a.title.localeCompare(b.title))
  const sorted = sortItems(items.data ?? [])
  const cycle = active ? summarize(active, sorted) : null
  const code = (id?: string) => lookup.subjectById.get(id ?? '')?.trail_key?.match(/^bacen\.(\d{2})$/)?.[1]
  const activeKey = code(cycle?.current?.subject_id)
  const current = activeKey && subjects[activeKey] ? activeKey : undefined
  const discipline = current ?? rotation[0]
  const currentUnits = units.filter((u) => u.book.subject === discipline)
  const unread = currentUnits.find((u) => !isDone(u))
  const groupFor = (id?: string) => pending.find((r) => groupOf(r) && fromTopic(r.topic_id)?.book.subject === id)
  const activeGroup = groupFor(current)
  const next =
    fromTopic(activeGroup?.topic_id ?? null) ??
    fromTopic(cycle?.current?.topic_id ?? null) ??
    unread ??
    currentUnits.find((u) => !score(u).total) ??
    [...currentUnits].sort((a, b) => (score(a).percent ?? 0) - (score(b).percent ?? 0))[0]
  const windows = (tasks.data ?? []).filter((t) => t.origin_key?.startsWith('bacen:'))
  const requestedWindow = windows.find((t) => t.id === params.get('janela'))
  const reviewSlot = windows.find((t) => t.date === today && t.origin_key?.endsWith(':0'))
  const hasGroups = due.some((r) => groupOf(r))
  const slot = windows.find((t) => t.date === today && !t.origin_key?.endsWith(':0')) ?? (hasGroups ? undefined : reviewSlot)
  const studySlot = requestedWindow ?? (params.get('revisao') ? reviewSlot : undefined)
  const selected = byKey.get(params.get('ler') ?? '')
  const selectedTopic = selected && topic(selected)
  const selectedGroup = groupFor(selected?.book.subject)
  const lessonReviews = (reviews.data ?? []).filter((r) => selected && fromTopic(r.topic_id)?.book === selected.book)
  const requested = params.get('materia') ?? ''
  const subject = code(requested) ?? (subjects[requested] ? requested : '')
  const done = units.filter(isDone).length
  const open = (unit: Unit, review?: string, task?: string) => {
    if (!topic(unit)) return setSetup(true)
    const p = new URLSearchParams(params)
    p.set('ler', unit.key)
    if (review) p.set('revisao', review)
    else p.delete('revisao')
    if (task) p.set('janela', task)
    else p.delete('janela')
    setParams(p, { replace: true, preventScrollReset: true })
  }
  const close = () => {
    const p = new URLSearchParams(params)
    for (const k of ['ler', 'revisao', 'janela']) p.delete(k)
    setParams(p, { replace: true, preventScrollReset: true })
  }
  const after =
    selected && units.slice(units.indexOf(selected) + 1).find((u) => u.book.subject === selected.book.subject && !isDone(u))
  const matched = units.filter(
    (u) =>
      (!subject || subject === u.book.subject) &&
      (!only || !isDone(u)) &&
      norm([subjects[u.book.subject], u.book.title, u.book.key, ...u.headings].join(' ')).includes(norm(search.trim())),
  )
  const agenda = () => setSetup(true)
  const status = installed
    ? current
      ? 'Volta ' + (active!.completed_rounds + 1) + ' · Bloco ' + cycle!.position + ' de ' + cycle!.length
      : 'Ciclo inativo'
    : 'Pré-edital · FGV'
  if (lookup.loading || cycles.isPending || items.isLoading || reviews.isPending || attempts.isPending) return <Spinner />
  if (cycles.isError || items.isError || reviews.isError || attempts.isError)
    return <p role="alert">Não foi possível carregar seu plano. Atualize a página para tentar novamente.</p>
  if (params.has('janela') && !params.has('ler')) {
    if (tasks.isPending) return <Spinner />
    if (requestedWindow?.origin_key?.endsWith(':0') && hasGroups) return <Navigate replace to="/revisoes" />
    if (current && requestedWindow)
      return (
        <Navigate
          replace
          to={'/?janela=' + requestedWindow.id + '&ler=' + next.key + (activeGroup ? '&revisao=' + activeGroup.id : '')}
        />
      )
  }
  if (selected && selectedGroup && !params.has('revisao') && !isDone(selected)) {
    return <Navigate replace to={'/bacen/acervo?ler=' + fromTopic(selectedGroup.topic_id)!.key + '&revisao=' + selectedGroup.id} />
  }
  return (
    <div className="space-y-5 text-ink">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className={meta}>{section ? 'BACEN · Auditor TI' : formatDayKey(today, 'long')}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            {section === 'acervo' ? 'Tópicos de estudo' : section === 'erros' ? 'Caderno de erros' : 'BACEN · Auditor TI'}
          </h1>
        </div>
        {section !== 'erros' && (
          <Button icon={<CalendarDays size={17} />} onClick={agenda}>
            {installed ? 'Planejar semanas' : 'Configurar ciclo'}
          </Button>
        )}
      </div>

      {section === 'acervo' ? (
        <>
          <p className="text-sm text-muted">
            Leia por fora e confirme os trechos aqui. Os números indicam a pasta, o arquivo e as páginas do seu material Gran BACEN.
          </p>
          <div className="grid items-center gap-3 md:grid-cols-[1fr_1fr_auto]">
            <Input
              type="search"
              placeholder="Buscar assunto ou aula…"
              aria-label="Buscar assunto ou aula"
              value={search}
              onChange={(e) => filter(e.target.value)}
            />
            <Select
              aria-label="Disciplina"
              value={subject}
              onChange={(e) => setParams(e.target.value ? { materia: e.target.value } : {})}
            >
              <option value="">Todas as disciplinas</option>
              {Object.keys(subjects)
                .sort()
                .map((id) => (
                  <option key={id} value={id}>
                    {subjects[id]}
                  </option>
                ))}
            </Select>
            <label className="flex gap-2 text-sm">
              <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} />
              Só pendentes
            </label>
          </div>
          <p className={meta}>
            {matched.length} trechos · {matched.filter(isDone).length} lidos
          </p>
          {!matched.length && <p>Nenhum trecho encontrado com esses filtros.</p>}
          {Object.keys(subjects)
            .sort()
            .map((id) => {
              const list = matched.filter((u) => u.book.subject === id)
              if (!list.length) return null
              return (
                <section key={id} className={panel + ' overflow-hidden'}>
                  <h2 className="flex items-center gap-2 bg-surface-2 px-4 py-3 font-semibold">
                    <span className="size-2 rounded-full" style={{ backgroundColor: colors[+id - 1] }} />
                    {subjects[id]}
                  </h2>
                  {books
                    .filter((b) => list.some((u) => u.book === b))
                    .map((b) => {
                      const group = list.filter((u) => u.book === b)
                      return (
                        <details className="group border-t border-line" key={b.key} open={!!search || selected?.book === b}>
                          <summary className="flex cursor-pointer items-center gap-3 px-4 py-4 hover:bg-surface-2">
                            <ChevronRight size={16} className="shrink-0 group-open:rotate-90" />
                            <span className="min-w-0 flex-1 text-sm font-medium">
                              {b.title}
                              <span className="mt-1 block text-xs text-muted">
                                Pasta {b.key.slice(0, 2)} · Aula {b.key.slice(3)} · {b.pages} páginas{' '}
                                {b.total > 0 ? ' · ' + b.total + ' questões' : ' · Discursiva'}
                              </span>
                            </span>
                            <span className="text-xs text-muted">
                              {group.filter(isDone).length}/{group.length}
                            </span>
                          </summary>
                          {b.total > 0 && (
                            <div className="grid grid-cols-2 gap-2 px-4 pb-4 sm:grid-cols-4">
                              {letters.map((g) => {
                                const row = reviews.data?.find((r) => groupOf(r) === g && fromTopic(r.topic_id)?.book === b)
                                const record = accuracy(
                                  records.filter(
                                    (r) =>
                                      (r.source === 'Gran · Grupo ' + g || r.source === 'Qconcursos · Grupo ' + g) &&
                                      fromTopic(r.topic_id)?.book === b,
                                  ),
                                )
                                const usable = row && ['planned', 'postponed'].includes(row.status)
                                const order = lessonsOf(id)
                                const step = sequence(id).find((s) => s.book === b && s.letter === g)!
                                const trigger = order[step.round]
                                const hint = record.total
                                  ? record.correct + '/' + record.total + ' acertos'
                                  : row?.status === 'done'
                                    ? 'Feito'
                                    : usable
                                      ? 'Resolver'
                                      : trigger
                                        ? 'Após PDF ' + (step.round + 1)
                                        : 'Revisão final ' + (step.round - order.length + 1)
                                return (
                                  <button
                                    key={g}
                                    className={
                                      'rounded-xl border border-line px-2 py-2 text-left text-xs ' +
                                      (usable ? 'bg-accent text-white' : 'bg-surface-2')
                                    }
                                    disabled={!usable}
                                    onClick={() => row && open(fromTopic(row.topic_id)!, row.id)}
                                  >
                                    <b className="block">Grupo {g} · 25 questões</b>
                                    <span className="block">{exerciseSet(b, g).source}</span>
                                    <span>{hint}</span>
                                  </button>
                                )
                              })}
                            </div>
                          )}
                          {group.map((u) => (
                            <div key={u.key} className="flex items-center gap-2 border-t border-line pr-3 hover:bg-surface-2">
                              <button
                                onClick={() => open(u)}
                                className="flex min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left text-sm sm:pl-10"
                              >
                                {isDone(u) ? (
                                  <CheckCircle2 className="shrink-0 text-emerald-600" size={18} />
                                ) : (
                                  <Circle size={18} className="shrink-0 text-muted" />
                                )}
                                <span className="flex-1">
                                  <span className="block font-medium">
                                    {pageLabel(u)} · {u.label}
                                  </span>
                                  <span className="text-xs text-muted">
                                    {u.headings.filter((h) => h !== u.label && h !== b.title).join(' · ')}
                                  </span>
                                </span>
                                <ChevronRight size={15} className="text-muted" />
                              </button>
                              <a
                                className="flex shrink-0 items-center gap-1 rounded-lg bg-surface-2 px-2 py-2 text-xs font-medium text-accent-strong"
                                href={qcUrl(qcFilters(u)[0].path)}
                                target="_blank"
                                rel="noreferrer"
                                title={'Qconcursos · FGV · ' + qcFilters(u)[0].label}
                              >
                                FGV <ExternalLink size={13} />
                              </a>
                            </div>
                          ))}
                        </details>
                      )
                    })}
                </section>
              )
            })}
        </>
      ) : section === 'erros' ? (
        <Errors records={records} today={today} topics={byTrail} open={open} />
      ) : (
        <>
          <div className="bacen-figures grid grid-cols-2 gap-3 md:grid-cols-4">
            {(
              [
                [BookOpenCheck, 'Trechos lidos', done + ' / ' + units.length],
                [
                  ListChecks,
                  'Aulas completas',
                  books.filter((b) => units.filter((u) => u.book === b).every(isDone)).length + ' / ' + books.length,
                ],
                [Target, 'Acertos FGV', stats.percent == null ? '—' : stats.percent + '%'],
                [RotateCw, 'Questões resolvidas', String(accuracy(records).total)],
              ] as const
            ).map(([Icon, label, value]) => (
              <div key={label}>
                <p className="flex items-center gap-2 text-xs font-medium text-muted">
                  <Icon size={16} />
                  {label}
                </p>
                <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-4 xl:grid-cols-[1.65fr_1fr]">
            <section className="relative isolate flex min-h-64 flex-col justify-between gap-6 overflow-hidden rounded-2xl bacen-cycle p-6 text-white sm:p-7 sm:pr-[34%]">
              <div className="absolute top-1/2 right-5 hidden w-[30%] max-w-48 -translate-y-1/2 sm:block">
                <CycleRing position={current ? cycle!.position : 1} length={current ? sorted.length : rotation.length} />
              </div>
              <div className="flex items-center gap-2 text-xs font-medium tracking-widest text-teal-200 uppercase">
                <RotateCw size={15} />
                {status}
              </div>
              <div className="max-w-md">
                <p className="mb-1 text-sm text-cyan-50/85">
                  {installed
                    ? current
                      ? activeGroup
                        ? 'Antes da próxima leitura'
                        : unread
                          ? 'Próxima leitura'
                          : 'Revisão por questões'
                      : 'Plano preparado'
                    : 'Plano de estudos por ciclo'}
                </p>
                <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                  {installed ? (current ? subjects[discipline] : 'Ative o ciclo BACEN') : '11 disciplinas em uma volta'}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-cyan-50/85">
                  {installed
                    ? current
                      ? (activeGroup?.title ??
                        next.book.title +
                          ' · ' +
                          pageLabel(next) +
                          ' · ' +
                          Math.max(1, Math.ceil((cycle!.current!.duration_minutes * 60 - active!.current_progress_seconds) / 60)) +
                          ' min restantes')
                      : 'Escolha o BACEN em Ciclo de estudos para retomar o rodízio.'
                    : '18 blocos intercalados de teoria, prática e discursiva. O ciclo continua de onde você parou.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                {!installed ? (
                  <Button variant="primary" onClick={agenda}>
                    Preparar meu plano <ArrowRight size={16} />
                  </Button>
                ) : current ? (
                  <Button variant="primary" onClick={() => open(next, activeGroup?.id, slot?.id)}>
                    {activeGroup ? 'Resolver grupo ' + groupOf(activeGroup) : 'Abrir trecho'} <ArrowRight size={16} />
                  </Button>
                ) : (
                  <Link className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium" to="/ciclos">
                    Meus ciclos
                  </Link>
                )}
                <Link className="text-sm font-medium text-white hover:underline" to={installed ? '/ciclos' : '/bacen/acervo'}>
                  {installed ? 'Ver ciclo' : 'Explorar tópicos'}
                </Link>
              </div>
            </section>
            <section className={panel + ' flex flex-col justify-between gap-4 p-5 sm:p-6'}>
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Revisão por questões</h2>
                <Link to="/revisoes" className={link}>
                  Ver todas <ArrowRight size={15} />
                </Link>
              </div>
              <div>
                <span className="text-4xl font-semibold tabular-nums">{due.length}</span>
                <span className="ml-2 text-sm text-muted">para hoje e atrasadas</span>
                {due[0] ? (
                  <button
                    className="mt-2 line-clamp-2 w-full text-left text-sm font-medium text-accent-strong"
                    onClick={() => open(fromTopic(due[0].topic_id)!, due[0].id)}
                  >
                    {due[0].title}
                  </button>
                ) : (
                  <p className="mt-2 text-sm text-muted">
                    {pending[0]
                      ? 'Próxima em ' + formatDayKey(pending[0].scheduled_for)
                      : reviews.data?.some((r) => groupOf(r) && r.status === 'done')
                        ? 'Revisões em dia. Continue a leitura pelo ciclo.'
                        : 'Conclua uma aula com questões para liberar o grupo A.'}
                  </p>
                )}
              </div>
              {hasGroups && (
                <div className="grid grid-cols-4 gap-2">
                  {letters.map((g) => {
                    const tasks = due.filter((r) => groupOf(r) === g)
                    return (
                      <button
                        key={g}
                        disabled={!tasks.length}
                        onClick={() => open(fromTopic(tasks[0].topic_id)!, tasks[0].id)}
                        className={'rounded-xl py-2 text-xs ' + (tasks.length ? 'bg-accent text-white' : 'bg-surface-2 text-muted')}
                      >
                        Grupo {g}
                        <b className="mt-1 block text-lg">{tasks.length}</b>
                      </button>
                    )
                  })}
                </div>
              )}
            </section>
          </div>
          <div className="grid items-start gap-4 xl:grid-cols-[1.65fr_1fr]">
            <section className={panel + ' overflow-hidden'}>
              <div className="flex items-center justify-between p-5">
                <h2 className="font-semibold">Disciplinas</h2>
                <Link className={link} to="/bacen/acervo">
                  Todos os tópicos <ArrowRight size={14} />
                </Link>
              </div>
              {Object.keys(subjects)
                .sort()
                .map((id) => {
                  const group = units.filter((u) => u.book.subject === id)
                  const count = group.filter(isDone).length
                  return (
                    <Link
                      key={id}
                      to={'/bacen/acervo?materia=' + id}
                      className="flex items-center gap-3 border-t border-line px-5 py-3 text-sm hover:bg-surface-2"
                    >
                      <span className="h-8 w-1 rounded-sm" style={{ backgroundColor: colors[+id - 1] }} />
                      <span className="flex-1 font-medium">
                        {subjects[id]}
                        <span className="block text-xs font-normal text-muted">
                          {books.filter((b) => b.subject === id).length} aulas ·{' '}
                          {count === group.length ? 'Revisão geral' : count + ' de ' + group.length + ' trechos'}
                        </span>
                      </span>
                      <div className="w-16 sm:w-24">
                        <Progress value={(count / group.length) * 100} color={colors[+id - 1]} label={subjects[id]} />
                      </div>
                      <ChevronRight size={15} className="text-muted" />
                    </Link>
                  )
                })}
            </section>
            <div className="space-y-4">
              <section className={panel + ' p-5'}>
                <h2 className="mb-3 font-semibold">{current ? 'Sequência do ciclo' : 'Sequência sugerida'}</h2>
                {(current
                  ? Array.from({ length: Math.min(5, sorted.length) }, (_, i) =>
                      lookup.subjectName(sorted[(cycle!.position - 1 + i) % sorted.length].subject_id),
                    )
                  : rotation.slice(0, 5).map((id) => subjects[id])
                ).map((name, i) => (
                  <div key={i} className="flex items-center gap-3 py-2 text-sm">
                    <span
                      className={
                        'grid size-6 shrink-0 place-items-center rounded-full text-xs ' + (i ? 'bg-surface-2' : 'bg-accent text-white')
                      }
                    >
                      {(current ? (cycle!.position - 1 + i) % sorted.length : i) + 1}
                    </span>
                    {name}
                  </div>
                ))}
                <Link className={link + ' mt-4'} to="/cronograma">
                  Abrir cronograma <ArrowRight size={15} />
                </Link>
              </section>
              <RoundPreview
                key={discipline + (activeGroup?.id ?? unread?.book.key ?? '')}
                subject={discipline}
                unread={unread}
                reviews={reviews.data ?? []}
                fromTopic={fromTopic}
              />
            </div>
          </div>
        </>
      )}
      {setup && (
        <Setup
          today={today}
          installed={installed}
          active={!!active}
          minutes={current ? cycle!.current!.duration_minutes : 50}
          onClose={() => setSetup(false)}
        />
      )}
      {selected && selectedTopic && (
        <Study
          key={selectedTopic.id + (params.get('revisao') ?? '')}
          unit={selected}
          topic={selectedTopic}
          today={today}
          review={pending.find((r) => r.id === params.get('revisao') && r.topic_id === selectedTopic.id)}
          reviews={lessonReviews.filter((r) => groupOf(r) || r.topic_id === selectedTopic.id)}
          records={records.filter((r) => r.topic_id === selectedTopic.id)}
          taskId={studySlot?.id}
          taskMinutes={studySlot?.duration_minutes ?? undefined}
          onClose={close}
          nextGroup={selectedGroup ? () => open(fromTopic(selectedGroup.topic_id)!, selectedGroup.id, requestedWindow?.id) : undefined}
          next={after ? () => open(after) : undefined}
        />
      )}
    </div>
  )
}

function CycleRing({ position, length }: { position: number; length: number }) {
  const arc = 360 / length
  return (
    <svg viewBox="0 0 180 180" role="img" aria-label={'Bloco ' + position + ' de ' + length}>
      {Array.from({ length }, (_, i) => (
        <circle
          key={i}
          cx="90"
          cy="90"
          r="75"
          fill="none"
          stroke={i + 1 === position ? '#cbf9a3' : i + 1 < position ? '#7de5ce' : '#c0fff939'}
          strokeWidth={i + 1 === position ? 14 : 10}
          pathLength="360"
          strokeDasharray={arc * 0.82 + ' 360'}
          transform={'rotate(' + (arc * i - 90) + ' 90 90)'}
        />
      ))}
      <text x="90" y="72" textAnchor="middle" fill="#bcf1e7" fontSize="11" letterSpacing="2">
        BLOCO
      </text>
      <text x="90" y="112" textAnchor="middle" fill="#fff" fontSize="38" fontWeight="600">
        {position}
        <tspan fill="#bcdedc" fontSize="19">
          {' '}
          / {length}
        </tspan>
      </text>
    </svg>
  )
}
