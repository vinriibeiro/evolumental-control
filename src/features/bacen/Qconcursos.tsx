import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { useAll, useInsert, useRemove, useUpdate } from '@/hooks/data'
import { eq } from '@/lib/data/types'
import { Button } from '@/components/ui/Button'
import { Select, Input } from '@/components/ui/Field'
import { useToast } from '@/components/ui/feedback'
import type { Topic } from '@/types/db'
import { units, type Unit } from './plan'
import { qcFilters, qcUrl, validQc } from './qconcursos'

const title = 'Qconcursos · filtro pessoal'
export function Qconcursos({ unit, topic, wholeLesson }: { unit: Unit; topic: Topic; wholeLesson?: boolean }) {
  const choices = wholeLesson
    ? [
        ...new Map(
          [qcFilters(unit).at(-1)!, ...units.filter((u) => u.book === unit.book).flatMap(qcFilters)].map((f) => [f.path, f]),
        ).values(),
      ]
    : qcFilters(unit)
  const [index, select] = useState(0)
  const [draft, set] = useState('')
  const active = choices[index]
  const rows = useAll('study_materials', { filters: [eq('topic_id', topic.id), eq('title', title)] })
  const saved = rows.data?.[0]
  const insert = useInsert('study_materials')
  const update = useUpdate('study_materials')
  const remove = useRemove('study_materials')
  const toast = useToast()
  const save = async () => {
    const url = draft.trim()
    if (!validQc(url)) return toast.error('Use um endereço HTTPS do Qconcursos.')
    try {
      if (saved) await update.mutateAsync({ id: saved.id, patch: { url } })
      else await insert.mutateAsync({ url, title, subject_id: topic.subject_id, topic_id: topic.id })
      set('')
      toast.success('Filtro vinculado a este tópico.')
    } catch (e) {
      toast.error(e)
    }
  }
  return (
    <section className="space-y-2 rounded-xl border border-line bg-surface p-4">
      <p className="font-semibold">Praticar no Qconcursos</p>
      {choices.length > 1 ? (
        <Select aria-label="Assunto no Qconcursos" value={index} onChange={(e) => select(+e.target.value)}>
          {choices.map((v, i) => (
            <option key={v.path} value={i}>
              {v.label}
            </option>
          ))}
        </Select>
      ) : (
        <p>{active.label}</p>
      )}
      {active.wide && <p className="text-xs text-muted">Filtro amplo. Refine o assunto no Qconcursos e salve o link abaixo.</p>}
      <div className="flex flex-wrap items-center gap-3">
        <a
          className="inline-flex items-center gap-2 rounded-lg bg-accent px-3 py-2 font-medium text-white"
          target="_blank"
          rel="noreferrer"
          href={qcUrl(active.path)}
        >
          Questões FGV <ExternalLink size={14} />
        </a>
        <a className="text-accent-strong underline" target="_blank" rel="noreferrer" href={qcUrl(active.path, false)}>
          Todas as bancas
        </a>
        {saved?.url && validQc(saved.url) && (
          <a className="text-accent-strong underline" target="_blank" rel="noreferrer" href={saved.url}>
            Meu filtro
          </a>
        )}
      </div>
      <details>
        <summary className="text-xs font-medium text-muted">Personalizar filtro deste tópico</summary>
        <Input
          className="mt-2"
          aria-label="Link do Qconcursos"
          maxLength={2000}
          type="url"
          value={draft}
          onChange={(e) => set(e.target.value)}
          placeholder="Cole aqui o link filtrado no Qconcursos"
        />
        <div className="mt-2 flex gap-2">
          <Button
            size="sm"
            onClick={() => void save()}
            disabled={!draft.trim() || insert.isPending || update.isPending || rows.isPending}
          >
            Salvar filtro
          </Button>
          {saved && (
            <Button size="sm" disabled={remove.isPending} onClick={() => void remove.mutateAsync(saved.id).catch(toast.error)}>
              Remover filtro
            </Button>
          )}
        </div>
      </details>
    </section>
  )
}
