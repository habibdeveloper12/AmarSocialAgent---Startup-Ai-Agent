import { AuditLogCard } from './AuditLogCard'
import { SessionsCard } from './SessionsCard'
import { TwoFactorCard } from './TwoFactorCard'

export function Security() {
  return (
    <div className="space-y-6">
      <TwoFactorCard />
      <SessionsCard />
      <AuditLogCard />
    </div>
  )
}
