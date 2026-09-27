// Landing page after Facebook Login: pick the Pages / Instagram accounts to connect.
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, Link2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useWorkspace } from '@/app/session'
import { ChannelIcon } from '@/components/channel'
import { EmptyState, ListSkeleton, PageHeader } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/form-controls'
import { Card } from '@/components/ui/primitives'
import { fmt } from '@/lib/utils'
import { clearMetaState, metaRedirectUri, takeMetaState, type MetaOAuthState } from './metaLogin'

interface PageOption {
  id: string
  name: string
  picture: string | null
  followers: number
  instagram: { id: string; username: string; name: string; picture: string | null; followers: number } | null
}

export function MetaCallback() {
  const { backend, workspace, switchWorkspace } = useWorkspace()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const started = useRef(false)
  const [state, setState] = useState<MetaOAuthState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [grantId, setGrantId] = useState<string | null>(null)
  const [pages, setPages] = useState<PageOption[] | null>(null)
  const [pageIds, setPageIds] = useState<Set<string>>(new Set())
  const [igIds, setIgIds] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    const fbError = params.get('error_description') ?? params.get('error_reason')
    if (fbError) return setError(fbError === 'user_denied' ? 'You cancelled the Facebook login.' : fbError)
    const s = takeMetaState(params.get('state'))
    if (!s) return setError('This login link is invalid or has expired. Please start the connection again from Channels.')
    setState(s)
    if (s.workspaceId !== workspace.id) switchWorkspace(s.workspaceId)
    backend
      .invoke<{ grantId: string; pages: PageOption[] }>('meta-connect', { step: 'accounts', code: params.get('code'), redirectUri: metaRedirectUri(), workspaceId: s.workspaceId })
      .then((r) => {
        setGrantId(r.grantId)
        setPages(r.pages)
        setPageIds(new Set(s.channelType === 'facebook' ? r.pages.map((p) => p.id) : []))
        setIgIds(new Set(r.pages.flatMap((p) => (p.instagram ? [p.instagram.id] : []))))
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load your Facebook Pages'))
    // Only once per callback visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const toggle = (set: Set<string>, setter: (s: Set<string>) => void, id: string) => {
    const next = new Set(set)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setter(next)
  }

  const connect = async () => {
    if (!state || !grantId) return
    setSaving(true)
    try {
      const r = await backend.invoke<{ connected: unknown[]; warnings: string[] }>('meta-connect', { step: 'connect', grantId, pageIds: [...pageIds], instagramIds: [...igIds], workspaceId: state.workspaceId })
      clearMetaState()
      await qc.invalidateQueries({ queryKey: ['channels'] })
      toast.success(`${r.connected.length} account${r.connected.length === 1 ? '' : 's'} connected`, { description: 'New messages and comments will appear in your inbox.' })
      for (const w of r.warnings) toast.warning(w)
      navigate('/channels', { replace: true })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not connect')
    } finally {
      setSaving(false)
    }
  }

  const selected = pageIds.size + igIds.size
  const back = <Button variant="outline" onClick={() => navigate('/channels')}><ArrowLeft />Back to channels</Button>

  return (
    <>
      <PageHeader title="Connect Facebook & Instagram" description="Choose the Pages and Instagram accounts this workspace should manage." actions={back} />
      {error ? (
        <Card><EmptyState icon={AlertTriangle} title="Connection didn’t finish" description={error} action={back} /></Card>
      ) : !pages ? (
        <Card className="p-5"><ListSkeleton rows={3} /></Card>
      ) : !pages.length ? (
        <Card>
          <EmptyState
            icon={Link2}
            title="No Facebook Pages found"
            description="Your Facebook account didn’t share any Pages. Make sure you manage a Page, and tick it when Facebook asks which Pages to allow."
            action={back}
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {pages.map((p) => (
            <Card key={p.id} className="divide-y divide-border/70">
              <label className="flex cursor-pointer items-center gap-3 p-4">
                <Checkbox checked={pageIds.has(p.id)} onCheckedChange={() => toggle(pageIds, setPageIds, p.id)} aria-label={`Connect Facebook Page ${p.name}`} />
                <Avatarish src={p.picture} type="facebook" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className="block text-xs text-muted-foreground">Facebook Page · {fmt.compact(p.followers)} followers</span>
                </span>
              </label>
              {p.instagram ? (
                <label className="flex cursor-pointer items-center gap-3 p-4 pl-10">
                  <Checkbox checked={igIds.has(p.instagram.id)} onCheckedChange={() => toggle(igIds, setIgIds, p.instagram!.id)} aria-label={`Connect Instagram @${p.instagram.username}`} />
                  <Avatarish src={p.instagram.picture} type="instagram" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">@{p.instagram.username}</span>
                    <span className="block text-xs text-muted-foreground">Instagram · {fmt.compact(p.instagram.followers)} followers</span>
                  </span>
                </label>
              ) : (
                <p className="p-4 pl-10 text-xs text-muted-foreground">No Instagram professional account is linked to this Page.</p>
              )}
            </Card>
          ))}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => navigate('/channels')}>Cancel</Button>
            <Button onClick={connect} loading={saving} disabled={!selected}>Connect {selected || ''} account{selected === 1 ? '' : 's'}</Button>
          </div>
        </div>
      )}
    </>
  )
}

function Avatarish({ src, type }: { src: string | null; type: 'facebook' | 'instagram' }) {
  return src ? <img src={src} alt="" className="size-9 shrink-0 rounded-full object-cover" /> : <ChannelIcon type={type} size={36} rounded="full" />
}
