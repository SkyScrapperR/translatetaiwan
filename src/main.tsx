import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { Pengaman } from './components/Pengaman'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Pengaman>
      <App />
    </Pengaman>
  </StrictMode>,
)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
    // Setelah halaman ini stabil, simpanan versi lama boleh dibuang.
    setTimeout(() => navigator.serviceWorker.controller?.postMessage({ t: 'rapikan', utama: new URL(import.meta.url).pathname }), 15_000)
  })
}
// Minta browser tidak menghapus simpanan saat memori HP menipis.
navigator.storage?.persist?.().catch(() => {})
