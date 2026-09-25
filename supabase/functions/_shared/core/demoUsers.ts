import { TEAM } from './content.ts'
import type { Role } from './types.ts'

export const DEMO_PASSWORD = 'Demo1234!'

export const DEMO_USERS: { email: string; name: string; title: string; role: Role; id: string }[] = TEAM.map((t, i) => ({
  email: ['owner', 'admin', 'manager', 'agent', 'agent2', 'viewer'][i] + '@amarsocialchat.demo',
  name: t.name,
  title: t.title,
  role: t.role,
  id: `00000000-0000-4000-a000-00000000000${i + 1}`,
}))

