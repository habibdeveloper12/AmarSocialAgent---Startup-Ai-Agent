import { useLocation, useNavigate } from 'react-router-dom'
import { UnderlineTabs } from '@/components/ui/form-controls'
import { findDuplicates, useContacts } from './lib'

/** Section tabs shared by the list, pipeline and duplicates pages. */
export function ContactsNav() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const contacts = useContacts()
  const dupCount = contacts.data ? findDuplicates(contacts.data).length : undefined
  const value = pathname.startsWith('/contacts/pipeline') ? 'pipeline' : pathname.startsWith('/contacts/duplicates') ? 'duplicates' : 'list'
  return (
    <UnderlineTabs
      className="mb-5"
      value={value}
      onChange={(v) => navigate(v === 'list' ? '/contacts' : `/contacts/${v}`)}
      tabs={[
        { value: 'list', label: 'All contacts', count: contacts.data?.length },
        { value: 'pipeline', label: 'Lead pipeline' },
        { value: 'duplicates', label: 'Duplicates', count: dupCount || undefined },
      ]}
    />
  )
}
