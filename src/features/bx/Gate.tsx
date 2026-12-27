// Carrega o plano e, na primeira vez, cria as matérias/PDFs e oferece importar o que já estava na planilha.
import { useState, type ReactNode } from 'react'
import { Database, FileSpreadsheet, Rocket, Sparkles } from 'lucide-react'
import { ErrorState } from '@/components/ui/feedback'
import { useToast } from '@/components/ui/feedback'
import { useBx, useSetup, type Bx } from './data'
import { useStats, type Stats } from './stats'
import { PDFS, PROVAS, SUBJECTS } from './model'
import seed from './seed.json'
import { Btn, Check2 } from './ui'

export function BxGate({ children }: { children: (bx: Bx, stats: Stats) => ReactNode }) {
  const bx = useBx()
  if (bx.error) return <ErrorState error={bx.error} />
  if (bx.loading) return <Loading />
  if (!bx.ready) return <Setup />
  return <Ready bx={bx}>{children}</Ready>
}

function Ready({ bx, children }: { bx: Bx; children: (bx: Bx, stats: Stats) => ReactNode }) {
  const stats = useStats(bx)
  return <>{children(bx, stats)}</>
}

function Loading() {
  return (
    <div className="mx-auto max-w-[1320px] space-y-4">
      <div className="h-10 w-72 animate-pulse rounded-xl bg-surface-2" />
      <div className="h-56 animate-pulse rounded-3xl bg-surface-2/70" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-32 animate-pulse rounded-2xl bg-surface-2/60" />
        ))}
      </div>
    </div>
  )
}

function Setup() {
  const setup = useSetup()
  const toast = useToast()
  const [importSheet, setImport] = useState(true)
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-3xl items-center">
      <div className="bx-hero bx-rise w-full p-8 sm:p-10">
        <span className="bx-orb -top-20 -right-16 size-64" style={{ background: 'var(--accent)' }} aria-hidden />
        <div className="relative">
          <span className="bx-chip mb-5" style={{ color: 'var(--gold)', borderColor: 'color-mix(in srgb, var(--gold) 40%, transparent)' }}>
            <Sparkles className="size-3.5" /> Novo plano BACEN
          </span>
          <h1 className="text-3xl font-semibold tracking-[-0.03em] text-ink sm:text-4xl">Seu ciclo de 26h, agora num sistema de verdade.</h1>
          <p className="mt-3 max-w-xl text-sm text-muted">
            Vou criar as {SUBJECTS.length} matérias e os {PDFS.length} PDFs do edital (Estratégia), o ciclo de 19 blocos, as {PROVAS.length} provas de português da FGV, os simulados, os temas de redação e os vídeos — o mesmo
            método da planilha, sem fórmulas quebrando.
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              { icon: <Database />, t: 'Sincroniza', d: 'Celular e computador com a mesma conta.' },
              { icon: <Rocket />, t: 'Cronômetro integrado', d: 'O tempo abate o ciclo sozinho.' },
              { icon: <FileSpreadsheet />, t: 'Sem perder nada', d: 'Importa o que você já registrou.' },
            ].map((f) => (
              <div key={f.t} className="rounded-2xl border border-line bg-[var(--fill)] p-4">
                <span className="text-accent [&_svg]:size-5">{f.icon}</span>
                <p className="mt-2 text-sm font-semibold text-ink">{f.t}</p>
                <p className="text-xs text-muted">{f.d}</p>
              </div>
            ))}
          </div>
          <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-[var(--fill)] p-4">
            <Check2 checked={importSheet} onChange={setImport} label="Importar dados da planilha" />
            <span className="text-sm">
              <span className="font-semibold text-ink">Importar o que já está na planilha</span>
              <span className="block text-xs text-muted">
                {seed.sessions.length} sessões do cronômetro (26/12), teoria e G1 de Metodologias Ágeis, a prova DATAPREV 2026 e o início do ciclo. Pode rodar de novo sem duplicar.
              </span>
            </span>
          </label>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Btn variant="primary" loading={setup.isPending} icon={<Rocket className="size-4" />} onClick={() => setup.mutate({ importSheet }, { onError: (e) => toast.error(e), onSuccess: () => toast.success('Plano BACEN ativado.') })}>
              Ativar meu plano
            </Btn>
            <span className="text-xs text-faint">Leva alguns segundos.</span>
          </div>
        </div>
      </div>
    </div>
  )
}
