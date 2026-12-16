import { useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Input, Select, Checkbox } from '@/components/ui/Field'
import { useToast } from '@/components/ui/feedback'
import { useTransaction } from '@/hooks/data'
import { install, reserve, rotation, subjects, units, type Schedule } from './plan'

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
  const [schedule, toggle] = useState(true)
  const toast = useToast()
  const save = useTransaction(
    ['subjects', 'topics', 'study_cycles', 'study_cycle_items', 'calendar_tasks'],
    async (db, p: Schedule) => {
      if (!installed) await install(db, p.minutes)
      return schedule ? reserve(db, p) : 0
    },
  )
  const submit = async () => {
    try {
      const n = await save.mutateAsync(plan)
      toast.success(
        (installed ? 'Cronograma atualizado.' : 'Plano criado.') + (schedule ? ' ' + n + ' novas reservas na agenda.' : ''),
      )
      onClose()
    } catch (e) {
      toast.error(e)
    }
  }
  const total = plan.days.length * (plan.blocks * plan.minutes + 20)
  return (
    <Modal
      open
      persistent={save.isPending}
      title={installed ? 'Reservar horários de estudo' : 'Preparar meu ciclo'}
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
            disabled={schedule && (!plan.days.length || !plan.first)}
            onClick={() => void submit()}
          >
            {installed ? 'Reservar na agenda' : 'Criar plano BACEN'}
          </Button>
        </>
      }
    >
      <div className="space-y-5 text-sm">
        {!installed && (
          <>
            <p>
              11 disciplinas · {units.length} trechos de leitura · {rotation.length} blocos por volta. Você pode editar a ordem e os
              tempos em Planejamento.
            </p>
            <div className="grid grid-cols-2 gap-1 text-xs">
              {rotation.map((id, i) => (
                <span key={i}>
                  <span className="text-muted">{String(i + 1).padStart(2, '0')} · </span>
                  {subjects[id]}
                </span>
              ))}
            </div>
            {active && (
              <p className="text-accent-strong">Seu ciclo atual será mantido. Ative o BACEN em Planejamento quando quiser trocar.</p>
            )}
            <label className="block">
              Minutos por bloco
              <Select value={plan.minutes} onChange={(e) => set({ ...plan, minutes: +e.target.value })}>
                {[25, 30, 40, 45, 50, 60, 90].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </Select>
            </label>
            <Checkbox label="Reservar tempo no cronograma" checked={schedule} onChange={(e) => toggle(e.target.checked)} />
          </>
        )}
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
              · {plan.blocks} × {plan.minutes} min e 20 min para leitura ou revisão por dia. A revisão ganha prioridade quando houver
              grupos de questões pendentes. Reservas sem horário fixo. Datas já reservadas mantêm os blocos existentes. Se perder um
              dia, continue na posição atual do ciclo.
            </p>
          </>
        )}
      </div>
    </Modal>
  )
}
