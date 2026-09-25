import { Route, Routes } from 'react-router-dom'
import { ContactProfile } from './ContactProfile'
import { ContactsList } from './ContactsList'
import { Duplicates } from './Duplicates'
import { Pipeline } from './Pipeline'

export default function ContactsModule() {
  return (
    <Routes>
      <Route index element={<ContactsList />} />
      <Route path="pipeline" element={<Pipeline />} />
      <Route path="duplicates" element={<Duplicates />} />
      <Route path=":contactId" element={<ContactProfile />} />
    </Routes>
  )
}
