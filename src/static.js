import path from 'node:path'

/** Resolve um caminho de URL para arquivo dentro de publicDir, com segurança. */
export function resolveStaticPath(publicDir, pathname) {
  let clean
  try {
    clean = decodeURIComponent(pathname === '/' ? '/index.html' : pathname)
  } catch {
    return { ok: false, status: 400, error: 'URI inválida.' }
  }

  const target = path.resolve(publicDir, `.${clean}`)
  const rel = path.relative(publicDir, target)
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return { ok: false, status: 403, error: 'Acesso negado.' }
  }
  return { ok: true, target }
}
