// Demo-mode store must enforce the same isolation and role rules as Postgres RLS.
import { beforeAll, describe, expect, it } from 'vitest'
import { f } from '@shared/db.ts'
import { DEMO_USERS } from '@shared/demoUsers.ts'
import { WORKSPACE_IDS, generateSeed } from '@shared/seed.ts'
import { MemoryStore } from './memoryDb'

const owner = DEMO_USERS.find((u) => u.role === 'owner')!
const viewer = DEMO_USERS.find((u) => u.role === 'viewer')!
const agent = DEMO_USERS.find((u) => u.role === 'agent')!

describe('MemoryStore RLS emulation', () => {
  let store: MemoryStore
  beforeAll(() => {
    store = new MemoryStore(generateSeed(new Date('2026-09-25T00:00:00Z')))
    // A stranger with a membership only in the solar workspace
    store.data.workspace_members.push({ id: 'm-x', created_at: '', workspace_id: WORKSPACE_IDS.solar, user_id: 'stranger', role: 'admin', status: 'active', team_ids: [], last_active_at: null })
  })

  it('only returns rows from workspaces the user belongs to', async () => {
    const db = store.asUser('stranger')
    const convs = await db.list('conversations')
    expect(convs.length).toBeGreaterThan(0)
    expect(convs.every((c) => c.workspace_id === WORKSPACE_IDS.solar)).toBe(true)
    expect(await db.list('conversations', { filters: [f.eq('workspace_id', WORKSPACE_IDS.dental)] })).toHaveLength(0)
  })

  it('blocks viewers from writing', async () => {
    const db = store.asUser(viewer.id)
    const [c] = await db.list('contacts', { limit: 1 })
    await expect(db.update('contacts', c.id, { name: 'Changed' })).rejects.toThrow(/Permission denied/)
  })

  it('lets agents work conversations but not configure channels', async () => {
    const db = store.asUser(agent.id)
    const [conv] = await db.list('conversations', { filters: [f.eq('workspace_id', WORKSPACE_IDS.dental)], limit: 1 })
    await expect(db.update('conversations', conv.id, { priority: 'high' })).resolves.toMatchObject({ priority: 'high' })
    const [ch] = await db.list('channels', { filters: [f.eq('workspace_id', WORKSPACE_IDS.dental)], limit: 1 })
    await expect(db.update('channels', ch.id, { name: 'x' })).rejects.toThrow(/Admin or higher/)
  })

  it('treats billing tables as server-managed', async () => {
    const db = store.asUser(owner.id)
    const [sub] = await db.list('subscriptions', { filters: [f.eq('workspace_id', WORKSPACE_IDS.dental)] })
    await expect(db.update('subscriptions', sub.id, { plan: 'agency' })).rejects.toThrow(/managed by the server/)
  })

  it('emits change events for realtime', async () => {
    const events: string[] = []
    const off = store.on((e) => events.push(`${e.type}:${e.table}`))
    const db = store.asUser(owner.id)
    await db.insert('notes', { workspace_id: WORKSPACE_IDS.dental, contact_id: store.data.contacts[0].id, body: 'hi', author_id: owner.id })
    await new Promise((r) => setTimeout(r, 5))
    off()
    expect(events).toContain('INSERT:notes')
  })
})
