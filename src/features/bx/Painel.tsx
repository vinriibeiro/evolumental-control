import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BookOpenCheck, Brain, CalendarClock, Clock3, Flame, Layers, NotebookPen, PenLine, Play, RotateCcw, Target, Trophy, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/cn'
import { BxGate } from './Gate'
import type { Bx } from './data'
import type { Stats } from './stats'
import { CYCLE_COLOR, CYCLE_LABEL, EXAM_QUESTIONS, SUBJECT_INFO, TONE_COLOR, dm, dow, hm, longDay, pct, planAnchor, tone } from './model'
import { Bar, Btn, Chip, Columns, CountUp, Dot, Panel, Pct, Ring, Stat } from './ui'
import { ManualTimeModal } from './ManualTimeModal'

export default function PainelPage() {
  return <BxGate>{(bx, s) => <Painel bx={bx} s={s} />}</BxGate>
}


function Painel({ bx, s }: { bx: Bx; s: Stats }) {
  const { cfg } = bx
  const next = s.cycle.next
  const weekGoal = cfg.weeklyHours * 3600
  const [manualOpen, setManualOpen] = useState(false)
  return (
    <div className="mx-auto w-full max-w-[1320px] space-y-5 pb-10">
      {/* HERO */}
      <section className="bx-hero bx-rise grid gap-6 p-6 sm:p-8 lg:grid-cols-[1.35fr_1fr]">
        <span className="bx-orb -top-24 left-1/3 size-72" style={{ background: 'var(--accent)', opacity: 0.12 }} aria-hidden />
        <div className="relative flex min-w-0 flex-col">
          <div className="flex flex-wrap items-center gap-2">
            <Chip color="var(--gold)">BACEN · Inteligência de Dados · FGV</Chip>
            {cfg.examDate && <Chip color="var(--accent)">Prova em {dm(cfg.examDate)}/{cfg.examDate.slice(0, 4)}</Chip>}
            {s.streak.current > 0 && (
              <Chip color="var(--streak)">
                <Flame className="size-3.5" /> {s.streak.current} {s.streak.current === 1 ? 'dia seguido' : 'dias seguidos'}
              </Chip>
            )}
          </div>
          {s.plan.week === 0 ? (
            <>
              <h1 className="mt-5 text-[34px] leading-[1.05] font-semibold tracking-[-0.035em] text-ink sm:text-[44px]">
                <span className="bx-glow-text text-accent">Aquecimento</span>
              </h1>
              <p className="mt-2 text-sm text-muted first-letter:uppercase">
                {longDay(bx.today)} · a semana 1 de {s.plan.weeks} começa na segunda, {dm(planAnchor(bx.cfg))}
              </p>
            </>
          ) : (
            <>
              <h1 className="mt-5 text-[34px] leading-[1.05] font-semibold tracking-[-0.035em] text-ink sm:text-[44px]">
                Semana <span className="bx-glow-text text-accent">{s.plan.week}</span>
                <span className="text-faint"> de {s.plan.weeks}</span>
              </h1>
              <p className="mt-2 text-sm text-muted first-letter:uppercase">{longDay(bx.today)} · plano até {dm(s.plan.target)}</p>
            </>
          )}

          <div className="mt-auto pt-7">
            <div className="rounded-2xl border border-line bg-[var(--hero-card)] p-4 backdrop-blur-md sm:p-5">
              {next ? (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <p className="bx-kicker">Próximo bloco do ciclo</p>
                    <span className="bx-num text-xs text-muted">
                      {s.cycle.blocks.filter((b) => b.done).length} de {s.cycle.blocks.length} blocos
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 text-xl font-semibold text-ink">
                        <Dot color={CYCLE_COLOR[next.subject]} />
                        <span className="truncate">
                          {next.index + 1} · {CYCLE_LABEL[next.subject]}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        {hm(next.studied)} de {hm(next.minutes)} · faltam <span className="font-semibold text-ink">{hm(next.left)}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link to={`/foco?bloco=${next.index + 1}`} className="bx-btn bx-btn-primary">
                        <Play className="size-4 fill-current" /> Iniciar foco
                      </Link>
                      <Btn icon={<Clock3 className="size-4" />} onClick={() => setManualOpen(true)}>
                        Tempo manual
                      </Btn>
                      <Link to="/ciclo" className="bx-btn bx-btn-ghost">
                        Ciclo
                      </Link>
                    </div>
                  </div>
                  <Bar className="mt-4" value={next.studied / next.minutes} color={CYCLE_COLOR[next.subject]} label="Progresso do bloco" />
                </>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-lg font-semibold text-ink">Ciclo completo 🎯</p>
                    <p className="text-xs text-muted">Reinicie o ciclo para começar a próxima volta.</p>
                  </div>
                  <Link to="/ciclo" className="bx-btn bx-btn-gold">
                    <RotateCcw className="size-4" /> Reiniciar ciclo
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="relative grid grid-cols-2 items-center gap-4 lg:grid-cols-1 xl:grid-cols-2">
          <div className="flex flex-col items-center">
            <Ring value={s.plan.elapsed / Math.max(1, s.plan.totalDays)} size={176} stroke={12} color="var(--gold)">
              <span className="bx-num text-[44px] leading-none font-semibold text-ink">
                <CountUp value={s.plan.daysLeft} />
              </span>
              <span className="mt-1 text-[11px] text-muted">{bx.cfg.examDate ? 'dias até a prova' : 'dias de plano'}</span>
            </Ring>
          </div>
          <div className="flex flex-col items-center">
            <Ring value={s.cycle.done / Math.max(1, s.cycle.total)} size={176} stroke={12}>
              <span className="bx-num text-[40px] leading-none font-semibold text-ink">
                <CountUp value={(s.cycle.done / Math.max(1, s.cycle.total)) * 100} format={(v) => `${Math.round(v)}%`} />
              </span>
              <span className="mt-1 text-[11px] text-muted">do ciclo · {hm(s.cycle.done)}</span>
            </Ring>
          </div>
        </div>
      </section>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Questões resolvidas" icon={<Target />} accent="var(--accent)" value={<CountUp value={s.totals.questions} />} hint={`Matérias ${s.totals.matQ} + Port ${s.totals.portQ} + RLM ${s.totals.rlmQ} · ${s.totals.correct} acertos`} />
        <Stat
          label="Acerto geral"
          icon={<Brain />}
          accent={TONE_COLOR[tone(s.totals.rate, cfg)]}
          value={<span style={{ color: TONE_COLOR[tone(s.totals.rate, cfg)] }}>{pct(s.totals.rate)}</span>}
          hint={`meta ${pct(cfg.goal)} · alerta abaixo de ${pct(cfg.alert)}`}
        >
          <Bar value={s.totals.rate ?? 0} color={TONE_COLOR[tone(s.totals.rate, cfg)]} />
        </Stat>
        <Stat label="Sequência" icon={<Flame />} accent="#fb923c" value={<><CountUp value={s.streak.current} /> <span className="text-base font-medium text-muted">{s.streak.current === 1 ? 'dia' : 'dias'}</span></>} hint={`recorde ${s.streak.best} · ${s.time.daysStudied} ${s.time.daysStudied === 1 ? 'dia estudado' : 'dias estudados'}`}>
          <Bar value={s.streak.current / Math.max(1, cfg.streakGoal)} color="#fb923c" />
        </Stat>
        <Stat label="Horas nesta semana" icon={<Clock3 />} accent="var(--info)" value={hm(s.time.weekSeconds / 60)} hint={`meta ${cfg.weeklyHours}h · hoje ${hm(s.time.todaySeconds / 60)} · zera na segunda`}>
          <Bar value={s.time.weekSeconds / weekGoal} color="var(--info)" />
        </Stat>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        <Mini to="/edital" icon={BookOpenCheck} label="Teoria" value={`${s.totals.theoryDone} / ${s.totals.theoryTotal}`} progress={s.totals.theoryDone / s.totals.theoryTotal} />
        <Mini to="/edital" icon={Layers} label="Blocos G1–G4" value={`${s.totals.groupsDone} / ${s.totals.theoryTotal * 4}`} progress={s.totals.groupsDone / (s.totals.theoryTotal * 4)} />
        <Mini to="/provas" icon={NotebookPen} label="Provas PT" value={`${s.port.provasDone} / 50`} progress={s.port.provasDone / 50} hint={s.port.provaAvg !== null ? `média ${pct(s.port.provaAvg)}` : undefined} />
        <Mini to="/provas?materia=rlm" icon={NotebookPen} label="Provas RLM" value={`${s.rlm.provasDone} / 50`} progress={s.rlm.provasDone / 50} hint={s.rlm.provaAvg !== null ? `média ${pct(s.rlm.provaAvg)}` : undefined} color="#818cf8" />
        <Mini to="/simulados" icon={Trophy} label="Simulados" value={`${s.sims.done} / ${cfg.mockCount}`} progress={s.sims.done / cfg.mockCount} hint={s.sims.next ? `próximo ${dm(s.sims.next.date)}` : undefined} color="var(--gold)" />
        <Mini to="/redacao" icon={PenLine} label="Discursivas" value={`${s.redacao.done} / ${cfg.essayGoal}`} progress={s.redacao.done / cfg.essayGoal} hint={s.redacao.avg !== null ? `nota média ${Math.round(s.redacao.avg)}` : undefined} color="#c084fc" />
        <Mini to="/erros" icon={RotateCcw} label="Para refazer" value={String(s.erros.today.length)} hint={`${s.erros.total} erros anotados`} color={s.erros.today.length ? 'var(--danger)' : undefined} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_1.25fr]">
        <Panel title="Hoje · o que fazer agora" subtitle={longDay(bx.today)}>
          <ol className="space-y-2.5">
            <Todo n={1} to={next ? `/foco?bloco=${next.index + 1}` : '/ciclo'} title="Ciclo" done={!next}>
              {next ? `Bloco ${next.index + 1} · ${CYCLE_LABEL[next.subject]} · faltam ${hm(next.left)}` : 'Ciclo completo — reinicie para a próxima volta'}
            </Todo>
            <Todo n={2} to="/erros" title="Erros" done={s.erros.today.length === 0}>
              {s.erros.today.length ? `${s.erros.today.length} ${s.erros.today.length === 1 ? 'questão' : 'questões'} para refazer hoje` : 'Nenhuma questão para refazer hoje'}
            </Todo>
            <Todo n={3} to="/provas" title="Português (FGV)">
              {cfg.portPerDay} questões no dia{s.port.nextProva ? ` · próxima prova: ${s.port.nextProva.name}` : ''}
            </Todo>
            <Todo n={4} to="/provas?materia=rlm" title="RLM (FGV)">
              {s.rlm.nextProva ? `Próxima prova: ${s.rlm.nextProva.name} (${s.rlm.nextProva.qtd}q)` : 'Todas as 50 provas de RLM feitas'}
            </Todo>
            <Todo n={5} to="/redacao" title="Discursiva" done={!s.redacao.nextTema}>
              {s.redacao.nextTema ? `Tema da semana: ${s.redacao.nextTema.tema}` : 'Todos os temas feitos'}
            </Todo>
          </ol>
        </Panel>

        <Panel
          title="Onde ganhar pontos"
          subtitle={
            <>
              Projeção de acerto <span className="font-semibold text-ink">{pct(s.projection)}</span> · medida em {pct(s.measuredShare)} do peso da prova · pontos em jogo = questões na prova × (1 − seu acerto)
            </>
          }
        >
          <div className="space-y-2">
            {s.points.map((p) => (
              <div key={p.key} className="grid grid-cols-[minmax(0,1.2fr)_44px_minmax(0,1fr)] items-center gap-3 text-[13px] sm:grid-cols-[minmax(0,1.6fr)_44px_56px_minmax(0,1fr)_70px]">
                <span className="flex min-w-0 items-center gap-2">
                  <Dot color={CYCLE_COLOR[p.key]} />
                  <span className="truncate text-ink">{p.label}</span>
                </span>
                <span className="bx-num hidden text-right text-muted sm:block" title="Questões na prova (Edital 2026)">
                  {p.weight}q
                </span>
                <Pct value={p.rate} cfg={cfg} className="text-right" />
                <div className="flex items-center gap-2">
                  <Bar className="flex-1" value={p.atStake / 10} color={CYCLE_COLOR[p.key]} label="Pontos em jogo" />
                  <span className="bx-num w-8 text-right font-semibold text-ink">{p.atStake.toFixed(p.atStake % 1 ? 1 : 0)}</span>
                </div>
                <Chip className="hidden justify-center sm:inline-flex">{p.focus}</Chip>
              </div>
            ))}
            <p className="pt-2 text-[11px] text-faint">Base: {EXAM_QUESTIONS} questões do Edital nº 01/2026 (Perfil 3 · Inteligência de Dados · FGV).</p>
          </div>
        </Panel>
      </div>

      <Panel title="Desempenho por matéria" subtitle="Teoria, blocos do rodízio, acerto e horas no cronômetro desde o início do plano" pad={false}>
        <div className="overflow-x-auto px-2 pb-3">
          <table className="bx-table min-w-[860px]">
            <thead>
              <tr>
                <th>Matéria</th>
                <th>Teoria</th>
                <th>Blocos</th>
                <th className="text-right">Questões</th>
                <th className="text-right">Acerto</th>
                <th className="text-right">Horas</th>
                <th>Próximo passo</th>
              </tr>
            </thead>
            <tbody>
              {s.subjects.map((m) => (
                <tr key={m.subject.id}>
                  <td>
                    <Link to={`/edital#${m.subject.id}`} className="flex items-center gap-2 font-medium text-ink hover:text-accent">
                      <Dot color={m.subject.color} /> {m.subject.name}
                    </Link>
                  </td>
                  <td className="w-40">
                    <div className="flex items-center gap-2">
                      <Bar className="flex-1" value={m.theoryPct} color={m.subject.color} />
                      <span className="bx-num w-9 text-right text-xs text-muted">{pct(m.theoryPct)}</span>
                    </div>
                  </td>
                  <td className="w-40">
                    <div className="flex items-center gap-2">
                      <Bar className="flex-1" value={m.blocksPct} color="var(--gold)" />
                      <span className="bx-num w-9 text-right text-xs text-muted">{pct(m.blocksPct)}</span>
                    </div>
                  </td>
                  <td className="bx-num text-right text-muted">{m.questions}</td>
                  <td className="text-right">
                    <Pct value={m.rate} cfg={cfg} />
                  </td>
                  <td className="bx-num text-right text-muted">{hm(m.seconds / 60)}</td>
                  <td className="max-w-[300px] truncate text-xs text-muted">
                    {m.next.kind === 'group' ? (
                      <span>
                        <span className="font-semibold text-gold">G{m.next.g}</span> · {m.next.pdf.title}
                      </span>
                    ) : m.next.kind === 'theory' ? (
                      <span>
                        <span className="font-semibold text-ink">{m.subject.mode === 'questoes' ? 'Questões' : 'Teoria'}</span> · {m.next.pdf.title}
                      </span>
                    ) : (
                      'Tudo concluído'
                    )}
                  </td>
                </tr>
              ))}
              <tr>
                <td>
                  <Link to="/provas" className="flex items-center gap-2 font-medium text-ink hover:text-accent">
                    <Dot color={SUBJECT_INFO.get('port')!.color} /> Português (provas + avulsas)
                  </Link>
                </td>
                <td className="text-xs text-faint">—</td>
                <td className="text-xs text-faint">—</td>
                <td className="bx-num text-right text-muted">{s.port.questions}</td>
                <td className="text-right">
                  <Pct value={s.port.rate} cfg={cfg} />
                </td>
                <td className="bx-num text-right text-muted">{hm(bx.studies.filter((x) => x.subject === 'port').reduce((t, x) => t + x.seconds, 0) / 60)}</td>
                <td className="truncate text-xs text-muted">{s.port.nextProva ? `Próxima: ${s.port.nextProva.name}` : 'Todas as provas feitas'}</td>
              </tr>
              <tr>
                <td>
                  <Link to="/provas?materia=rlm" className="flex items-center gap-2 font-medium text-ink hover:text-accent">
                    <Dot color={SUBJECT_INFO.get('rlm')!.color} /> Raciocínio Lógico-Matemático (provas + avulsas)
                  </Link>
                </td>
                <td className="text-xs text-faint">—</td>
                <td className="text-xs text-faint">—</td>
                <td className="bx-num text-right text-muted">{s.rlm.questions}</td>
                <td className="text-right">
                  <Pct value={s.rlm.rate} cfg={cfg} />
                </td>
                <td className="bx-num text-right text-muted">{hm(bx.studies.filter((x) => x.subject === 'rlm').reduce((t, x) => t + x.seconds, 0) / 60)}</td>
                <td className="truncate text-xs text-muted">{s.rlm.nextProva ? `Próxima: ${s.rlm.nextProva.name}` : 'Todas as provas feitas'}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Panel title="Calendário de estudo" subtitle="Horas por dia no cronômetro · cada linha é uma semana do plano">
          <Heatmap s={s} today={bx.today} goalHours={cfg.weeklyHours} />
        </Panel>
        <Panel title="Últimos 14 dias" subtitle={`Média por dia estudado: ${hm(s.time.avgPerDay / 60)}`}>
          <Columns
            data={s.last14.map((d) => ({ label: d.day.slice(8), value: d.seconds / 3600, hint: `${dm(d.day)} · ${hm(d.seconds / 60)}` }))}
            goal={cfg.weeklyHours / 7}
            height={150}
          />
          <div className="mt-6 border-t border-line pt-4">
            <p className="bx-kicker mb-3">Horas por matéria no plano</p>
            <div className="space-y-2.5">
              {s.subjects
                .map((m) => ({ id: m.subject.id, label: m.subject.short, color: m.subject.color, sec: m.seconds }))
                .concat([
                  { id: 'port', label: 'Português', color: SUBJECT_INFO.get('port')!.color, sec: bx.studies.filter((x) => x.subject === 'port').reduce((t, x) => t + x.seconds, 0) },
                  { id: 'rlm', label: 'RLM', color: SUBJECT_INFO.get('rlm')!.color, sec: bx.studies.filter((x) => x.subject === 'rlm').reduce((t, x) => t + x.seconds, 0) },
                ])
                .sort((a, b) => b.sec - a.sec)
                .slice(0, 6)
                .map((r, _i, arr) => (
                  <div key={r.id} className="grid grid-cols-[120px_1fr_48px] items-center gap-3 text-xs">
                    <span className="flex items-center gap-2 truncate text-ink">
                      <Dot color={r.color} /> {r.label}
                    </span>
                    <Bar value={r.sec / Math.max(1, arr[0].sec)} color={r.color} />
                    <span className="bx-num text-right text-muted">{hm(r.sec / 60)}</span>
                  </div>
                ))}
            </div>
          </div>
        </Panel>
      </div>
      {manualOpen && <ManualTimeModal bx={bx} s={s} onClose={() => setManualOpen(false)} />}
    </div>
  )
}

function Mini({ to, icon: Icon, label, value, progress, hint, color }: { to: string; icon: LucideIcon; label: string; value: string; progress?: number; hint?: string; color?: string }) {
  return (
    <Link to={to} className="bx-panel bx-panel-hover bx-rise group flex flex-col gap-2 p-4">
      <span className="flex items-center justify-between">
        <span className="bx-kicker !text-[9.5px]">{label}</span>
        <Icon className="size-4 text-faint transition-colors group-hover:text-accent" style={color ? { color } : undefined} />
      </span>
      <span className="bx-num text-xl font-semibold text-ink">{value}</span>
      {progress !== undefined && <Bar value={progress} color={color} />}
      {hint && <span className="truncate text-[11px] text-muted">{hint}</span>}
    </Link>
  )
}

function Todo({ n, to, title, children, done }: { n: number; to: string; title: string; children: React.ReactNode; done?: boolean }) {
  return (
    <li>
      <Link to={to} className={cn('group flex items-center gap-4 rounded-2xl border border-line bg-[var(--fill)] p-3.5 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--fill-2)]', done && 'opacity-60')}>
        <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl border text-sm font-semibold', done ? 'border-accent/40 bg-accent/10 text-accent' : 'border-line bg-surface-2 text-ink')}>{n}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold text-ink">{title}</span>
          <span className="block truncate text-xs text-muted">{children}</span>
        </span>
        <ArrowRight className="size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
      </Link>
    </li>
  )
}

function heatColor(hours: number) {
  if (hours <= 0) return 'var(--heat-empty)'
  const k = Math.min(1, hours / 5)
  return `color-mix(in srgb, var(--accent) ${Math.round(18 + k * 82)}%, transparent)`
}

function Heatmap({ s, today, goalHours }: { s: Stats; today: string; goalHours: number }) {
  const labels = s.calendar[0]?.days.map((d) => dow(d.day)) ?? []
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] border-separate border-spacing-1 text-[11px]">
        <thead>
          <tr>
            <th className="w-20 text-left font-medium text-faint">Semana</th>
            {labels.map((l, i) => (
              <th key={i} className="font-medium text-faint capitalize">
                {l}
              </th>
            ))}
            <th className="w-24 text-right font-medium text-faint">Total</th>
          </tr>
        </thead>
        <tbody>
          {s.calendar.map((w) => {
            const ratio = w.seconds / (goalHours * 3600)
            return (
              <tr key={w.week}>
                <td className="text-muted">
                  <span className="bx-num font-semibold text-ink">{w.week ? `S${w.week}` : 'Aquec.'}</span> · {dm(w.start)}
                </td>
                {w.days.map((d) => (
                  <td key={d.day} className="p-0">
                    <div
                      className={cn('bx-heat flex h-7 items-center justify-center', d.day === today && 'ring-1 ring-[var(--gold)]', !d.inPlan && 'opacity-30')}
                      style={{ background: d.future ? 'var(--heat-future)' : heatColor(d.seconds / 3600), boxShadow: d.seconds > 0 ? '0 0 12px -6px var(--accent)' : undefined }}
                      title={`${dm(d.day)} · ${hm(d.seconds / 60)}`}
                    >
                      {d.seconds >= 1800 && <span className="bx-num text-[10px] font-semibold text-[var(--accent-ink)]">{Math.round(d.seconds / 3600)}h</span>}
                    </div>
                  </td>
                ))}
                <td className="text-right">
                  <span className={cn('bx-num font-semibold', ratio >= 1 ? 'text-accent' : w.seconds ? 'text-ink' : 'text-faint')}>{w.seconds ? hm(w.seconds / 60) : '—'}</span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="mt-3 flex items-center justify-end gap-2 text-[10px] text-faint">
        <CalendarClock className="size-3.5" /> menos
        {[0, 1, 2, 3, 5].map((h) => (
          <span key={h} className="size-3 rounded-[3px]" style={{ background: heatColor(h) }} />
        ))}
        mais
      </div>
    </div>
  )
}
