// Error monitoring (Sentry). Only active when VITE_SENTRY_DSN is set, so demo/local runs send nothing.
import * as Sentry from '@sentry/react'

const DSN = import.meta.env.VITE_SENTRY_DSN as string | undefined

export function initMonitoring() {
  if (!DSN) return
  Sentry.init({
    dsn: DSN,
    environment: import.meta.env.VITE_APP_ENV ?? (import.meta.env.PROD ? 'production' : 'development'),
    // Errors only: no performance tracing or session replay, to stay well inside the free plan.
    tracesSampleRate: 0,
    ignoreErrors: ['ResizeObserver loop', 'Failed to fetch dynamically imported module'],
  })
}

/** Tags errors with the signed-in user's id (never their email) and workspace. */
export function setMonitoringUser(userId: string | null, workspaceId?: string | null) {
  if (!DSN) return
  Sentry.setUser(userId ? { id: userId } : null)
  Sentry.setTag('workspace_id', workspaceId ?? 'none')
}

export const MonitoringBoundary = Sentry.ErrorBoundary
