// Settings module: /settings (workspace), /settings/team, /settings/notifications, /settings/saved-replies,
// /settings/tags, /settings/properties, /settings/security, /settings/white-label.

import { Navigate, Route, Routes } from 'react-router-dom'
import { ContactProperties } from './ContactProperties'
import { Notifications } from './Notifications'
import { SavedReplies } from './SavedReplies'
import { Security } from './Security'
import { SettingsLayout } from './SettingsLayout'
import { Tags } from './Tags'
import { TeamSettings } from './Team'
import { WhiteLabel } from './WhiteLabel'
import { WorkspaceProfile } from './WorkspaceProfile'

export default function SettingsModule() {
  return (
    <Routes>
      <Route element={<SettingsLayout />}>
        <Route index element={<WorkspaceProfile />} />
        <Route path="team" element={<TeamSettings />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="saved-replies" element={<SavedReplies />} />
        <Route path="tags" element={<Tags />} />
        <Route path="properties" element={<ContactProperties />} />
        <Route path="security" element={<Security />} />
        <Route path="white-label" element={<WhiteLabel />} />
        <Route path="*" element={<Navigate to="/settings" replace />} />
      </Route>
    </Routes>
  )
}
