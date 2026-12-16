import filters from './qc.json'
import type { Unit } from './plan'

const catalog: Record<string, { path: string; label: string; wide: boolean }> = filters
const specific: Record<string, Record<string, RegExp>> = {
  '01': {
    crase: /crase/,
    regencia: /regencia/,
    colocacao: /colocacao/,
    pontuacao: /pontuacao/,
    concordancia: /concordancia/,
    generos: /generos/,
    acentuacao: /acentuacao/,
    funcoes: /funcoes da linguagem/,
    figuras: /figuras de linguagem/,
  },
  '02': { tabela: /tabela[s -]+verdade/, negacao: /negacao|equivalencia logica/, normal: /distribuicao normal/, binomial: /binomial/ },
  '05': { mining: /data mining|mineracao/ },
  '08': { osi: /\bosi\b/, tcp: /tcp|protocolo ip/, protocolo: /protocolo|snmp|smb|nfs/ },
  '09': {
    normalizacao: /normalizacao|formas? norma/,
    modelo: /modelo entidade|modelagem/,
    dw: /data warehouse/,
    mining: /data mining|mineracao/,
  },
  '10': { agil: /kanban/ },
}
export function qcFilters(u: Unit) {
  const text = u.headings
    .filter((h) => h !== u.book.title)
    .join(' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  const extra = Object.entries(specific[u.book.subject] ?? {})
    .filter(([, regex]) => regex.test(text))
    .map(([k]) => k)
  return [...extra, u.book.key].map((k) => catalog[k])
}
export function qcUrl(path: string, fgv = true) {
  const url = new URL('https://www.qconcursos.com/questoes-de-concursos/disciplinas/' + path + '/questoes')
  if (fgv) {
    url.searchParams.set('examining_board_ids[]', '63')
    url.searchParams.set('exclude_nullified', 'true')
    url.searchParams.set('exclude_outdated', 'true')
  }
  return url.toString()
}
export function validQc(value: string) {
  try {
    const u = new URL(value)
    return (
      value.length <= 2000 &&
      u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      ['app.qconcursos.com', 'qconcursos.com', 'www.qconcursos.com'].includes(u.hostname)
    )
  } catch {
    return false
  }
}
