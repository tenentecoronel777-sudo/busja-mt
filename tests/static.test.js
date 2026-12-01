import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { resolveStaticPath } from '../src/static.js'

const publicDir = path.resolve('public')

test('resolveStaticPath serve arquivos dentro de public', () => {
  const result = resolveStaticPath(publicDir, '/app.js')
  assert.equal(result.ok, true)
  assert.equal(result.target, path.join(publicDir, 'app.js'))
  const root = resolveStaticPath(publicDir, '/')
  assert.equal(root.ok, true)
  assert.equal(root.target, path.join(publicDir, 'index.html'))
})

test('resolveStaticPath rejeita URI malformada sem lançar', () => {
  const result = resolveStaticPath(publicDir, '/%ZZ')
  assert.equal(result.ok, false)
  assert.equal(result.status, 400)
})

test('resolveStaticPath bloqueia path traversal', () => {
  const result = resolveStaticPath(publicDir, '/../segredo.txt')
  assert.equal(result.ok, false)
  assert.equal(result.status, 403)
  const encoded = resolveStaticPath(publicDir, '/%2e%2e/segredo.txt')
  assert.equal(encoded.ok, false)
})
