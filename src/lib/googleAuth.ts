// O importador continua solicitando só metadados (drive.metadata.readonly).
// Leitores de materiais e vídeos solicitam drive.readonly separadamente, mediante ação explícita.
//
// - Usa o Google Identity Services (fluxo de token no navegador): não há client secret nem refresh token;
//   o token de acesso vale ~1 hora e fica apenas na memória desta aba (nunca em localStorage, banco ou logs).
// - O ID do cliente OAuth é público por natureza (identifica o app ao Google); pode vir de VITE_GOOGLE_CLIENT_ID
//   ou ser informado na tela e guardado neste navegador.
// - O login no VLM Control (Supabase) não dá acesso ao Drive, e este token não autentica os visualizadores:
//   o iframe do Drive usa a sessão Google do próprio navegador.

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.metadata.readonly'
/** Leitura do conteúdo, solicitada separadamente do acesso a metadados. */
export const DRIVE_READ_SCOPE = 'https://www.googleapis.com/auth/drive.readonly'
const GIS_SRC = 'https://accounts.google.com/gsi/client'
const CLIENT_KEY = 'evolumental.google.clientId'
const CLIENT_ID = /^[0-9]{6,30}-[a-z0-9]{8,64}\.apps\.googleusercontent\.com$/

export const isClientId = (v: unknown): v is string => typeof v === 'string' && CLIENT_ID.test(v.trim())

export function envClientId(): string | null {
  const v = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim()
  return isClientId(v) ? v : null
}

export function getClientId(): string | null {
  const env = envClientId()
  if (env) return env
  try {
    const v = localStorage.getItem(CLIENT_KEY)
    return isClientId(v) ? v : null
  } catch {
    return null
  }
}

export function saveClientId(id: string | null) {
  try {
    if (id && isClientId(id)) localStorage.setItem(CLIENT_KEY, id.trim())
    else localStorage.removeItem(CLIENT_KEY)
  } catch {
    // armazenamento bloqueado: vale só nesta sessão
  }
}

interface TokenResponse {
  access_token?: string
  expires_in?: number
  scope?: string
  error?: string
  error_description?: string
}
interface TokenClient {
  requestAccessToken(overrides?: { prompt?: string }): void
}
interface GoogleOAuth2 {
  initTokenClient(cfg: { client_id: string; scope: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type?: string; message?: string }) => void }): TokenClient
  revoke(token: string, done?: () => void): void
  hasGrantedAllScopes(r: TokenResponse, scope: string): boolean
}
declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GoogleOAuth2 } }
  }
}

let gisPromise: Promise<GoogleOAuth2> | null = null
function loadGis(): Promise<GoogleOAuth2> {
  if (window.google?.accounts?.oauth2) return Promise.resolve(window.google.accounts.oauth2)
  if (gisPromise) return gisPromise
  gisPromise = new Promise<GoogleOAuth2>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = GIS_SRC
    s.async = true
    s.onload = () => (window.google?.accounts?.oauth2 ? resolve(window.google.accounts.oauth2) : reject(new Error('O Google não carregou o módulo de autorização.')))
    s.onerror = () => {
      gisPromise = null
      reject(new Error('Não foi possível carregar o login do Google (bloqueador de conteúdo ou sem internet?).'))
    }
    document.head.appendChild(s)
  })
  return gisPromise
}

let current: { token: string; expiresAt: number } | null = null
let currentRead: { token: string; expiresAt: number } | null = null

/** Token ainda válido nesta aba (com 1 minuto de folga), ou null. */
export function currentDriveToken(): string | null {
  return current && current.expiresAt - 60_000 > Date.now() ? current.token : null
}

export function currentDriveReadToken(): string | null {
  return currentRead && currentRead.expiresAt - 60_000 > Date.now() ? currentRead.token : null
}

/**
 * Depois de o GIS avisar "popup_closed", quanto tempo ainda esperar pela resposta. O aviso chega cedo demais quando a
 * janela continua aberta na tela "O Google não verificou este app" (o navegador corta o vínculo com a janela e o GIS
 * acha que ela fechou); se a resposta não vier neste prazo, a janela fechou mesmo ou perdeu contato com o app.
 */
export const POPUP_GRACE_MS = 20_000
export const POPUP_MESSAGES = {
  popup_closed: 'A janela do Google fechou ou perdeu contato com o app antes de autorizar. Use "Conectar com o Google" (abre nesta aba, sem janela) ou libere cookies de terceiros para accounts.google.com.',
  popup_failed_to_open: 'O navegador bloqueou a janela do Google. Use "Conectar com o Google" (abre nesta aba, sem janela) ou libere pop-ups para este site.',
} as const

type TokenEntry = { token: string; expiresAt: number }

/** Fluxo em janela (GIS): pede o token e espera a resposta; tolera o "popup_closed" prematuro por POPUP_GRACE_MS. */
function popupTokenFlow(oauth2: GoogleOAuth2, clientId: string, scope: string, prompt: string, onToken: (t: TokenEntry) => void, deniedMessage: string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    let closedTimer: ReturnType<typeof setTimeout> | null = null
    const client = oauth2.initTokenClient({
      client_id: clientId.trim(),
      scope,
      callback: (r) => {
        if (closedTimer) clearTimeout(closedTimer)
        if (r.error || !r.access_token) return reject(new Error(r.error_description || 'Autorização do Google não concedida.'))
        if (!oauth2.hasGrantedAllScopes(r, scope)) return reject(new Error(deniedMessage))
        onToken({ token: r.access_token, expiresAt: Date.now() + (r.expires_in ?? 3600) * 1000 })
        resolve(r.access_token)
      },
      error_callback: (e) => {
        if (e.type === 'popup_closed') {
          if (!closedTimer) closedTimer = setTimeout(() => reject(new Error(POPUP_MESSAGES.popup_closed)), POPUP_GRACE_MS)
          return
        }
        reject(new Error(e.type === 'popup_failed_to_open' ? POPUP_MESSAGES.popup_failed_to_open : e.message || 'Falha na autorização do Google.'))
      },
    })
    client.requestAccessToken({ prompt })
  })
}

/** Permissão adicional explícita para ler conteúdo (janela do Google); o token não é persistido. */
export async function requestDriveReadToken(clientId: string): Promise<string> {
  if (!isClientId(clientId)) throw new Error('ID do cliente OAuth inválido.')
  const oauth2 = await loadGis()
  return popupTokenFlow(oauth2, clientId, DRIVE_READ_SCOPE, currentRead ? '' : 'consent', (t) => (currentRead = t), 'A permissão de leitura dos arquivos do Drive não foi concedida.')
}

/** Abre a janela do Google para autorizar a leitura dos metadados do Drive. Precisa vir de um clique. */
export async function requestDriveToken(clientId: string): Promise<string> {
  if (!isClientId(clientId)) throw new Error('ID do cliente OAuth inválido.')
  const oauth2 = await loadGis()
  return popupTokenFlow(oauth2, clientId, DRIVE_SCOPE, current ? '' : 'consent', (t) => (current = t), 'A permissão de leitura dos metadados do Drive não foi concedida.')
}

/** Desconecta: revoga o token no Google e apaga da memória. */
export function revokeDriveToken() {
  const tokens = new Set([current?.token, currentRead?.token].filter((token): token is string => Boolean(token)))
  current = null
  currentRead = null
  for (const token of tokens) window.google?.accounts?.oauth2?.revoke(token)
}

// ---------------------------------------------------------------------------------------------------------------------
// Alternativa sem janela pop-up: fluxo implícito por redirecionamento na mesma aba.
// Alguns navegadores (bloqueio de cookies de terceiros, proteção contra rastreamento, extensões) deixam a janela do
// Google em branco e o GIS devolve "popup_closed". Aqui a própria aba vai ao Google e volta para /cursos com o token
// no fragmento da URL (#access_token=…), que nunca chega ao servidor. O token é lido uma vez, apagado da URL e fica
// só na memória desta aba, como no fluxo da janela. Exige a URI de redirecionamento cadastrada no Google Cloud.
// ---------------------------------------------------------------------------------------------------------------------

const REDIRECT_KEY = 'evolumental.google.redirect'
export const REDIRECT_PATH = '/cursos'
const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth'

/** URI de redirecionamento que precisa constar em "URIs de redirecionamento autorizados" do cliente OAuth. */
export const redirectUri = (origin = window.location.origin) => `${origin}${REDIRECT_PATH}`

function randomState(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Caminho interno do app (começa com "/" e não é "//…") para onde voltar depois da autorização. */
const isReturnPath = (v: unknown): v is string => typeof v === 'string' && v.startsWith('/') && !v.startsWith('//') && v.length <= 500

/**
 * Leva esta aba ao Google para autorizar `scope` e voltar a /cursos (e dali a `returnTo`, se informado — por exemplo o
 * leitor de um PDF). Precisa vir de um clique. `go` existe para testes (o jsdom não navega).
 */
export function startDriveRedirect(clientId: string, scope: string = DRIVE_SCOPE, go: (url: string) => void = (url) => window.location.assign(url), returnTo?: string) {
  if (!isClientId(clientId)) throw new Error('ID do cliente OAuth inválido.')
  const state = randomState()
  try {
    sessionStorage.setItem(REDIRECT_KEY, JSON.stringify({ state, scope, at: Date.now(), returnTo: isReturnPath(returnTo) ? returnTo : null }))
  } catch {
    throw new Error('O navegador bloqueou o armazenamento desta aba; libere cookies para este site.')
  }
  const params = new URLSearchParams({
    client_id: clientId.trim(),
    redirect_uri: redirectUri(),
    response_type: 'token',
    scope,
    include_granted_scopes: 'true',
    prompt: 'consent',
    state,
  })
  go(`${AUTH_ENDPOINT}?${params.toString()}`)
}

export type RedirectResult = { ok: true; scope: string; returnTo: string | null } | { ok: false; message: string }

/**
 * Ao carregar /cursos: se a URL trouxer o retorno do Google, guarda o token em memória, limpa o fragmento e devolve o
 * resultado (com o caminho de volta, se houver). Devolve null quando não há retorno pendente. Idempotente.
 */
export function consumeRedirectToken(loc: Location = window.location): RedirectResult | null {
  const hash = loc.hash.startsWith('#') ? loc.hash.slice(1) : loc.hash
  if (!hash) return null
  const p = new URLSearchParams(hash)
  if (!p.has('access_token') && !p.has('error')) return null
  type Expected = { state: string; scope: string; at: number; returnTo?: string | null }
  let expected: Expected | null
  try {
    const raw = sessionStorage.getItem(REDIRECT_KEY)
    expected = raw ? (JSON.parse(raw) as Expected) : null
    sessionStorage.removeItem(REDIRECT_KEY)
  } catch {
    expected = null
  }
  try {
    history.replaceState(history.state, '', loc.pathname + loc.search)
  } catch {
    // sem history: o fragmento some na próxima navegação
  }
  if (!expected || p.get('state') !== expected.state || Date.now() - expected.at > 15 * 60_000) {
    return { ok: false, message: 'Retorno do Google não reconhecido (abra "Pastas do Drive" e tente de novo).' }
  }
  if (p.get('error')) return { ok: false, message: p.get('error_description') || `O Google recusou a autorização (${p.get('error')}).` }
  const token = p.get('access_token')!
  const granted = (p.get('scope') ?? '').split(' ')
  if (!granted.includes(expected.scope)) return { ok: false, message: 'A permissão pedida não foi concedida.' }
  const entry = { token, expiresAt: Date.now() + Number(p.get('expires_in') ?? 3600) * 1000 }
  if (expected.scope === DRIVE_READ_SCOPE) currentRead = entry
  else current = entry
  return { ok: true, scope: expected.scope, returnTo: isReturnPath(expected.returnTo) ? expected.returnTo : null }
}
