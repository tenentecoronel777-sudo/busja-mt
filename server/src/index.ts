import { createApp } from './app.js'
import { config } from './config.js'

const app = createApp()

const server = app.listen(config.port, config.host, () => {
  console.log(`BusJá v${config.version} em http://${config.host}:${config.port}`)
})

let closing = false

function shutdown(signal: NodeJS.Signals): void {
  if (closing) return
  closing = true
  console.log(`[busja] ${signal} recebido, encerrando...`)
  const force = setTimeout(() => process.exit(1), 8_000)
  force.unref()
  server.close(() => {
    clearTimeout(force)
    process.exit(0)
  })
}

process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
