import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, Clock3, Pencil, Play, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useConfirm, useToast } from '@/components/ui/feedback'
import { cn } from '@/lib/cn'
import { BxGate } from './Gate'
import { useUpdateBx, type Bx } from './data'
import type { Stats } from './stats'
import { CYCLE_COLOR, CYCLE_KEYS, CYCLE_LABEL, CYCLE_MEMBERS, CYCLE_SHORT, DEFAULT_CYCLE, SUBJECT, WEIGHTS, hm, type CycleKey } from './model'
import { Bar, Btn, Check2, Chip, Dot, Page, Panel, Stat } from './ui'
import { ManualTimeModal } from './ManualTimeModal'

export default function CicloPage() {
  return <BxGate>{(bx, s) => <Ciclo bx={bx} s={s} />}</BxGate>
}

function Ciclo({ bx, s }: { bx: Bx; s: Stats }) {
  const update = useUpdateBx()
  const confirm = useConfirm()
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [manualOpen, setManualOpen] = useState(false)
  const [hover, setHover] = useState<number | null>(null)
  const { blocks, next } = s.cycle
  const focus = blocks[hover ?? next?.index ?? 0]

  // "Feito" vale só para a volta atual: numa volta nova a lista recomeça vazia.
  const toggle = (i: number, on: boolean) =>
    update.mutate(
      (x) => {
        const current = Date.parse(x.cycle.doneSince ?? x.cycle.since) === Date.parse(s.cycle.since) ? x.cycle.done : []
        return { ...x, cycle: { ...x.cycle, doneSince: s.cycle.since, done: on ? [...new Set([...current, i])] : current.filter((d) => d !== i) } }
      },
      { onError: (e) => toast.error(e) },
    )

  const restart = async () => {
    const ok = await confirm({
      title: 'Reiniciar o ciclo?',
      message: `O ciclo volta ao bloco 1 agora e a volta atual entra em "Ciclos concluídos". Normalmente não precisa: quando os ${blocks.length} blocos fecham, a próxima volta começa sozinha. O tempo estudado continua no histórico.`,
      confirmLabel: 'Reiniciar ciclo',
    })
    if (!ok) return
    const at = new Date().toISOString()
    update.mutate((x) => ({ ...x, cycle: { ...x.cycle, since: at, rounds: x.cycle.rounds + 1, done: [], doneSince: at, restarts: [...(x.cycle.restarts ?? []), at] } }), {
      onError: (e) => toast.error(e),
      onSuccess: () => toast.success('Nova volta do ciclo iniciada.'),
    })
  }

  const perKey = CYCLE_KEYS.map((k) => {
    const goal = blocks.filter((b) => b.subject === k).reduce((t, b) => t + b.minutes, 0)
    const studied = blocks.filter((b) => b.subject === k).reduce((t, b) => t + b.studied, 0)
    const pdfs = CYCLE_MEMBERS[k].reduce((t, id) => t + (SUBJECT.get(id)?.pdfs.length ?? 0), 0)
    return { k, goal, studied, raw: s.cycle.minutesByKey[k] ?? 0, today: s.cycle.todayByKey[k] ?? 0, pdfs }
  })

  return (
    <Page
      kicker={`Ciclo de ${hm(s.cycle.total)} · ${blocks.length} blocos · sem discursiva`}
      title="Ciclo de estudos"
      subtitle={`Siga a ordem dos blocos. O tempo salvo no cronômetro abate sozinho o próximo bloco aberto da matéria. Estudou sem cronômetro? Marque Feito. O ciclo continua de uma semana para a outra: na segunda zera só a contagem de horas da semana.`}
      actions={
        <>
          <Btn icon={<Clock3 className="size-4" />} onClick={() => setManualOpen(true)}>
            Lançar tempo
          </Btn>
          <Btn icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>
            Editar blocos
          </Btn>
          <Btn variant="gold" icon={<RotateCcw className="size-4" />} onClick={restart} loading={update.isPending}>
            Reiniciar ciclo
          </Btn>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Ciclos concluídos" value={s.cycle.rounds} hint={`voltas completas dos ${blocks.length} blocos`} accent="var(--gold)" />
        <Stat label="Estudado no ciclo" value={hm(s.cycle.done)} hint={`de ${hm(s.cycle.total)}`} accent="var(--accent)">
          <Bar value={s.cycle.done / s.cycle.total} />
        </Stat>
        <Stat
          label="Contando desde"
          value={new Date(s.cycle.since).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
          hint={`início desta volta · ${new Date(s.cycle.since).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`}
        />
        <Stat label="Próximo bloco" value={next ? `#${next.index + 1}` : '—'} hint={next ? `${CYCLE_LABEL[next.subject]} · faltam ${hm(next.left)}` : 'Ciclo completo'} accent={next ? CYCLE_COLOR[next.subject] : undefined} />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[420px_1fr]">
        <Panel>
          <div className="flex justify-center">
            <Wheel blocks={blocks} active={hover ?? next?.index ?? null} onHover={setHover} />
          </div>
          {focus && (
            <div className="mt-2 w-full rounded-2xl border border-line bg-[var(--fill)] p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <Dot color={CYCLE_COLOR[focus.subject]} /> Bloco {focus.index + 1} · {CYCLE_LABEL[focus.subject]}
                </p>
                <Chip>{hm(focus.minutes)}</Chip>
              </div>
              <Bar className="mt-3" value={focus.studied / focus.minutes} color={CYCLE_COLOR[focus.subject]} />
              <div className="mt-2 flex items-center justify-between text-xs text-muted">
                <span>
                  {hm(focus.studied)} estudado · {focus.done ? 'feito' : `faltam ${hm(focus.left)}`}
                </span>
                {!focus.done && (
                  <Link to={`/foco?bloco=${focus.index + 1}`} className="bx-btn bx-btn-primary bx-btn-sm">
                    <Play className="size-3.5 fill-current" /> Estudar
                  </Link>
                )}
              </div>
            </div>
          )}
          <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5">
            {perKey.map((r) => (
              <span key={r.k} className="flex items-center justify-between gap-2 text-[11.5px]">
                <span className="flex min-w-0 items-center gap-1.5 text-muted">
                  <Dot color={CYCLE_COLOR[r.k]} /> <span className="truncate">{CYCLE_SHORT[r.k]}</span>
                </span>
                <span className="bx-num text-faint">{hm(r.goal)}</span>
              </span>
            ))}
          </div>
        </Panel>

        <Panel title="Blocos" subtitle="Amarelo = próximo bloco" pad={false}>
          <div className="overflow-x-auto px-2 pb-2">
            <table className="bx-table min-w-[560px] [&_td]:px-2.5 [&_th]:px-2.5">
              <thead>
                <tr>
                  <th className="w-10">Nº</th>
                  <th>Matéria</th>
                  <th className="w-12 text-center">Feito</th>
                  <th className="text-right">Estudado</th>
                  <th className="text-right">Falta</th>
                  <th className="w-24">Andamento</th>
                  <th className="w-12" />
                </tr>
              </thead>
              <tbody>
                {blocks.map((b) => {
                  const isNext = b.index === next?.index
                  return (
                    <tr key={b.index} onMouseEnter={() => setHover(b.index)} onMouseLeave={() => setHover(null)} className={cn(isNext && '[&>td]:bg-[var(--gold-soft)]')}>
                      <td className="bx-num text-muted">{b.index + 1}</td>
                      <td>
                        <span className={cn('flex items-center gap-2 whitespace-nowrap', b.done ? 'text-muted' : 'text-ink', isNext && 'font-semibold')}>
                          <Dot color={CYCLE_COLOR[b.subject]} /> {CYCLE_SHORT[b.subject]}
                        </span>
                      </td>
                      <td className="text-center">
                        <Check2 checked={b.manual} onChange={(on) => toggle(b.index, on)} label={`Marcar bloco ${b.index + 1} como feito`} />
                      </td>
                      <td className="bx-num text-right whitespace-nowrap text-ink">
                        {hm(b.studied)} <span className="text-faint">/ {hm(b.minutes)}</span>
                      </td>
                      <td className={cn('bx-num text-right', b.left ? 'text-muted' : 'text-accent')}>{b.left ? hm(b.left) : '✓'}</td>
                      <td>
                        <Bar value={b.studied / b.minutes} color={b.done ? 'var(--accent)' : CYCLE_COLOR[b.subject]} />
                      </td>
                      <td className="text-right">
                        {!b.done && (
                          <Link to={`/foco?bloco=${b.index + 1}`} className={cn('bx-btn bx-btn-sm', isNext ? 'bx-btn-primary' : 'bx-btn-ghost')} aria-label={`Estudar bloco ${b.index + 1}`}>
                            <Play className="size-3 fill-current" />
                          </Link>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <Panel title="Matérias do ciclo" subtitle="Meta do ciclo, tempo do cronômetro desde o início da volta e o que você estudou hoje" pad={false}>
        <div className="overflow-x-auto px-2 pb-2">
          <table className="bx-table min-w-[720px]">
            <thead>
              <tr>
                <th>Matéria</th>
                <th className="text-right">PDFs</th>
                <th className="text-right">Na prova</th>
                <th className="text-right">Meta</th>
                <th className="text-right">Estudado</th>
                <th className="w-48">Andamento</th>
                <th className="text-right">Hoje</th>
              </tr>
            </thead>
            <tbody>
              {perKey.map((r) => (
                <tr key={r.k}>
                  <td>
                    <span className="flex items-center gap-2 text-ink">
                      <Dot color={CYCLE_COLOR[r.k]} /> {CYCLE_LABEL[r.k]}
                    </span>
                  </td>
                  <td className="bx-num text-right text-muted">{r.pdfs || '—'}</td>
                  <td className="bx-num text-right text-muted">{WEIGHTS[r.k]}</td>
                  <td className="bx-num text-right text-muted">{hm(r.goal)}</td>
                  <td className="bx-num text-right text-ink">{hm(r.raw)}</td>
                  <td>
                    <Bar value={r.goal ? r.studied / r.goal : 0} color={CYCLE_COLOR[r.k]} />
                  </td>
                  <td className={cn('bx-num text-right', r.today ? 'text-accent' : 'text-faint')}>{r.today ? hm(r.today) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {editing && <EditBlocks bx={bx} onClose={() => setEditing(false)} />}
      {manualOpen && <ManualTimeModal bx={bx} s={s} onClose={() => setManualOpen(false)} />}
    </Page>
  )
}

/** A roda do ciclo: cada fatia é um bloco, do tamanho da duração; a parte acesa é o que já foi estudado. */
function Wheel({ blocks, active, onHover }: { blocks: Stats['cycle']['blocks']; active: number | null; onHover: (i: number | null) => void }) {
  const size = 360
  const c = size / 2
  const r = 140
  const total = blocks.reduce((t, b) => t + b.minutes, 0)
  const gap = 0.012
  let acc = 0
  const arc = (a0: number, a1: number, radius: number) => {
    const p = (a: number) => [c + radius * Math.cos(a - Math.PI / 2), c + radius * Math.sin(a - Math.PI / 2)]
    const [x0, y0] = p(a0)
    const [x1, y1] = p(a1)
    return `M${x0},${y0} A${radius},${radius} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1},${y1}`
  }
  const done = blocks.reduce((t, b) => t + b.studied, 0)
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[360px]" role="img" aria-label="Roda do ciclo">
      <defs>
        <radialGradient id="bx-wheel-core">
          <stop offset="0%" stopColor="rgba(52,211,153,0.16)" />
          <stop offset="100%" stopColor="rgba(52,211,153,0)" />
        </radialGradient>
      </defs>
      <circle cx={c} cy={c} r={r - 34} fill="url(#bx-wheel-core)" />
      <g className="bx-spin-slow" opacity={0.35}>
        <circle cx={c} cy={c} r={r + 30} fill="none" stroke="var(--border-strong)" strokeDasharray="2 8" />
      </g>
      {blocks.map((b) => {
        const a0 = (acc / total) * Math.PI * 2 + gap
        acc += b.minutes
        const a1 = (acc / total) * Math.PI * 2 - gap
        const fill = a0 + (a1 - a0) * Math.min(1, b.studied / b.minutes)
        const color = CYCLE_COLOR[b.subject]
        const on = active === b.index
        return (
          <g key={b.index} onMouseEnter={() => onHover(b.index)} onMouseLeave={() => onHover(null)} className="cursor-pointer">
            <path d={arc(a0, a1, r)} stroke={color} strokeOpacity={on ? 0.45 : 0.26} strokeWidth={on ? 38 : 32} fill="none" strokeLinecap="butt" style={{ transition: 'all 200ms ease' }} />
            {b.studied > 0 && <path className="bx-glow" d={arc(a0, fill, r)} stroke={color} strokeWidth={on ? 38 : 32} fill="none" style={{ filter: `drop-shadow(0 0 8px ${color})`, transition: 'all 200ms ease' }} />}
            {b.done && (
              <circle cx={c + (r + 30) * Math.cos((a0 + a1) / 2 - Math.PI / 2)} cy={c + (r + 30) * Math.sin((a0 + a1) / 2 - Math.PI / 2)} r={3.5} fill="var(--accent)" className="bx-glow" style={{ filter: 'drop-shadow(0 0 4px var(--accent))' }} />
            )}
          </g>
        )
      })}
      <text x={c} y={c - 8} textAnchor="middle" fontSize="46" fontWeight={650} fill="var(--ink)" style={{ fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.03em' }}>
        {Math.round((done / total) * 100)}%
      </text>
      <text x={c} y={c + 20} textAnchor="middle" fontSize="12" fill="var(--muted)">
        {hm(done)} de {hm(total)}
      </text>
      <text x={c} y={c + 40} textAnchor="middle" fontSize="11" fill="var(--faint)">
        {blocks.filter((b) => b.done).length} de {blocks.length} blocos
      </text>
    </svg>
  )
}

function EditBlocks({ bx, onClose }: { bx: Bx; onClose: () => void }) {
  const update = useUpdateBx()
  const toast = useToast()
  const [rows, setRows] = useState(bx.bx.cycle.blocks.map((b) => ({ ...b })))
  const total = rows.reduce((t, b) => t + b.minutes, 0)
  const move = (i: number, d: number) => setRows((r) => {
    const n = [...r]
    const j = i + d
    if (j < 0 || j >= n.length) return r
    ;[n[i], n[j]] = [n[j], n[i]]
    return n
  })
  const save = () =>
    update.mutate((x) => ({ ...x, cycle: { ...x.cycle, blocks: rows.filter((b) => b.minutes > 0), done: [] } }), {
      onError: (e) => toast.error(e),
      onSuccess: () => {
        toast.success('Ciclo atualizado.')
        onClose()
      },
    })
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Editar blocos do ciclo"
      description={`Total: ${hm(total)} em ${rows.length} blocos. Salvar limpa as marcações manuais de "Feito".`}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <Btn size="sm" onClick={() => setRows(DEFAULT_CYCLE.map((b) => ({ ...b })))}>
            Restaurar ciclo de 26h
          </Btn>
          <div className="flex gap-2">
            <Btn onClick={onClose}>Cancelar</Btn>
            <Btn variant="primary" onClick={save} loading={update.isPending}>
              Salvar ciclo
            </Btn>
          </div>
        </div>
      }
    >
      <div className="max-h-[55dvh] space-y-1.5 overflow-y-auto pr-1">
        {rows.map((b, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="bx-num w-6 text-right text-xs text-muted">{i + 1}</span>
            <select className="bx-input flex-1" value={b.subject} onChange={(e) => setRows((r) => r.map((x, j) => (j === i ? { ...x, subject: e.target.value as CycleKey } : x)))}>
              {CYCLE_KEYS.map((k) => (
                <option key={k} value={k}>
                  {CYCLE_LABEL[k]}
                </option>
              ))}
            </select>
            <select className="bx-input w-28" value={b.minutes} onChange={(e) => setRows((r) => r.map((x, j) => (j === i ? { ...x, minutes: Number(e.target.value) } : x)))}>
              {[30, 45, 60, 90, 120, 150, 180].map((m) => (
                <option key={m} value={m}>
                  {hm(m)}
                </option>
              ))}
            </select>
            <button className="bx-btn bx-btn-ghost bx-btn-sm !px-2" onClick={() => move(i, -1)} aria-label="Subir">
              <ArrowUp className="size-3.5" />
            </button>
            <button className="bx-btn bx-btn-ghost bx-btn-sm !px-2" onClick={() => move(i, 1)} aria-label="Descer">
              <ArrowDown className="size-3.5" />
            </button>
            <button className="bx-btn bx-btn-ghost bx-btn-sm !px-2 text-danger" onClick={() => setRows((r) => r.filter((_, j) => j !== i))} aria-label="Remover bloco">
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ))}
        <Btn size="sm" icon={<Plus className="size-3.5" />} onClick={() => setRows((r) => [...r, { subject: 'port', minutes: 60 }])}>
          Adicionar bloco
        </Btn>
      </div>
    </Modal>
  )
}
