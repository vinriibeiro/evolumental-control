import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { errorMessage } from '@/components/ui/feedback'
import { cn } from '@/lib/cn'
import { currentDriveReadToken, DRIVE_READ_SCOPE, getClientId, isClientId, requestDriveReadToken, saveClientId, startDriveRedirect } from '@/lib/googleAuth'
import type { CourseNode } from '@/types/db'

export function DriveVideoPlayer({ node, title, returnTo, frameClassName, preview, driveLink }: {
  node: Pick<CourseNode, 'drive_id' | 'resource_key'>
  title: string
  returnTo?: string
  frameClassName?: string
  preview: ReactNode
  driveLink: ReactNode
}) {
  const [showPreview, setShowPreview] = useState(() => !navigator.serviceWorker || !window.matchMedia?.('(pointer: coarse)')?.matches)
  const [token, setToken] = useState(currentDriveReadToken)
  const [storedClientId] = useState(getClientId)
  const [clientId, setClientId] = useState(storedClientId ?? '')
  const [source, setSource] = useState<string>()
  const [authorizing, setAuthorizing] = useState(false)
  const [error, setError] = useState('')
  const { drive_id, resource_key } = node

  useEffect(() => {
    if (showPreview || !token) return
    const worker = navigator.serviceWorker
    const key = crypto.randomUUID()
    let version = 0
    const timeout = window.setTimeout(() => setError('O player do celular não iniciou. Use o visualizador do Drive.'), 8000)
    const provideSource = (event: MessageEvent) => {
      if (event.source !== worker.controller || event.data?.type !== 'drive-video-source' || event.data.key !== key) return
      event.ports[0]?.postMessage({ id: drive_id, resourceKey: resource_key, token: currentDriveReadToken() })
    }
    const connect = () => {
      if (!worker.controller) return
      clearTimeout(timeout)
      setError('')
      setSource(`/drive-video/${key}?v=${++version}`)
    }
    worker.addEventListener('message', provideSource)
    worker.addEventListener('controllerchange', connect)
    connect()
    return () => {
      clearTimeout(timeout)
      worker.removeEventListener('message', provideSource)
      worker.removeEventListener('controllerchange', connect)
    }
  }, [drive_id, resource_key, showPreview, token])

  const authorize = async (redirect: boolean) => {
    if (!isClientId(clientId)) return
    setError('')
    setSource(undefined)
    try {
      saveClientId(clientId)
      if (redirect) {
        startDriveRedirect(clientId, DRIVE_READ_SCOPE, undefined, returnTo)
        return
      }
      setAuthorizing(true)
      setToken(await requestDriveReadToken(clientId))
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setAuthorizing(false)
    }
  }

  if (showPreview) return preview
  if (source && token && !error) {
    return (
      <video
        src={source}
        aria-label={`Vídeo: ${title}`}
        className={cn('video-frame block aspect-video w-full bg-black object-contain', frameClassName)}
        controls
        playsInline
        preload="metadata"
        onError={() => {
          setToken(null)
          setError('Este vídeo não abriu no player do celular. Confira a autorização ou abra no Drive.')
        }}
      />
    )
  }
  return (
    <div className="video-frame grid w-full min-h-44 place-items-center bg-surface-2 px-4 py-5 text-center">
      <div className="w-full max-w-sm space-y-3">
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : (
          <p role="status" className="text-sm font-medium text-ink">{token ? 'Abrindo vídeo…' : 'Autorize a leitura do Drive para assistir com o player do celular.'}</p>
        )}
        {!token && !storedClientId && (
          <Field label="ID público do cliente OAuth do Google">{(id) => <Input id={id} value={clientId} onChange={(event) => setClientId(event.target.value)} autoComplete="off" />}</Field>
        )}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {!token && <Button variant="primary" size="sm" disabled={!isClientId(clientId) || authorizing} onClick={() => void authorize(Boolean(returnTo))}>Autorizar vídeo</Button>}
          {!token && returnTo && <Button variant="ghost" size="sm" loading={authorizing} disabled={!isClientId(clientId)} onClick={() => void authorize(false)}>Autorizar em outra janela</Button>}
          <Button variant="ghost" size="sm" onClick={() => setShowPreview(true)}>Usar visualizador do Drive</Button>
          {driveLink}
        </div>
      </div>
    </div>
  )
}
