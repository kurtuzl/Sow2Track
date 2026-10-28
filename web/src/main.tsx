import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'sonner'
import App from './App.tsx'
import { FirebaseConfigGate } from './components/FirebaseConfigGate.tsx'
import { AuthProvider } from './context/AuthProvider.tsx'
import { LanguageProvider } from './context/LanguageProvider.tsx'
import { SessionTransitions } from './components/SessionTransitions.tsx'
import './index.css'

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Root element #root was not found in index.html')
}

createRoot(rootElement).render(
  <StrictMode>
    <BrowserRouter>
      <FirebaseConfigGate>
        <AuthProvider>
          <LanguageProvider>
            <App />
            <SessionTransitions />
            <Toaster
              richColors
              position="top-right"
              closeButton
              // Undo / action buttons: green outline (matches the message).
              toastOptions={{
                classNames: {
                  actionButton: '!border !border-emerald-600 !bg-white !font-semibold !text-emerald-700 hover:!bg-emerald-50',
                },
              }}
            />
          </LanguageProvider>
        </AuthProvider>
      </FirebaseConfigGate>
    </BrowserRouter>
  </StrictMode>,
)
