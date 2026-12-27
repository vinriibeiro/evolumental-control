import { useEffect, useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useBackend } from '@/app/data'
import type { UserSettings } from '@/types/db'
import { browserTimeZone, isValidTimeZone } from '@/lib/time'
import { DEFAULT_SRS } from '@/lib/srs'
import { invalidateTables } from './data'

/** Configurações do app (gravadas no perfil do usuário). */
export type AppSettings = UserSettings

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  look: 'light',
  sound: true,
  voiceURI: null,
  speechRate: 1,
  autoRead: false,
  dailyGoalMinutes: 180,
  weeklyGoalMinutes: 1200,
  timezone: browserTimeZone(),
  hourFormat: '24h',
  pomodoro: { focus: 25, shortBreak: 5, longBreak: 15, rounds: 4 },
  autoReviews: true,
  reviewIntervals: [1, 7, 30],
  srs: DEFAULT_SRS,
}

export function mergeSettings(raw: Partial<AppSettings> | undefined): AppSettings {
  const s = { ...DEFAULT_SETTINGS, ...(raw ?? {}) }
  s.pomodoro = { ...DEFAULT_SETTINGS.pomodoro, ...(raw?.pomodoro ?? {}) }
  s.srs = { ...DEFAULT_SRS, ...(raw?.srs ?? {}) }
  if (!isValidTimeZone(s.timezone)) s.timezone = DEFAULT_SETTINGS.timezone
  return s
}

export function useProfile() {
  const backend = useBackend()
  return useQuery({
    queryKey: ['data', ['profiles'], 'profile', backend.kind],
    queryFn: () => backend.getProfile(),
    staleTime: 5 * 60_000,
  })
}

export function useSettings() {
  const { data } = useProfile()
  return useMemo(() => mergeSettings(data?.settings), [data])
}

export function useUpdateSettings() {
  const backend = useBackend()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (patch: Partial<AppSettings> & { display_name?: string }) => {
      const current = await backend.getProfile()
      const { display_name, ...rest } = patch
      return backend.updateProfile({
        ...(display_name !== undefined ? { display_name } : {}),
        settings: { ...current.settings, ...rest },
      })
    },
    onSettled: () => invalidateTables(qc, ['profiles']),
  })
}

/** Aplica o tema ao <html>; cache por dispositivo evita "piscar" ao carregar. */
/** Aplica o visual (claro ou escuro) e guarda neste aparelho para a próxima abertura não piscar. */
export function useApplyLook(look: 'light' | 'dark' | null) {
  useEffect(() => {
    if (!look) return // perfil ainda carregando: mantém o visual aplicado pelo index.html
    document.documentElement.classList.toggle('dark', look === 'dark')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', look === 'dark' ? '#07090d' : '#f4f6fa')
    try {
      localStorage.setItem('evl:look', look)
    } catch {
      /* armazenamento indisponível: sem problema */
    }
  }, [look])
}
