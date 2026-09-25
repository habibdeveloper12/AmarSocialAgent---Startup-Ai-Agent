import { useWorkspace } from '@/app/session'
import { permissionHint } from '@/lib/permissions'
import { MembersCard } from './MembersCard'
import { RolesMatrix } from './RolesMatrix'
import { TeamsCard } from './TeamsCard'

export function TeamSettings() {
  const { can } = useWorkspace()
  return (
    <div className="space-y-6">
      {!can('team.manage') && (
        <p className="rounded-xl border border-border bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
          You can view the team. {permissionHint('team.manage')} to invite members or change roles.
        </p>
      )}
      <MembersCard />
      <TeamsCard />
      <RolesMatrix />
    </div>
  )
}
