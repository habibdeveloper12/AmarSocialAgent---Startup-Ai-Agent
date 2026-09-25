import { motion } from 'framer-motion'
import { Bot, CalendarClock, DollarSign, Inbox, MessageCircle, Phone, Timer, UserPlus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { KpiCard } from '@/components/common'
import { fmt } from '@/lib/utils'
import type { DashboardData } from './useDashboardData'

function formatMinutes(min: number | null) {
  if (min == null) return '—'
  if (min < 1) return `${Math.max(1, Math.round(min * 60))}s`
  if (min < 60) return `${Math.round(min)}m`
  const h = Math.floor(min / 60)
  return `${h}h ${Math.round(min % 60)}m`
}

export function KpiGrid({ kpis, currency }: { kpis: DashboardData['kpis']; currency: string }) {
  const navigate = useNavigate()
  const loading = !kpis
  const k = kpis
  const cards = [
    { label: 'New messages', icon: MessageCircle, value: fmt.number(k?.newMessages ?? 0), delta: k?.newMessagesDelta, deltaLabel: 'vs previous 24h', hint: 'Inbound, last 24 hours', to: '/inbox' },
    { label: 'Unanswered', icon: Inbox, value: fmt.number(k?.unanswered ?? 0), hint: k ? `${k.needsHuman} waiting on a human` : '', to: '/inbox?filter=unanswered' },
    { label: 'Avg. response time', icon: Timer, value: formatMinutes(k?.responseMinutes ?? null), delta: k?.responseDelta, deltaLabel: 'vs previous 7 days', invertDelta: true, hint: 'Last 7 days', to: '/analytics' },
    { label: 'Scheduled posts', icon: CalendarClock, value: fmt.number(k?.scheduled ?? 0), hint: k?.nextPost ? `Next ${fmt.relative(k.nextPost)}` : 'Nothing queued', to: '/publisher?status=scheduled' },
    { label: 'AI-handled chats', icon: Bot, value: fmt.number(k?.aiHandled ?? 0), delta: k?.aiHandledDelta, deltaLabel: 'vs previous 7 days', hint: 'Last 7 days', to: '/ai-agents' },
    { label: 'Calls today', icon: Phone, value: fmt.number(k?.callsToday ?? 0), delta: k?.callsDelta, deltaLabel: 'vs yesterday', hint: 'No calls yesterday', to: '/voice/calls' },
    { label: 'Ad spend today', icon: DollarSign, value: fmt.currency(k?.spendToday ?? 0, currency, (k?.spendToday ?? 0) >= 1000 ? 0 : 2), delta: k?.spendDelta, deltaLabel: 'vs yesterday', hint: 'Across all ad accounts', to: '/ads' },
    { label: 'Leads this week', icon: UserPlus, value: fmt.number(k?.leadsWeek ?? 0), delta: k?.leadsDelta, deltaLabel: 'vs previous 7 days', hint: 'Forms and ad leads', to: '/contacts' },
  ]
  return (
    <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
      {cards.map((c, i) => (
        <motion.div key={c.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.035, duration: 0.3 }}>
          <KpiCard
            label={c.label}
            icon={c.icon}
            value={c.value}
            delta={c.delta ?? null}
            deltaLabel={c.deltaLabel}
            invertDelta={c.invertDelta}
            hint={c.hint}
            loading={loading}
            onClick={() => navigate(c.to)}
          />
        </motion.div>
      ))}
    </div>
  )
}
