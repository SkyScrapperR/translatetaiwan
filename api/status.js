import { providers } from './_lib/ai.js'
import { json } from './_lib/guard.js'

export function GET(request) {
  return json({ ai: providers(request).length > 0, pin: !!process.env.APP_PIN })
}
