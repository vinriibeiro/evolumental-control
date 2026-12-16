import { useState } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button, IconButton } from '@/components/ui/Button'
import { Input, Select, Checkbox } from '@/components/ui/Field'
import { useToast } from '@/components/ui/feedback'
import { useTransaction } from '@/hooks/data'
import { defaultOrder, install, reserve, subjects, units, type Schedule } from './plan'

type Row = { id: string; on: boolean }

export function Setup({
  today,
  installed,
  active,
  minutes,
  onClose,
}: {
  today: string
  installed: boolean
  active: boolean
  minutes: number
  onClose: () => void
}) {
  const [plan, set] = useState<Schedule>({ first: today, minutes, blocks: 2, weeks: 4, days: [1, 2, 3, 4, 5, 6] })
  const [rows, setRows] = useState<Row[]>(() => defaultOrder.map((id) => ({ id, on: true })))
  const [schedule, toggle] = useState(false)
  const toast = useToast()
  const chosen = rows.filter((r) => r.on).map((r) => r.id)
  const save = useTransaction(
    ['subjects', 'topics', 'study_cycles', 'study_cycle_items', 'calendar_tasks'],
    async (db, p: { plan: Schedule; order: string[]; schedule: boolean }) => {
      if (!installed) await install(db, p.plan.minutes, p.order)
      return p.schedule ? reserve(db, p.plan) : 0
    },
  )
  const move = (i: number, d: number) =>
    setRows((list) => {
      const next = [...list]
      const j = i + d
      if (j < 0 || j >= next.length) return list
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  const submit = async () => {
    try {
      const n = await save.mutateAsync({ plan, order: chosen, schedule })
      toast.success(
        (installed ? 'Agenda atualizada.' : 'Ciclo criado com ' + chosen.length + ' matérias.') +
          (schedule ? ' ' + n + ' novas reservas na agenda.' : ''),
      )
      onClose()
    } catch (e) {
      toast.error(e)
    }
  }
  const total = plan.days.length * (plan.blocks * plan.minutes + 20)
  const canCreate = installed || chosen.length > 0
  return (
    <Modal
      open
      persistent={save.isPending}
      title={installed ? 'Reservar horários de estudo' : 'Criar ciclo BACEN'}
      size="lg"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={save.isPending}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            loading={save.isPending}
            disabled={!canCreate || (schedule && (!plan.days.length || !plan.first))}
            onClick={() => void submit()}
          >
            {installed ? 'Reservar na agenda' : 'Criar ciclo'}
          </Button>
        </>
      }
    >
      <div className="space-y-5 text-sm">
        {!installed && (
          <>
            <p>
              Marque as matérias do ciclo e ajuste a ordem. Cada matéria vira um bloco. Depois você pode repetir blocos ou mudar
              a duração em Planejamento → Ciclo de estudos.
            </p>
            <ol className="divide-y divide-line rounded-xl border border-line">
              {rows.map((row, i) => (
                <li key={row.id} className="flex items-center gap-3 px-3 py-2">
                  <span className="w-6 text-xs text-muted tabular-nums">{i + 1}</span>
                  <Checkbox
                    aria-label={'Incluir ' + subjects[row.id]}
                    checked={row.on}
                    onChange={(e) => setRows((list) => list.map((r) => (r.id === row.id ? { ...r, on: e.target.checked } : r)))}
                    label={<span className={row.on ? 'text-ink' : 'text-muted'}>{subjects[row.id]}</span>}
                  />
                  <span className="ml-auto flex gap-1">
                    <IconButton label={'Subir ' + subjects[row.id]} size="sm" disabled={i === 0} onClick={() => move(i, -1)}>
                      <ArrowUp className="size-4" />
                    </IconButton>
                    <IconButton label={'Descer ' + subjects[row.id]} size="sm" disabled={i === rows.length - 1} onClick={() => move(i, 1)}>
                      <ArrowDown className="size-4" />
                    </IconButton>
                  </span>
                </li>
              ))}
            </ol>
            <p className="text-xs text-muted">
              {chosen.length} de {rows.length} matérias · {units.length} trechos de leitura. O ciclo avança ao concluir cada bloco.
            </p>
            {active && <p className="text-accent-strong">Seu ciclo atual será mantido. Ative o BACEN em Planejamento quando quiser trocar.</p>}
            <label className="block">
              Minutos por bloco
              <Select value={plan.minutes} onChange={(e) => set({ ...plan, minutes: +e.target.value })}>
                {[25, 30, 40, 45, 50, 60, 90].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </Select>
            </label>
          </>
        )}
        <Checkbox
          label="Também reservar horários na agenda"
          checked={schedule}
          onChange={(e) => toggle(e.target.checked)}
        />
        {schedule && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <label>
                Começar em
                <Input type="date" value={plan.first} onChange={(e) => set({ ...plan, first: e.target.value })} />
              </label>
              <label>
                Semanas
                <Select value={plan.weeks} onChange={(e) => set({ ...plan, weeks: +e.target.value })}>
                  {[1, 2, 4, 8, 12].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </Select>
              </label>
              <label>
                Blocos por dia
                <Select value={plan.blocks} onChange={(e) => set({ ...plan, blocks: +e.target.value })}>
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </Select>
              </label>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((day, i) => {
                const selected = plan.days.includes(i)
                return (
                  <Button
                    key={day}
                    className="px-0 text-xs"
                    aria-pressed={selected}
                    variant={selected ? 'dark' : 'secondary'}
                    onClick={() => set({ ...plan, days: selected ? plan.days.filter((d) => d !== i) : [...plan.days, i] })}
                  >
                    {day}
                  </Button>
                )
              })}
            </div>
            <p>
              <strong>
                {Math.floor(total / 60)}h {total % 60}min por semana
              </strong>{' '}
              · {plan.blocks} × {plan.minutes} min e 20 min para leitura ou revisão por dia. Reservas sem horário fixo. Datas já
              reservadas mantêm os blocos existentes.
            </p>
          </>
        )}
      </div>
    </Modal>
  )
}
