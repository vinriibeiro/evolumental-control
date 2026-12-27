import { Suspense, lazy, useState, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth'
import { DataProvider, makeQueryClient } from './data'
import { AppShell } from './AppShell'
import { ConfirmProvider, Spinner, ToastProvider } from '@/components/ui/feedback'
import { ForgotPasswordPage, LoginPage, ResetPasswordPage, SignUpPage } from '@/pages/auth/AuthPages'

// Plano BACEN (ciclo de 26h, edital, rodízio G1–G4, erros, provas, simulados, redação)
const PainelPage = lazy(() => import('@/features/bx/Painel'))
const FocoPage = lazy(() => import('@/features/bx/Foco'))
const CicloPage = lazy(() => import('@/features/bx/Ciclo'))
const EditalPage = lazy(() => import('@/features/bx/Edital'))
const QuestoesPage = lazy(() => import('@/features/bx/Questoes'))
const ErrosPage = lazy(() => import('@/features/bx/Erros'))
const ProvasPage = lazy(() => import('@/features/bx/Provas'))
const SimuladosPage = lazy(() => import('@/features/bx/Simulados'))
const RedacaoPage = lazy(() => import('@/features/bx/Redacao'))
const DiarioPage = lazy(() => import('@/features/bx/Diario'))
const VideosPage = lazy(() => import('@/features/bx/Videos'))
const AjustesPage = lazy(() => import('@/features/bx/Ajustes'))
// Ferramentas gerais (planejamento, revisões, flashcards, sala de estudos)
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
                    {/* Plano BACEN */}
                    <Route index element={<PainelPage />} />
                    <Route path="foco" element={<FocoPage />} />
                    <Route path="ciclo" element={<CicloPage />} />
                    <Route path="edital" element={<EditalPage />} />
                    <Route path="questoes" element={<QuestoesPage />} />
                    <Route path="erros" element={<ErrosPage />} />
                    <Route path="provas" element={<ProvasPage />} />
                    <Route path="simulados" element={<SimuladosPage />} />
                    <Route path="redacao" element={<RedacaoPage />} />
                    <Route path="diario" element={<DiarioPage />} />
                    <Route path="videos" element={<VideosPage />} />
                    <Route path="ajustes" element={<AjustesPage />} />
                    <Route path="bacen" element={<Navigate to="/" replace />} />
                    <Route path="bacen/erros" element={<Navigate to="/erros" replace />} />
                    <Route path="bacen/acervo" element={<Navigate to="/edital" replace />} />
                    <Route path="bacen/:section" element={<Navigate to="/" replace />} />

                    {/* Ferramentas */}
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
                    <Route path="cronometro" element={<Redirect to="/foco" />} />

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
