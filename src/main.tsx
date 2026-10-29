import { StrictMode, useLayoutEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/app'
import { AppPopupProvider } from './components/app-popup'

function AppRoot() {
  useLayoutEffect(() => { window.dispatchEvent(new Event('app-ready')) }, [])
  return <AppPopupProvider><App /></AppPopupProvider>
}

createRoot(document.getElementById('root')!, {
  onUncaughtError(error, errorInfo) {
    console.error('The app could not render.', error, errorInfo.componentStack)
    window.dispatchEvent(new Event('app-error'))
  },
}).render(
  <StrictMode>
    <AppRoot />
  </StrictMode>,
)
