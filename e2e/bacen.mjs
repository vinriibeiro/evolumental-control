// Plano BACEN de ponta a ponta no modo local: ativa o plano importando a planilha, usa o rodízio do Edital,
// o modo foco (cronômetro → salvar), o caderno de erros, as provas de português e os ajustes.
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
  // números da planilha em 27/12: 27 questões, 67% de acerto, 2h08 na semana, bloco 3 de Infraestrutura faltando 1h54
  await page.getByText('Matérias 15 + Português 12 · 18 acertos').waitFor()
  assert.match(await page.locator('main').innerText(), /3 · Infraestrutura[\s\S]*faltam 1h54/)
  await shot('painel')

  // Edital: marcar a teoria do PDF 2 libera o G1 dele e o G2 do PDF 1
  await page.goto(base + '/edital#engsw')
  const row = (title) => page.locator('tr').filter({ hasText: title })
  await row('Aula 01 - Scrum').getByRole('checkbox').click()
  await page.waitForFunction(() => document.querySelectorAll('.bx-cell[data-state="open"]').length >= 2)
  await row('Aula 01 - Scrum').getByRole('button', { name: 'G1', exact: true }).click()
  await page.getByLabel('G1 de Aula 01 - Scrum: acertos/total').fill('10/15')
  await page.keyboard.press('Enter')
  await row('Aula 01 - Scrum').getByRole('button', { name: '10/15', exact: true }).waitFor()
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
  await page.getByPlaceholder('Ex.: parei na página 27').fill('Teste do modo foco')
  await button('Salvar sessão').click()
  await button('Iniciar').waitFor()
  await page.goto(base + '/diario')
  await button('Sessões do cronômetro').click()
  await page.getByText('Teste do modo foco').waitFor()

  // Caderno de erros
  await page.goto(base + '/erros')
  await button('Anotar erro').click()
  await page.getByPlaceholder('Ex.: crase antes de pronome').fill('Crase antes de verbo')
  await page.getByPlaceholder("Ex.: Não há crase antes de verbo. 'A partir de' nunca tem crase.").fill('Nunca há crase antes de verbo.')
  await button('Salvar').click()
  await page.getByRole('heading', { name: 'Crase antes de verbo' }).waitFor()
  await shot('erros')

  // Provas de português
  await page.goto(base + '/provas')
  await page.getByRole('button', { name: 'TJ-RJ 2026 - Analista de Sistemas' }).click()
  await page.getByLabel('Acertos (de 20)').fill('15')
  await button('Salvar').click()
  await page.getByText('15/20', { exact: true }).waitFor()

  // Ajustes
  await page.goto(base + '/ajustes')
  await page.getByLabel('Meta de horas por semana').fill('28')
  await button('Salvar ajustes').click()
  await page.getByText('Ajustes salvos.').waitFor()

  // Painel depois de tudo e celular sem rolagem lateral
  await page.goto(base + '/')
  await page.getByText('meta 28h', { exact: false }).waitFor()
  for (const path of ['/', '/foco', '/ciclo', '/edital', '/erros', '/provas', '/diario']) {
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
