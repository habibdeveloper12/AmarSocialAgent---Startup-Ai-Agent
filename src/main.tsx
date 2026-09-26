import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { Toaster } from 'sonner'
import { PageLoader } from '@/app/shell/AppLayout'
import { BackendGate, SessionProvider } from '@/app/session'
import { ThemeProvider, useTheme } from '@/app/theme'
import { router } from '@/app/router'
import { TooltipProvider } from '@/components/ui/overlays'
import { initMonitoring } from '@/lib/monitoring'
import './index.css'

initMonitoring()

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 } },
})

function ThemedToaster() {
  const { resolved } = useTheme()
  return (
    <Toaster
      theme={resolved}
      position="bottom-right"
      closeButton
      toastOptions={{ classNames: { toast: 'glass !rounded-xl !border-border/60 !shadow-lift !font-sans', actionButton: '!bg-primary !text-dark !font-semibold' } }}
    />
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <BackendGate fallback={<PageLoader />}>
            {(backend) => (
              <SessionProvider backend={backend}>
                <RouterProvider router={router} />
              </SessionProvider>
            )}
          </BackendGate>
          <ThemedToaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
)
