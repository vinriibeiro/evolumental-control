import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Brain, CalendarRange, Database, FileSpreadsheet, Layers3, Save, Settings2, Timer } from 'lucide-react'
import { useToast } from '@/components/ui/feedback'
import { BxGate } from './Gate'
import { useSetup, useUpdateBx, type Bx } from './data'
import { DEFAULT_CONFIG, dm, mockSchedule, type BxConfig } from './model'
import seed from './seed.json'
import { Btn, Field2, Page, Panel } from './ui'

export default function AjustesPage() {
  return <BxGate>{(bx) => <Ajustes bx={bx} />}</BxGate>
}

type Num = Exclude<{ [K in keyof BxConfig]: BxConfig[K] extends number ? K : never }[keyof BxConfig], undefined>

function Ajustes({ bx }: { bx: Bx }) {
  const update = useUpdateBx()
  const setup = useSetup()
  const toast = useToast()
  const [c, setC] = useState<BxConfig>(bx.cfg)
  const set = (p: Partial<BxConfig>) => setC((x) => ({ ...x, ...p }))
  const dirty = JSON.stringify(c) !== JSON.stringify(bx.cfg)
  const save = () =>
    update.mutate((x) => ({ ...x, config: c }), { onError: (e) => toast.error(e), onSuccess: () => toast.success('Ajustes salvos.') })

  const num = (key: Num, label: string, hint?: string, opts: { pct?: boolean; step?: number } = {}) => (
    <Field2 label={label} hint={hint}>
      <input
        className="bx-input"
        type="number"
        step={opts.step ?? 1}
        value={opts.pct ? Math.round((c[key] as number) * 100) : (c[key] as number)}
        onChange={(e) => set({ [key]: opts.pct ? Number(e.target.value) / 100 : Number(e.target.value) } as Partial<BxConfig>)}
      />
    </Field2>
  )

  return (
    <Page
      kicker="Suas regras do plano"
      title="Ajustes"
      subtitle="Mude à vontade: tudo o que é calculado (metas, cores, datas dos simulados, refazer erros) usa estes valores."
      actions={
        <Btn variant="primary" icon={<Save className="size-4" />} onClick={save} loading={update.isPending} disabled={!dirty}>
          Salvar ajustes
        </Btn>
      }
    >
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title={<span className="flex items-center gap-2"><CalendarRange className="size-4 text-accent" /> Calendário</span>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field2 label="Início do plano" hint="As semanas contam a partir da primeira segunda-feira.">
              <input type="date" className="bx-input" value={c.start} onChange={(e) => set({ start: e.target.value })} />
            </Field2>
            <Field2 label="Fim do plano" hint="15 semanas até a prova (11/04/2027).">
              <input type="date" className="bx-input" value={c.end} onChange={(e) => set({ end: e.target.value })} />
            </Field2>
            <Field2 label="Data da prova" hint="Edital nº 01/2026 (FGV): 11/04/2027. A contagem regressiva e os simulados usam esta data." className="sm:col-span-2">
              <input type="date" className="bx-input" value={c.examDate ?? ''} onChange={(e) => set({ examDate: e.target.value || null })} />
            </Field2>
            {num('mockCount', 'Simulados no plano', 'A cada 2 semanas e semanais na reta final, sempre no domingo.')}
            <div className="text-xs text-muted sm:pt-6">
              Datas: {mockSchedule(c).map((d) => dm(d)).join(' · ')}
            </div>
          </div>
        </Panel>

        <Panel title={<span className="flex items-center gap-2"><Brain className="size-4 text-accent" /> Metas de desempenho</span>}>
          <div className="grid gap-3 sm:grid-cols-2">
            {num('goal', 'Meta de acerto (%)', 'A partir daqui fica verde.', { pct: true })}
            {num('alert', 'Alerta de acerto baixo (%)', 'Abaixo disso fica vermelho.', { pct: true })}
            <Field2 label="Nota de corte estimada (%)" hint="Opcional. Aparece ao lado da sua projeção.">
              <input className="bx-input" type="number" value={c.cutoff === null ? '' : Math.round(c.cutoff * 100)} onChange={(e) => set({ cutoff: e.target.value === '' ? null : Number(e.target.value) / 100 })} />
            </Field2>
            {num('perGroup', 'Questões sugeridas por grupo', 'Referência para cada G1–G4 do Edital.')}
            {num('qcFromYear', 'Questões FGV a partir do ano', 'Os links do QConcursos já tiram desatualizadas e anuladas.')}
            {num('redoDays', 'Refazer questão errada após (dias)')}
          </div>
        </Panel>

        <Panel title={<span className="flex items-center gap-2"><Timer className="size-4 text-accent" /> Ritmo</span>}>
          <div className="grid gap-3 sm:grid-cols-2">
            {num('weeklyHours', 'Meta de horas por semana', 'Sem contar a redação. A contagem zera toda segunda; o ciclo continua de onde parou.')}
            {num('portPerDay', 'Questões de português por dia')}
            {num('dayMinutes', 'Minutos para o dia contar', 'Na sequência do Diário.')}
            {num('streakGoal', 'Meta de sequência (dias)')}
            {num('essayGoal', 'Meta de redações')}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link to="/ciclo" className="bx-btn bx-btn-ghost bx-btn-sm">
              <Layers3 className="size-3.5" /> Editar os blocos do ciclo
            </Link>
            <Btn size="sm" onClick={() => setC({ ...DEFAULT_CONFIG, start: c.start, end: c.end, examDate: c.examDate })}>
              Restaurar padrões do edital
            </Btn>
          </div>
        </Panel>

        <Panel title={<span className="flex items-center gap-2"><Database className="size-4 text-accent" /> Dados</span>}>
          <div className="space-y-4 text-sm">
            <div className="flex items-start gap-3 rounded-xl border border-line bg-[var(--fill)] p-4">
              <FileSpreadsheet className="mt-0.5 size-5 shrink-0 text-accent" />
              <div className="flex-1">
                <p className="font-semibold text-ink">Edital BACEN 2026 · Perfil 3 (Inteligência de Dados)</p>
                <p className="mt-1 text-xs text-muted">
                  {bx.bx.imported ? `Base inicial conferida (${dm(bx.bx.imported.slice(0, 10))}).` : 'Base inicial ainda não importada.'} Inclui {seed.sessions.length} sessões e a prova de português já feita. Rodar de novo sincroniza matérias/PDFs sem duplicar nada.
                </p>
                <Btn size="sm" className="mt-3" loading={setup.isPending} onClick={() => setup.mutate({ importSheet: true }, { onError: (e) => toast.error(e), onSuccess: () => toast.success('Base do edital conferida.') })}>
                  Sincronizar edital
                </Btn>
              </div>
            </div>
            <p className="text-xs text-muted">
              Tudo fica na sua conta do VLM Control (Supabase) e sincroniza entre o computador e o celular. Exportar todos os dados: <Link className="text-accent" to="/configuracoes">Configurações → Seus dados</Link>.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link to="/configuracoes" className="bx-btn bx-btn-ghost bx-btn-sm">
                <Settings2 className="size-3.5" /> Configurações do app
              </Link>
            </div>
          </div>
        </Panel>
      </div>
    </Page>
  )
}
