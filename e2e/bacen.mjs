// Plano BACEN (Perfil 3: Inteligência de Dados) de ponta a ponta no modo local:
// ativa o plano, usa o rodízio do Edital, o modo foco, o caderno de erros, provas PT + RLM e ajustes.
// Requer `npx vite --port 5186` em outro terminal.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'

const base = process.env.BASE_URL || 'http://127.0.0.1:5186'
mkdirSync('e2e/screens', { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(15000)
const button = (name) => page.getByRole('button', { name, exact: true })
const shot = (name) => page.screenshot({ path: 'e2e/screens/bacen-' + name + '.png', fullPage: true })
try {
  await page.goto(base)
  await button('Ativar meu plano').click()
  await page.getByText('Próximo bloco do ciclo').waitFor()
  await page.getByText('Prova em 11/04/2027').waitFor()
  await page.getByText('Matérias 0 + Port 12 + RLM 0 · 6 acertos').waitFor()
  assert.match(await page.locator('main').innerText(), /2 · Fundamentos, Arquitetura, Modelagem e Bancos de Dados/)
  await shot('painel')

  // Edital: marcar teoria dos 2 primeiros PDFs de Bancos de Dados libera G1 e G2
  await page.goto(base + '/edital#dados')
  const row = (title) => page.locator('tr').filter({ hasText: title })
  await row('Conceitos de dado').getByRole('checkbox').click()
  await row('Arquiteturas e plataformas de dados').getByRole('checkbox').click()
  await page.waitForFunction(() => document.querySelectorAll('.bx-cell[data-state="open"]').length >= 3)
  await row('Arquiteturas e plataformas de dados').getByRole('button', { name: 'G1', exact: true }).click()
  await page.locator('input[aria-label^="G1 de Arquiteturas"]').fill('12/15')
  await page.keyboard.press('Enter')
  await row('Arquiteturas e plataformas de dados').getByRole('button', { name: '12/15', exact: true }).waitFor()
  await shot('edital')

  // Modo foco: cronômetro → finalizar → salvar
  await page.goto(base + '/foco?bloco=4')
  await page.getByRole('button', { name: 'Cronômetro', exact: true }).click()
  await button('Iniciar').click()
  await page.getByText('Focando').waitFor()
  await page.waitForTimeout(2200)
  await button('Pausar').click()
  await page.getByText('Pausado').waitFor()
  await shot('foco')
  await button('Finalizar e salvar').click()
  await page.getByText('Finalizar e salvar').first().waitFor()
  await page.getByPlaceholder('Ex.: parei na página 27').fill('Teste do modo foco RLM')
  await button('Salvar sessão').click()
  await button('Iniciar').waitFor()
  await page.goto(base + '/diario')
  await button('Sessões do cronômetro').click()
  await page.getByText('Teste do modo foco RLM').waitFor()

  // Caderno de erros
  await page.goto(base + '/erros')
  await button('Anotar erro').click()
  await page.getByPlaceholder('Ex.: crase antes de pronome').fill('Crase antes de verbo')
  await page.getByPlaceholder("Ex.: Não há crase antes de verbo. 'A partir de' nunca tem crase.").fill('Nunca há crase antes de verbo.')
  await button('Salvar').click()
  await page.getByRole('heading', { name: 'Crase antes de verbo' }).waitFor()
  await shot('erros')

  // Provas FGV: Português e RLM (50 cada)
  await page.goto(base + '/provas')
  await page.getByRole('button', { name: 'TJ-RJ 2026 - Analista de Sistemas' }).click()
  await page.getByLabel('Acertos (de 20)').fill('15')
  await button('Salvar').click()
  await page.getByText('15/20', { exact: true }).waitFor()
  await page.getByRole('button', { name: /RLM/ }).click()
  await page.getByRole('button', { name: 'DATAPREV 2026 - Inteligência da Informação' }).click()
  await page.getByLabel('Acertos (de 5)').fill('4')
  await button('Salvar').click()
  await page.getByText('4/5', { exact: true }).waitFor()

  // Ajustes
  await page.goto(base + '/ajustes')
  await page.getByLabel('Meta de horas por semana').fill('28')
  await button('Salvar ajustes').click()
  await page.getByText('Ajustes salvos.').waitFor()

  // Painel depois de tudo e celular sem rolagem lateral
  await page.goto(base + '/')
  await page.getByText('meta 28h', { exact: false }).waitFor()
  for (const path of ['/', '/foco', '/ciclo', '/edital', '/erros', '/provas', '/provas?materia=rlm', '/diario']) {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(base + path)
    await page.waitForTimeout(600)
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'rolagem lateral em ' + path)
  }
  await page.goto(base + '/')
  await page.waitForTimeout(800)
  await shot('celular')
  assert.deepEqual(errors, [])
  console.log('BACEN e2e OK')
} catch (e) {
  await shot('falha').catch(() => {})
  console.error(e)
  console.error('erros da página:', errors)
  process.exitCode = 1
} finally {
  await browser.close()
}
