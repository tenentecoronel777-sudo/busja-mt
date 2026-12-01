import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (file) => readFileSync(join(root, file), 'utf8')

test('mobile layout has a map/list switcher in the document', () => {
  const html = read('public/index.html')
  assert.match(html, /<nav class="mobile-nav"/)
  assert.match(html, /id="viewMap"/)
  assert.match(html, /id="viewList"/)
  assert.match(html, /id="viewDonate"/)
})

test('mobile stylesheet keeps the map full-bleed and slides the list in', () => {
  const css = read('public/styles.css')
  assert.match(css, /@media \(max-width: 900px\)/)
  assert.match(css, /\.mobile-nav \{ display: flex/)
  assert.match(css, /body\.view-list \.sidebar/)
  assert.match(css, /\.map-area \{ position: absolute; inset: 0; z-index: 1/)
})

test('small phones hide non-essential actions and fit the legend', () => {
  const css = read('public/styles.css')
  assert.match(css, /\.legend \{ display: grid; grid-template-columns: 1fr 1fr/)
  assert.match(css, /@media \(max-width: 430px\)/)
  assert.match(css, /#themeBtn \{ display: none; \}/)
  assert.match(css, /\.alert-toggle span:nth-child\(2\) \{ display: none; \}/)
})

test('selection from the list switches the phone view to the map', () => {
  const js = read('public/app.js')
  assert.match(js, /function setMobileView/)
  assert.match(js, /async function selectLine\(line\)[\s\S]*?setMobileView\('map'\)/)
  assert.match(js, /async function selectStop\(stop\)[\s\S]*?setMobileView\('map'\)/)
})

test('donation shortcut opens the PIX card from the phone navigation', () => {
  const js = read('public/app.js')
  assert.match(js, /#viewDonate.*addEventListener\('click'/)
  assert.match(js, /scrollIntoView/)
})
