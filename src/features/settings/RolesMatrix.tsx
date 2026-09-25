import { Check, Minus } from 'lucide-react'
import { ROLE_RANK } from '@shared/rls.ts'
import { PERMISSIONS, ROLES, type Permission } from '@/lib/permissions'
import { cn } from '@/lib/utils'
import { SectionCard } from './shared'

const GROUPS: Record<string, string> = {
  inbox: 'Inbox', comments: 'Comments', publisher: 'Publisher', contacts: 'Contacts', ai: 'AI agents', voice: 'Voice', ads: 'Ads',
  channels: 'Channels', integrations: 'Integrations', analytics: 'Analytics', settings: 'Settings', team: 'Team', billing: 'Billing', whitelabel: 'Agency', simulate: 'Demo',
}

export function RolesMatrix() {
  const entries = Object.entries(PERMISSIONS) as [Permission, (typeof PERMISSIONS)[Permission]][]
  return (
    <SectionCard title="Roles & permissions" description="What each role can do. Roles are cumulative — higher roles include everything below them." bodyClassName="px-0 pb-0">
      <div className="overflow-x-auto border-t border-border/70">
        <table className="w-full min-w-[680px] text-sm">
          <caption className="sr-only">Permissions by role</caption>
          <thead>
            <tr className="text-left">
              <th scope="col" className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Permission</th>
              {ROLES.map((r) => (
                <th key={r.value} scope="col" className="px-3 py-3 text-center" title={r.description}>
                  <span className="text-[13px] font-semibold">{r.label}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {entries.map(([key, p]) => (
              <tr key={key} className="hover:bg-muted/40">
                <th scope="row" className="px-5 py-2.5 text-left font-normal">
                  <span className="mr-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{GROUPS[key.split('.')[0]] ?? key.split('.')[0]}</span>
                  {p.label}
                </th>
                {ROLES.map((r) => {
                  const ok = ROLE_RANK[r.value] >= ROLE_RANK[p.min]
                  return (
                    <td key={r.value} className="px-3 py-2.5 text-center">
                      <span className={cn('inline-flex size-6 items-center justify-center rounded-full', ok ? 'bg-success-soft text-[#1f6e4a] dark:text-[#7fd8ad]' : 'text-muted-foreground')}>
                        {ok ? <Check className="size-3.5" strokeWidth={3} aria-label="Allowed" /> : <Minus className="size-3.5" aria-label="Not allowed" />}
                      </span>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SectionCard>
  )
}
