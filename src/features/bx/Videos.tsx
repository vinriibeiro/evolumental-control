import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, MonitorPlay, PlayCircle, Radio } from 'lucide-react'
import { useToast } from '@/components/ui/feedback'
import { cn } from '@/lib/cn'
import { BxGate } from './Gate'
import { useUpdateBx, type Bx } from './data'
import { PDF, SUBJECT, YOUTUBE, pdfVideos } from './model'
import { Bar, Check2, Dot, Page, Panel, Ring } from './ui'

export default function VideosPage() {
  return <BxGate>{(bx) => <Videos bx={bx} />}</BxGate>
}

type Item = { id: string; group: string; content: string; link?: string | null; pdf?: string; note?: string }
const linkOf = (i: Item) => (i.pdf ? (PDF.get(i.pdf) ? pdfVideos(PDF.get(i.pdf)!) : null) : i.link)
const subjectIdByGroup = (title: string | null) => (title ? [...SUBJECT.values()].find((s) => s.name === title)?.id : undefined)

function Videos({ bx }: { bx: Bx }) {
  const update = useUpdateBx()
  const toast = useToast()
  const watched = useMemo(() => new Set(bx.bx.watched), [bx.bx.watched])
  const [openEdital, setOpenEdital] = useState<string | null>(null)
  const trackable = useMemo(() => YOUTUBE.filter((s) => s.title !== 'Canais para seguir').flatMap((s) => s.groups.flatMap((g) => g.items as Item[])).filter((i) => linkOf(i)), [])
  const done = trackable.filter((i) => watched.has(i.id)).length
  const toggle = (id: string, on: boolean) => update.mutate((x) => ({ ...x, watched: on ? [...new Set([...x.watched, id])] : x.watched.filter((w) => w !== id) }), { onError: (e) => toast.error(e) })

  return (
    <Page kicker="Aulas, correções e atualidades" title="Vídeos" subtitle='Os links abrem a busca do YouTube já filtrada, então sempre trazem vídeos atuais. Para o ônibus: salve em "Assistir mais tarde" antes de sair e use 1,5x.'>
      <div className="grid gap-4 md:grid-cols-[auto_1fr]">
        <div className="bx-panel bx-rise flex items-center gap-5 p-5">
          <Ring value={done / Math.max(1, trackable.length)} size={96} stroke={8} color="var(--danger)">
            <MonitorPlay className="size-6 text-danger" />
          </Ring>
          <div>
            <p className="bx-kicker">Vídeos assistidos</p>
            <p className="bx-num mt-1 text-3xl font-semibold text-ink">
              {done} <span className="text-base text-muted">de {trackable.length}</span>
            </p>
          </div>
        </div>
        <div className="bx-panel bx-rise grid grid-cols-1 gap-3 p-5 sm:grid-cols-2 lg:grid-cols-5">
          {(YOUTUBE[0].groups[0].items as Item[]).map((c) => (
            <a key={c.id} href={c.link ?? '#'} target="_blank" rel="noreferrer" className="group flex flex-col gap-1 rounded-xl border border-line bg-[var(--fill)] p-3 transition-colors hover:border-danger/40">
              <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                <Radio className="size-3.5 text-danger" /> {c.group}
              </span>
              <span className="line-clamp-2 text-[11px] text-muted">{c.content}</span>
            </a>
          ))}
        </div>
      </div>

      {YOUTUBE.slice(1).map((section) =>
        section.title === 'Aulas por tema do edital' ? (
          <Panel key={section.title} title={section.title} subtitle="Seguem a palavra-chave de cada PDF do Edital" pad={false}>
            <div className="divide-y divide-[var(--divider)]">
              {section.groups
                .filter((g) => g.items.length)
                .map((g) => {
                  const sid = subjectIdByGroup(g.title)
                  const items = g.items as Item[]
                  const seen = items.filter((i) => watched.has(i.id)).length
                  const isOpen = openEdital === g.title
                  const color = sid ? SUBJECT.get(sid)!.color : 'var(--accent)'
                  return (
                    <div key={g.title}>
                      <button className="flex w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-[var(--fill-2)]" onClick={() => setOpenEdital(isOpen ? null : g.title)} aria-expanded={isOpen}>
                        <Dot color={color} />
                        <span className="flex-1 text-sm font-medium text-ink">{g.title}</span>
                        <span className="bx-num text-xs text-muted">
                          {seen}/{items.length}
                        </span>
                        <Bar className="w-28" value={seen / items.length} color={color} />
                        <ChevronDown className={cn('size-4 text-faint transition-transform', isOpen && 'rotate-180')} />
                      </button>
                      {isOpen && (
                        <ul className="px-3 pb-3">
                          {items.map((i) => (
                            <VideoRow key={i.id} item={i} checked={watched.has(i.id)} onToggle={(on) => toggle(i.id, on)} extra={sid ? <Link to={`/edital#${sid}`} className="text-[11px] text-faint hover:text-accent">Edital</Link> : undefined} />
                          ))}
                        </ul>
                      )}
                    </div>
                  )
                })}
            </div>
          </Panel>
        ) : (
          <Panel key={section.title} title={section.title} pad={false}>
            <ul className="grid gap-1 p-3 md:grid-cols-2">
              {section.groups.flatMap((g) => g.items as Item[]).map((i) => (
                <VideoRow key={i.id} item={i} checked={watched.has(i.id)} onToggle={(on) => toggle(i.id, on)} />
              ))}
            </ul>
          </Panel>
        ),
      )}
    </Page>
  )
}

function VideoRow({ item, checked, onToggle, extra }: { item: Item; checked: boolean; onToggle: (on: boolean) => void; extra?: React.ReactNode }) {
  const href = linkOf(item)
  const internal = !href && item.note
  return (
    <li className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-[var(--fill-2)]">
      {href ? <Check2 checked={checked} onChange={onToggle} label={checked ? 'Desmarcar assistido' : 'Marcar como assistido'} /> : <span className="size-[22px]" />}
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-[13px]', checked ? 'text-muted line-through decoration-[var(--border-strong)]' : 'text-ink')}>{item.content}</span>
        {item.group && !item.pdf && <span className="text-[11px] text-faint">{item.group}</span>}
      </span>
      {extra}
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className="bx-btn bx-btn-ghost bx-btn-sm shrink-0" aria-label={`Abrir vídeos: ${item.content}`}>
          <PlayCircle className="size-4 text-danger" /> Vídeos
        </a>
      ) : internal ? (
        <Link to="/provas" className="bx-btn bx-btn-ghost bx-btn-sm shrink-0">
          Abrir Provas
        </Link>
      ) : null}
    </li>
  )
}
