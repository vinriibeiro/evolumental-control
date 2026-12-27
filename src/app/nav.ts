import {
  BookOpenCheck,
  BookX,
  CalendarDays,
  LayoutDashboard,
  ListChecks,
  MonitorPlay,
  NotebookPen,
  Orbit,
  PenLine,
  Settings,
  SlidersHorizontal,
  Timer,
  Trophy,
  Wrench,
  type LucideIcon,
} from 'lucide-react'

export interface MenuTab {
  to: string
  label: string
}

export type MenuSection = 'Plano' | 'Treino' | 'Acompanhar' | 'Sistema'

export interface MenuGroup {
  label: string
  /** Rótulo curto para a barra inferior do celular. */
  short: string
  icon: LucideIcon
  /** Rota aberta ao clicar no item do menu. */
  to: string
  /** Páginas que ficam dentro desta área (viram abas no topo da página). */
  tabs: MenuTab[]
  /** Outras rotas que pertencem à área, sem aba própria (telas de detalhe e ferramentas abertas a partir de um conteúdo). */
  also?: string[]
  /** Grupo do menu lateral. */
  section: MenuSection
  /** Aparece na barra inferior do celular. */
  mobile?: boolean
}

const one = (to: string, label: string): MenuTab[] => [{ to, label }]

export const MENU: MenuGroup[] = [
  { label: 'Painel', short: 'Painel', icon: LayoutDashboard, to: '/', tabs: one('/', 'Painel'), also: ['/bacen'], section: 'Plano', mobile: true },
  { label: 'Modo foco', short: 'Foco', icon: Timer, to: '/foco', tabs: one('/foco', 'Modo foco'), also: ['/cronometro'], section: 'Plano', mobile: true },
  { label: 'Ciclo', short: 'Ciclo', icon: Orbit, to: '/ciclo', tabs: one('/ciclo', 'Ciclo'), section: 'Plano' },
  { label: 'Edital', short: 'Edital', icon: BookOpenCheck, to: '/edital', tabs: one('/edital', 'Edital'), also: ['/bacen/acervo'], section: 'Plano', mobile: true },
  { label: 'Questões', short: 'Questões', icon: ListChecks, to: '/questoes', tabs: one('/questoes', 'Questões'), section: 'Treino' },
  { label: 'Caderno de erros', short: 'Erros', icon: BookX, to: '/erros', tabs: one('/erros', 'Caderno de erros'), also: ['/bacen/erros'], section: 'Treino', mobile: true },
  { label: 'Provas FGV', short: 'Provas', icon: NotebookPen, to: '/provas', tabs: one('/provas', 'Provas FGV'), section: 'Treino' },
  { label: 'Simulados', short: 'Simulados', icon: Trophy, to: '/simulados', tabs: one('/simulados', 'Simulados'), section: 'Treino' },
  { label: 'Redação', short: 'Redação', icon: PenLine, to: '/redacao', tabs: one('/redacao', 'Redação'), section: 'Treino' },
  { label: 'Diário', short: 'Diário', icon: CalendarDays, to: '/diario', tabs: one('/diario', 'Diário'), section: 'Acompanhar' },
  { label: 'Vídeos', short: 'Vídeos', icon: MonitorPlay, to: '/videos', tabs: one('/videos', 'Vídeos'), section: 'Acompanhar' },
  { label: 'Ajustes', short: 'Ajustes', icon: SlidersHorizontal, to: '/ajustes', tabs: one('/ajustes', 'Ajustes'), section: 'Acompanhar' },
  {
    label: 'Ferramentas',
    short: 'Mais',
    icon: Wrench,
    to: '/cronograma',
    tabs: [
      { to: '/cronograma', label: 'Cronograma' },
      { to: '/revisoes', label: 'Revisões' },
      { to: '/flashcards', label: 'Flashcards' },
      { to: '/materias', label: 'Matérias' },
      { to: '/ciclos', label: 'Ciclos (antigo)' },
      { to: '/sala', label: 'Sala de estudos' },
      { to: '/sala/historico', label: 'Histórico' },
    ],
    section: 'Sistema',
  },
  { label: 'Configurações', short: 'Config.', icon: Settings, to: '/configuracoes', tabs: one('/configuracoes', 'Configurações'), section: 'Sistema' },
]

export const SECTIONS: MenuSection[] = ['Plano', 'Treino', 'Acompanhar', 'Sistema']

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
}

/** Páginas alcançáveis pela busca (Ctrl K). */
export const NAV: NavItem[] = [
  ...MENU.flatMap((g) => g.tabs.map((t) => ({ to: t.to, label: t.to === g.to ? g.label : t.label, icon: g.icon }))),
]

const inTab = (pathname: string, to: string) => (to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(to + '/'))

/** Área do menu a que a rota pertence (ou undefined, se não houver). A aba mais específica vence ('/sala/historico' antes de '/sala'). */
export function groupFor(pathname: string): MenuGroup | undefined {
  let best: { group: MenuGroup; len: number } | undefined
  for (const g of MENU) {
    for (const to of [...g.tabs.map((t) => t.to), ...(g.also ?? [])]) {
      if (inTab(pathname, to) && (!best || to.length > best.len)) best = { group: g, len: to.length }
    }
  }
  return best?.group
}

export function titleFor(pathname: string): string {
  return groupFor(pathname)?.label ?? 'VLM Control'
}

/** Abas a mostrar no topo: só nas páginas principais da área (não em telas de detalhe, como a leitura de um livro). */
export function tabsFor(pathname: string): MenuTab[] {
  const g = groupFor(pathname)
  if (!g || g.tabs.length < 2) return []
  return g.tabs.some((t) => t.to === pathname) ? g.tabs : []
}
