import type * as React from 'react'
import { Tooltip } from '@/components/ui/overlays'
import { permissionHint, type Permission } from '@/lib/permissions'
import { useWorkspace } from '@/app/session'

/**
 * Disables (never hides) a control the current role can't use and explains why in a tooltip.
 * Pass `children` as a render function receiving `disabled`.
 */
export function Guarded({ permission, children, className }: { permission: Permission; children: (disabled: boolean) => React.ReactElement; className?: string }) {
  const { can } = useWorkspace()
  const allowed = can(permission)
  if (allowed) return children(false)
  return (
    <Tooltip content={permissionHint(permission)}>
      <span tabIndex={0} className={className ?? 'inline-flex cursor-not-allowed rounded-[10px] focus-visible:outline-2 focus-visible:outline-ring'}>
        {children(true)}
      </span>
    </Tooltip>
  )
}
