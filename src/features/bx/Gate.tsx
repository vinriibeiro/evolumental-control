// Carrega o plano: em contas novas, provisiona automaticamente as matérias, PDFs, ciclo e provas do BACEN;
// em contas migradas (v < BX_VERSION), zera automaticamente o ciclo e o progresso anterior uma única vez.
import { useEffect, useRef, type ReactNode } from 'react'
import { Database, Loader2, Rocket, RotateCcw, Sparkles } from 'lucide-react'
import { ErrorState, useToast } from '@/components/ui/feedback'
import { useBx, useResetBx, useSetup, type Bx } from './data'
import { useStats, type Stats } from './stats'
import { BX_VERSION, DEFAULT_CYCLE, PDFS, PROVAS, PROVAS_RLM, SUBJECTS } from './model'
import { Btn } from './ui'

export function BxGate({ children }: { children: (bx: Bx, stats: Stats) => ReactNode }) {
  const bx = useBx()
  if (bx.error) return <ErrorState error={bx.error} />
  if (bx.loading) return <Loading />
  const needsFreshReset = bx.subjectByBx.size > 0 && bx.rawVersion < BX_VERSION
  if (needsFreshReset) return <AutoReset today={bx.today} />
  if (!bx.ready) return <Setup today={bx.today} />
  return <Ready bx={bx}>{children}</Ready>
}

function Ready({ bx, children }: { bx: Bx; children: (bx: Bx, stats: Stats) => ReactNode }) {
  const stats = useStats(bx)
  return <>{children(bx, stats)}</>
}

function AutoReset({ today }: { today: string }) {
  const reset = useResetBx()
  const toast = useToast()
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    reset.mutate(
      { today },
      {
        onSuccess: () => toast.success('Ciclo e progresso zerados. Tudo pronto para começar do zero!'),
        onError: (e) => toast.error(e),
      },
    )
  }, [reset, toast, today])
  if (reset.isError) {
    return (
      <div className="mx-auto flex min-h-[60dvh] max-w-xl items-center justify-center">
        <div className="bx-panel p-6 text-center">
          <p className="text-sm font-semibold text-ink">Não foi possível zerar o plano automaticamente.</p>
          <p className="mt-1 text-xs text-muted">Tente novamente clicando abaixo.</p>
          <Btn variant="primary" className="mt-4" icon={<RotateCcw className="size-4" />} onClick={() => reset.mutate({ today })}>
            Zerar e começar do zero
          </Btn>
        </div>
      </div>
    )
  }
  return (
    <div className="mx-auto flex min-h-[60dvh] max-w-xl items-center justify-center">
      <div className="bx-panel flex flex-col items-center gap-3 p-8 text-center">
        <Loader2 className="size-7 animate-spin text-accent" />
        <p className="text-base font-semibold text-ink">Zerando ciclo e progresso…</p>
        <p className="text-xs text-muted">Preparando o Pós-Edital BACEN (Perfil 3: Inteligência de Dados) para você iniciar do zero.</p>
      </div>
    </div>
  )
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

function Setup({ today }: { today: string }) {
  const setup = useSetup()
  const toast = useToast()
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    setup.mutate(
      { today, importSheet: false },
      {
        onSuccess: () => toast.success('Plano BACEN pronto na sua conta!'),
        onError: (e) => toast.error(e),
      },
    )
  }, [setup, toast, today])

  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-3xl items-center">
      <div className="bx-hero bx-rise w-full p-8 sm:p-10">
        <span className="bx-orb -top-20 -right-16 size-64" style={{ background: 'var(--accent)' }} aria-hidden />
        <div className="relative">
          <span className="bx-chip mb-5" style={{ color: 'var(--gold)', borderColor: 'color-mix(in srgb, var(--gold) 40%, transparent)' }}>
            <Sparkles className="size-3.5" /> Plano BACEN · Perfil 3
          </span>
          <h1 className="text-3xl font-semibold tracking-[-0.03em] text-ink sm:text-4xl">
            {setup.isError ? 'Não foi possível preparar o plano automaticamente.' : 'Preparando seu Plano BACEN…'}
          </h1>
          <p className="mt-3 max-w-xl text-sm text-muted">
            Configurando na sua conta as {SUBJECTS.length} matérias e os {PDFS.length} PDFs do Pós-Edital (Estratégia), o ciclo de 26h em {DEFAULT_CYCLE.length} blocos, as {PROVAS.length} provas de Português + {PROVAS_RLM.length} provas de RLM (FGV), a data da prova em 11/04/2027, os simulados e a discursiva.
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              { icon: <Database />, t: 'Conta individual', d: 'Seu progresso fica salvo só no seu usuário.' },
              { icon: <Rocket />, t: 'Cronômetro integrado', d: 'O tempo abate o ciclo de 26h sozinho.' },
              { icon: <RotateCcw />, t: 'Início limpo', d: 'Começa do bloco 1 com tudo zerado.' },
            ].map((f) => (
              <div key={f.t} className="rounded-2xl border border-line bg-[var(--fill)] p-4">
                <span className="text-accent [&_svg]:size-5">{f.icon}</span>
                <p className="mt-2 text-sm font-semibold text-ink">{f.t}</p>
                <p className="text-xs text-muted">{f.d}</p>
              </div>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {setup.isError ? (
              <Btn
                variant="primary"
                loading={setup.isPending}
                icon={<Rocket className="size-4" />}
                onClick={() => setup.mutate({ today, importSheet: false }, { onError: (e) => toast.error(e), onSuccess: () => toast.success('Plano BACEN pronto na sua conta!') })}
              >
                Tentar novamente
              </Btn>
            ) : (
              <div className="flex items-center gap-2.5 text-sm font-medium text-accent">
                <Loader2 className="size-4 animate-spin" />
                <span>Montando matérias, PDFs e ciclo na sua conta…</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
