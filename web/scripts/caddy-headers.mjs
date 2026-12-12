// Печатает security-headers.json в виде директивы `header` для Caddy (deploy/web.Dockerfile):
// источник заголовков статики один — и для `vite preview` (e2e), и для сервера.
import { readFileSync } from 'node:fs'

const headers = JSON.parse(
  readFileSync(new URL('../security-headers.json', import.meta.url), 'utf8'),
)

const lines = Object.entries(headers).map(([name, value]) => {
  // Обратные кавычки — строка Caddyfile без экранирования; в заголовке их быть не может.
  if (/[`\r\n]/.test(value)) throw new Error(`${name}: недопустимый символ в значении`)
  return `\t${name} \`${value}\``
})

console.log(`header {\n${lines.join('\n')}\n}`)
