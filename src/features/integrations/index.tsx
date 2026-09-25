// Integrations module: /integrations (apps directory), /integrations/webhooks, /integrations/api-keys.

import { ShieldAlert } from 'lucide-react'
import type * as React from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { PageHeader } from '@/components/common'
import { UnderlineTabs } from '@/components/ui/form-controls'
import { useList } from '@/data/hooks'
import { useWorkspace } from '@/app/session'
import { permissionHint } from '@/lib/permissions'
import { ApiKeys } from './ApiKeys'
import { AppsDirectory } from './AppsDirectory'
import { Webhooks } from './Webhooks'

export default function IntegrationsModule() {
  return (
    <Shell>
      <Routes>
        <Route index element={<AppsDirectory />} />
        <Route path="webhooks" element={<Webhooks />} />
        <Route path="api-keys" element={<ApiKeys />} />
        <Route path="*" element={<Navigate to="/integrations" replace />} />
      </Routes>
    </Shell>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  const { can } = useWorkspace()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const hooks = useList('webhooks')
  const keys = useList('api_keys')
  const tabs = [
    { value: '/integrations', label: 'Apps' },
    { value: '/integrations/webhooks', label: 'Webhooks', count: hooks.data?.length },
    { value: '/integrations/api-keys', label: 'API keys', count: keys.data?.filter((k) => !k.revoked).length },
  ]
  const current = tabs.find((t) => t.value === pathname.replace(/\/$/, ''))?.value ?? '/integrations'

  return (
    <>
      <PageHeader
        title="Integrations"
        description="Connect your CRM, calendar, team chat and automation tools, or build your own with webhooks and the REST API."
        actions={
          !can('integrations.manage') ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-2.5 py-1.5 text-xs text-muted-foreground"><ShieldAlert className="size-3.5" /> View only · {permissionHint('integrations.manage')}</span>
          ) : undefined
        }
      />
      <UnderlineTabs className="mb-6" tabs={tabs} value={current} onChange={(v) => navigate(v)} />
      {children}
    </>
  )
}
