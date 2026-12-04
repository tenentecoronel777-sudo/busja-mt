import { createApp } from './app.js'
import { config } from './config.js'

const app = createApp()

const server = app.listen(config.port, config.host, () => {
  console.log(`BusJá v${config.version} em http://${config.host}:${config.port}`)
})

const shutdown = (signal: string) => {
  console.log(`[busja] ${signal} recebido, encerrando...`)
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(1), 8_000).unref()
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
