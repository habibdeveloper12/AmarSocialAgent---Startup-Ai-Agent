import { BlogPage } from './BlogPage'
// Publisher module: /publisher (calendar), /publisher/list, /publisher/media, /publisher/compose[/:postId].
// Aliases: /publisher/new → compose, /publisher/:postId/edit → compose/:postId, /publisher?compose=1 → compose.
// Any view accepts ?post=<id> to open the post detail sheet.

import { Plus, Timer } from 'lucide-react'
import type * as React from 'react'
import { useCallback } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useWorkspace } from '@/app/session'
import { PageHeader } from '@/components/common'
import { Button } from '@/components/ui/button'
import { UnderlineTabs } from '@/components/ui/form-controls'
import { Tooltip } from '@/components/ui/overlays'
import { permissionHint } from '@/lib/permissions'
import { usePostActions, type PostActions } from './actions'
import { CalendarPage } from './CalendarPage'
import { ComposerPage } from './Composer'
import { usePublisherData, type PublisherData } from './lib'
import { ListPage } from './ListPage'
import { MediaLibraryPage } from './MediaLibraryPage'
import { PostDetailSheet } from './PostDetailSheet'

export default function PublisherModule() {
  const data = usePublisherData()
  const actions = usePostActions()
  return (
    <Routes>
      <Route index element={<CalendarRoute data={data} actions={actions} />} />
      <Route path="list" element={<Shell data={data} actions={actions}>{(open) => <ListPage data={data} actions={actions} openPost={open} />}</Shell>} />
      <Route path="blog" element={<Shell data={data} actions={actions}>{() => <BlogPage />}</Shell>} />
      <Route path="media" element={<Shell data={data} actions={actions}>{() => <MediaLibraryPage data={data} />}</Shell>} />
      <Route path="compose" element={<Shell data={data} actions={actions} composer>{() => <ComposerPage data={data} actions={actions} />}</Shell>} />
      <Route path="compose/:postId" element={<Shell data={data} actions={actions} composer>{() => <ComposerPage data={data} actions={actions} />}</Shell>} />
      <Route path="new" element={<Redirect to="/publisher/compose" />} />
      <Route path=":postId/edit" element={<EditAlias />} />
      <Route path="*" element={<Navigate to="/publisher" replace />} />
    </Routes>
  )
}

/** Keeps the query string (e.g. ?date=2026-10-02) when redirecting an alias. */
function Redirect({ to }: { to: string }) {
  const { search } = useLocation()
  return <Navigate to={`${to}${search}`} replace />
}

function EditAlias() {
  const { postId } = useParams()
  return <Redirect to={`/publisher/compose/${postId}`} />
}

/** Dashboard deep links: ?compose=1 opens the composer; failed / approval filters land on the list view. */
function CalendarRoute({ data, actions }: { data: PublisherData; actions: PostActions }) {
  const [params] = useSearchParams()
  if (params.get('compose')) {
    const next = new URLSearchParams(params)
    next.delete('compose')
    const qs = next.toString()
    return <Navigate to={`/publisher/compose${qs ? `?${qs}` : ''}`} replace />
  }
  const status = params.get('status')
  if (status === 'failed' || status === 'pending_approval') return <Navigate to={`/publisher/list?${params.toString()}`} replace />
  return <Shell data={data} actions={actions}>{(open) => <CalendarPage data={data} actions={actions} openPost={open} />}</Shell>
}

const TABS = ['/publisher', '/publisher/list', '/publisher/blog', '/publisher/media'] as const

function Shell({ data, actions, composer, children }: { data: PublisherData; actions: PostActions; composer?: boolean; children: (openPost: (id: string) => void) => React.ReactNode }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [params, setParams] = useSearchParams()
  const { can } = useWorkspace()
  const canDraft = can('publisher.draft')
  const canApprove = can('publisher.approve')
  const postId = params.get('post')

  const openPost = useCallback((id: string) => {
    setParams((p) => {
      const next = new URLSearchParams(p)
      next.set('post', id)
      return next
    })
  }, [setParams])
  const closePost = () => setParams((p) => {
    const next = new URLSearchParams(p)
    next.delete('post')
    return next
  }, { replace: true })

  const current = TABS.find((t) => t === pathname.replace(/\/$/, '')) ?? '/publisher'
  const pending = data.posts.filter((p) => p.status === 'pending_approval').length
  const failed = data.posts.filter((p) => p.status === 'failed').length
  const tabs = [
    { value: '/publisher', label: 'Calendar' },
    { value: '/publisher/list', label: 'All posts', count: data.isLoading ? undefined : data.posts.length },
    { value: '/publisher/blog', label: 'Blog' },
    { value: '/publisher/media', label: 'Media library', count: data.mediaLoading ? undefined : data.media.length },
  ]
  // Carry status / channel filters between the calendar and the list.
  const goTab = (to: string) => {
    const keep = new URLSearchParams()
    if (to !== '/publisher/media' && to !== '/publisher/blog') for (const k of ['status', 'channel', 'q']) { const v = params.get(k); if (v) keep.set(k, v) }
    const qs = keep.toString()
    navigate(`${to}${qs ? `?${qs}` : ''}`)
  }

  const createBtn = <Button size="sm" disabled={!canDraft} onClick={() => navigate('/publisher/compose')}><Plus /> Create post</Button>
  const schedulerBtn = (
    <Button variant="outline" size="sm" disabled={!canApprove} loading={actions.schedulerRunning} onClick={() => actions.runScheduler()}>
      {!actions.schedulerRunning && <Timer />} Run scheduler
    </Button>
  )

  return (
    <>
      <PageHeader
        title="Publisher"
        description={composer
          ? 'Write once, customise for each channel and preview exactly how it will look before it goes live.'
          : 'Plan, approve and publish posts across every channel — with a shared calendar, media library and AI writing help.'}
        actions={composer ? undefined : (
          <>
            <Tooltip content={canApprove ? 'Publish every scheduled post that is due now' : permissionHint('publisher.approve')}>
              <span tabIndex={canApprove ? undefined : 0}>{schedulerBtn}</span>
            </Tooltip>
            {canDraft ? createBtn : <Tooltip content={permissionHint('publisher.draft')}><span tabIndex={0}>{createBtn}</span></Tooltip>}
          </>
        )}
      />
      {!composer && (
        <>
          <UnderlineTabs className="mb-4" tabs={tabs} value={current} onChange={goTab} />
          {current !== '/publisher/media' && current !== '/publisher/blog' && (pending > 0 || failed > 0) && (
            <div className="mb-4 flex flex-wrap gap-2 text-xs">
              {pending > 0 && (
                <button type="button" onClick={() => navigate('/publisher/list?status=pending_approval')} className="inline-flex items-center gap-1.5 rounded-full border border-warning/40 bg-warning-soft px-3 py-1 font-medium hover:border-warning">
                  <span className="size-1.5 rounded-full bg-warning" /> {pending} waiting for approval
                </button>
              )}
              {failed > 0 && (
                <button type="button" onClick={() => navigate('/publisher/list?status=failed')} className="inline-flex items-center gap-1.5 rounded-full border border-danger/30 bg-danger-soft px-3 py-1 font-medium hover:border-danger">
                  <span className="size-1.5 rounded-full bg-danger" /> {failed} failed — retry
                </button>
              )}
            </div>
          )}
        </>
      )}
      {children(openPost)}
      {!composer && <PostDetailSheet postId={postId} onOpenChange={(o) => !o && closePost()} data={data} actions={actions} />}
    </>
  )
}
