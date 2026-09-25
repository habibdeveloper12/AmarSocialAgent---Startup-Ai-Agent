import { motion } from 'framer-motion'
import { CheckCircle2, GitMerge, Mail, Phone, UserRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useWorkspace } from '@/app/session'
import { CardGridSkeleton, EmptyState, PageHeader, StatusBadge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/form-controls'
import { Tooltip } from '@/components/ui/overlays'
import { Badge, Card } from '@/components/ui/primitives'
import { permissionHint } from '@/lib/permissions'
import { fmt } from '@/lib/utils'
import { ContactsNav } from './ContactsNav'
import { REASON_LABEL, findDuplicates, sourceLabel, useContacts, type DupGroup } from './lib'
import { MergeDialog } from './MergeDialog'

export function Duplicates() {
  const { can } = useWorkspace()
  const contacts = useContacts()
  const groups = useMemo(() => findDuplicates(contacts.data ?? []), [contacts.data])
  const [active, setActive] = useState<DupGroup | null>(null)
  const canMerge = can('contacts.delete')

  return (
    <>
      <PageHeader title="Duplicate contacts" description="People who reached you on more than one channel sometimes end up with two profiles. Merge them to keep one complete history." />
      <ContactsNav />
      {contacts.isLoading ? (
        <CardGridSkeleton count={2} className="xl:grid-cols-2" />
      ) : !groups.length ? (
        <Card>
          <EmptyState icon={CheckCircle2} title="No duplicates found" description="We check for contacts sharing an email address, mobile number or name. You’re all tidy." action={<Button asChild variant="outline"><Link to="/contacts">Back to contacts</Link></Button>} />
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {groups.map((g, gi) => (
            <motion.div key={g.key} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: gi * 0.05 }}>
              <Card className="p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {g.reasons.map((r) => (
                      <Badge key={r} variant="warning">{r === 'email' ? <Mail /> : r === 'phone' ? <Phone /> : <UserRound />}{REASON_LABEL[r]}</Badge>
                    ))}
                  </div>
                  <Tooltip content={canMerge ? undefined : permissionHint('contacts.delete')}>
                    <span><Button size="sm" onClick={() => setActive(g)} disabled={!canMerge}><GitMerge /> Review & merge</Button></span>
                  </Tooltip>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {g.contacts.map((c) => (
                    <Link key={c.id} to={`/contacts/${c.id}`} className="rounded-xl border border-border p-3 transition hover:border-muted-foreground/40 hover:bg-muted/40">
                      <div className="flex items-center gap-3">
                        <Avatar name={c.name} size={36} />
                        <div className="min-w-0">
                          <div className="truncate font-semibold">{c.name}</div>
                          <div className="text-xs text-muted-foreground">Created {fmt.date(c.created_at)}</div>
                        </div>
                      </div>
                      <dl className="mt-3 space-y-1 text-xs">
                        <Row label="Email" value={c.email} />
                        <Row label="Phone" value={c.phone} />
                        <Row label="Source" value={sourceLabel(c.source)} />
                        <div className="flex items-center justify-between gap-2"><dt className="text-muted-foreground">Status</dt><dd><StatusBadge status={c.lead_status} /></dd></div>
                        <Row label="Score" value={String(c.lead_score)} />
                      </dl>
                    </Link>
                  ))}
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
      {active && <MergeDialog contacts={active.contacts} open={!!active} onOpenChange={(o) => !o && setActive(null)} />}
    </>
  )
}

function Row({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="truncate font-medium">{value || '—'}</dd>
    </div>
  )
}
