import { Suspense, lazy, useState, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth'
import { DataProvider, makeQueryClient } from './data'
import { AppShell } from './AppShell'
import { ConfirmProvider, Spinner, ToastProvider } from '@/components/ui/feedback'
import { ForgotPasswordPage, LoginPage, ResetPasswordPage, SignUpPage } from '@/pages/auth/AuthPages'

// BACEN, planejamento e revisões
const BacenPage = lazy(() => import('@/features/bacen/BacenPage'))
const PlanningPage = lazy(() => import('@/pages/planning/PlanningPage'))
const ReviewsPage = lazy(() => import('@/pages/reviews/ReviewsPage'))
const CyclePage = lazy(() => import('@/pages/cycles/CyclePage'))
const SubjectsPage = lazy(() => import('@/pages/subjects/SubjectsPage'))
const SubjectDetailPage = lazy(() => import('@/pages/subjects/SubjectDetailPage'))
const DecksPage = lazy(() => import('@/pages/flashcards/DecksPage'))
const DeckDetailPage = lazy(() => import('@/pages/flashcards/DeckDetailPage'))
const StudyCardsPage = lazy(() => import('@/pages/flashcards/StudyCardsPage'))
// Sala de estudos (cronômetro que registra o tempo dos blocos do ciclo)
const StudyRoomPage = lazy(() => import('@/pages/timer/StudyRoomPage'))
const SessionHistoryPage = lazy(() => import('@/pages/timer/SessionHistoryPage'))
const SettingsPage = lazy(() => import('@/pages/settings/SettingsPage'))

function RequireAuth({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const location = useLocation()
  if (auth.loading) return <Spinner label="Verificando sessão…" className="min-h-screen" />
  if (auth.mode === 'supabase' && auth.recovering) return <Navigate to="/redefinir-senha" replace />
  if (!auth.user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <>{children}</>
}

/** Endereços antigos continuam funcionando: redireciona mantendo os parâmetros (ex.: /cronometro?bloco=…). */
function Redirect({ to }: { to: string }) {
  const { search } = useLocation()
  return <Navigate to={to + search} replace />
}

export function App() {
  const [client] = useState(makeQueryClient)
  return (
    <AuthProvider>
      <DataProvider client={client}>
        <ToastProvider>
          <ConfirmProvider>
            <BrowserRouter>
              <Suspense fallback={<Spinner className="min-h-screen" />}>
                <Routes>
                  <Route path="/inicio" element={<Navigate to="/login" replace />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/cadastro" element={<SignUpPage />} />
                  <Route path="/recuperar-senha" element={<ForgotPasswordPage />} />
                  <Route path="/redefinir-senha" element={<ResetPasswordPage />} />
                  <Route
                    element={
                      <RequireAuth>
                        <AppShell />
                      </RequireAuth>
                    }
                  >
                    {/* Planejamento */}
                    <Route index element={<BacenPage />} />
                    <Route path="bacen/:section" element={<BacenPage />} />
                    <Route path="cronograma" element={<PlanningPage />} />
                    <Route path="revisoes" element={<ReviewsPage />} />
                    <Route path="ciclos" element={<CyclePage />} />
                    <Route path="calendario" element={<Navigate to="/cronograma" replace />} />
                    <Route path="espaco" element={<Navigate to="/" replace />} />

                    {/* Matérias e flashcards */}
                    <Route path="materias" element={<SubjectsPage />} />
                    <Route path="materias/:id" element={<SubjectDetailPage />} />
                    <Route path="flashcards" element={<DecksPage />} />
                    <Route path="flashcards/revisar" element={<StudyCardsPage />} />
                    <Route path="flashcards/:id" element={<DeckDetailPage />} />

                    {/* Sala de estudos */}
                    <Route path="sala" element={<StudyRoomPage />} />
                    <Route path="sala/historico" element={<SessionHistoryPage />} />
                    <Route path="cronometro" element={<Redirect to="/sala" />} />

                    <Route path="configuracoes" element={<SettingsPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Route>
                </Routes>
              </Suspense>
            </BrowserRouter>
          </ConfirmProvider>
        </ToastProvider>
      </DataProvider>
    </AuthProvider>
  )
}
