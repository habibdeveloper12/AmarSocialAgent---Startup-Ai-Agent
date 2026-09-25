import type { Adapters } from '../adapters/types.ts'
import type { Db } from '../db.ts'

export interface HandlerContext {
  db: Db
  adapters: Adapters
  now: () => Date
  /** Channel tokens are decrypted server-side only; demo mode passes a stub. */
  getChannelToken: (channelId: string) => Promise<string>
  /** Creates (or finds) the auth user for an email and sends the invitation email. Returns the user id. */
  inviteUser?: (email: string, fullName: string) => Promise<string>
}
