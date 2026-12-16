import type { HassEntities } from 'home-assistant-js-websocket'
import type { FamilyUser } from './api'

export type Role = 'owner' | 'admin' | 'adult' | 'kid'

export const KIDS_ENTITY = 'input_text.hayden_kids'

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner',
  admin: 'Admin',
  adult: 'Adult',
  kid: 'Kid',
}

export const ROLE_HELP: Record<Role, string> = {
  owner: 'Everything, and can never be locked out',
  admin: 'Everything, including settings and family',
  adult: 'Uses everything, but cannot change settings',
  kid: 'Lights, usage and Hayden only; no doors, cameras or garage',
}

export function kidIds(entities: HassEntities): string[] {
  const v = entities[KIDS_ENTITY]?.state ?? ''
  return v.split(',').map((s) => s.trim()).filter(Boolean)
}

export function roleOf(user: Pick<FamilyUser, 'id' | 'is_owner'> & { is_admin?: boolean; group_ids?: string[] }, entities: HassEntities): Role {
  if (user.is_owner) return 'owner'
  const admin = user.is_admin ?? user.group_ids?.includes('system-admin') ?? false
  if (admin) return 'admin'
  return kidIds(entities).includes(user.id) ? 'kid' : 'adult'
}

/** Kinds of devices a kid never sees in HAYDEN. */
const KID_HIDDEN = ['lock.', 'camera.', 'alarm_control_panel.', 'cover.']
export const kidCanSee = (entityId: string) => !KID_HIDDEN.some((p) => entityId.startsWith(p))
