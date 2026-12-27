import { describe, expect, it } from 'vitest'
import { MENU, NAV, groupFor, tabsFor, titleFor } from '../nav'

describe('navegação do VLM', () => {
  it('organiza as áreas na ordem de uso', () => {
    expect(MENU.map(({ label, to }) => [label, to])).toEqual([
      ['Painel', '/'],
      ['Modo foco', '/foco'],
      ['Ciclo', '/ciclo'],
      ['Edital', '/edital'],
      ['Questões', '/questoes'],
      ['Caderno de erros', '/erros'],
      ['Provas FGV', '/provas'],
      ['Simulados', '/simulados'],
      ['Redação', '/redacao'],
      ['Diário', '/diario'],
      ['Vídeos', '/videos'],
      ['Ajustes', '/ajustes'],
      ['Ferramentas', '/cronograma'],
      ['Configurações', '/configuracoes'],
    ])
  })

  it('cada rota pertence a uma única área e a busca alcança as abas', () => {
    const paths = MENU.flatMap((group) => [...group.tabs.map((tab) => tab.to), ...(group.also ?? [])])
    expect(new Set(paths).size).toBe(paths.length)
    for (const group of MENU) expect(group.tabs.some((tab) => tab.to === group.to)).toBe(true)
    const searchPaths = NAV.map((item) => item.to)
    expect(new Set(searchPaths).size).toBe(searchPaths.length)
    for (const path of ['/', '/foco', '/ciclo', '/edital', '/erros', '/provas', '/materias', '/ciclos', '/revisoes', '/cronograma', '/sala', '/sala/historico', '/flashcards']) {
      expect(searchPaths).toContain(path)
    }
  })

  it('mantém os detalhes nas áreas correspondentes', () => {
    const expected = {
      '/materias/123': 'Ferramentas',
      '/flashcards/revisar': 'Ferramentas',
      '/bacen/erros': 'Caderno de erros',
      '/bacen/acervo': 'Edital',
      '/cronometro': 'Modo foco',
    }
    for (const [path, title] of Object.entries(expected)) {
      expect(groupFor(path)?.label, path).toBe(title)
      expect(titleFor(path)).toBe(title)
    }
    expect(titleFor('/nao-existe')).toBe('VLM Control')
  })

  it('remove da navegação e da busca as áreas que não são do BACEN', () => {
    for (const path of ['/cursos', '/biblioteca', '/audios', '/cadernos', '/metas', '/evolucao', '/relatorio-semanal', '/trilhas', '/rotinas', '/projetos', '/diagnostico/sql', '/banco-de-questoes', '/cgu', '/laboratorio']) {
      expect(groupFor(path), path).toBeUndefined()
      expect(NAV.some((item) => item.to === path)).toBe(false)
    }
  })

  it('mostra abas nas páginas principais de cada área', () => {
    expect(tabsFor('/')).toEqual([])
    expect(tabsFor('/cronograma').map((tab) => tab.label)).toEqual(['Cronograma', 'Revisões', 'Flashcards', 'Matérias', 'Ciclos (antigo)', 'Sala de estudos', 'Histórico'])
    expect(tabsFor('/sala/historico').map((tab) => tab.label)).toContain('Histórico')
    for (const path of ['/materias/123', '/flashcards/123', '/configuracoes', '/foco', '/edital']) {
      expect(tabsFor(path), path).toEqual([])
    }
  })
})
