import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (file) => readFileSync(join(root, file), 'utf8')

/* ---------- 1. Cliques na lista no PC funcionam ---------- */

test('selectLine é chamado ao clicar em uma linha da lista no PC', () => {
  const js = read('public/app.js')
  assert.match(js, /data-line-id.*addEventListener|addEventListener.*data-line-id/)
  assert.match(js, /selectLine\(state\.lines\.find\(\(l\) => l\.id === el\.dataset\.lineId\)\)/)
})

test('não há elemento invisível sobrepondo a lista ou o mapa no desktop que bloqueie cliques', () => {
  const css = read('public/styles.css')
  const desktopSection = css.slice(css.indexOf('@media (min-width: 901px)'), css.indexOf('@media (max-width: 430px)'))
  assert.ok(!desktopSection.includes('pointer-events: none'), 'desktop não deve ter pointer-events: none sobre lista/mapa')
})

test('sidebar desktop não possui z-index alto que cubra o mapa', () => {
  const css = read('public/styles.css')
  const desktopSection = css.slice(css.indexOf('@media (min-width: 901px)'), css.indexOf('@media (max-width: 430px)'))
  assert.ok(!desktopSection.includes('z-index: 30'), 'sidebar desktop não deve ter z-index alto')
})

/* ---------- 2. Rota com duas cores (ida e volta) ---------- */

test('cada trajeto da rota recebe cor baseada no sentido (headsign)', () => {
  const js = read('public/app.js')
  const fn = js.slice(js.indexOf('async function selectLine'), js.indexOf('async function selectStop'))
  assert.match(fn, /headsign|sentido|ida|volta/)
})

test('não há mais cor única para toda a rota', () => {
  const js = read('public/app.js')
  const fn = js.slice(js.indexOf('async function selectLine'), js.indexOf('async function selectStop'))
  assert.ok(!fn.includes('color: lineColor'), 'não deve mais usar uma cor única para toda a rota')
})

test('existe função para cor por sentido da rota', () => {
  const js = read('public/app.js')
  assert.match(js, /cor.*sentido|sentidoCor|routeColorFor|corDaRota/)
})
