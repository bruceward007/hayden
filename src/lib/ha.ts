import {
  getAuth,
  createConnection,
  subscribeEntities,
  callService,
  ERR_HASS_HOST_REQUIRED,
  type Auth,
  type AuthData,
  type Connection,
  type HassEntities,
} from 'home-assistant-js-websocket'
import { local } from './store'

const TOKENS_KEY = 'hayden.tokens'
const URL_KEY = 'hayden.hassUrl'

export type HassUser = { id: string; name: string; is_admin: boolean; is_owner: boolean }

export function savedHassUrl(): string | null {
  return local.get(URL_KEY)
}

export function saveHassUrl(url: string) {
  local.set(URL_KEY, url.replace(/\/+$/, ''))
}

function saveTokens(data: AuthData | null) {
  if (data) local.set(TOKENS_KEY, JSON.stringify(data))
  else local.del(TOKENS_KEY)
}

async function loadTokens(): Promise<AuthData | null> {
  const raw = local.get(TOKENS_KEY)
  return raw ? (JSON.parse(raw) as AuthData) : null
}

/**
 * Signs in through Home Assistant's own login page (OAuth).
 * Users, passwords and permissions all live in Home Assistant, so this app
 * never sees or stores a password; it keeps only a revocable token.
 */
export async function connect(hassUrl: string): Promise<{ auth: Auth; conn: Connection }> {
  let auth: Auth
  try {
    auth = await getAuth({ hassUrl, saveTokens, loadTokens })
  } catch (err) {
    if (err === ERR_HASS_HOST_REQUIRED) throw new Error('Home Assistant address is required')
    throw err
  }
  // Remove the OAuth code from the address bar after the redirect back.
  if (location.search.includes('auth_callback=1')) history.replaceState(null, '', location.pathname)
  const conn = await createConnection({ auth })
  return { auth, conn }
}

export async function signOut(auth: Auth | null) {
  try {
    await auth?.revoke()
  } finally {
    saveTokens(null)
  }
}

export function getCurrentUser(conn: Connection): Promise<HassUser> {
  return conn.sendMessagePromise<HassUser>({ type: 'auth/current_user' })
}

export function watchEntities(conn: Connection, cb: (e: HassEntities) => void) {
  return subscribeEntities(conn, cb)
}

export function toggle(conn: Connection, entityId: string) {
  const domain = entityId.split('.')[0]
  return callService(conn, domain, 'toggle', undefined, { entity_id: entityId })
}

type ConversationResult = {
  conversation_id: string | null
  response: { speech?: { plain?: { speech?: string } } }
}

/** Sends a sentence to Home Assistant's Assist (which can hand off to Claude) and returns its spoken reply. */
let agentId: Promise<string | undefined> | null = null

/** The conversation agent of the preferred Assist pipeline (the "Hayden" assistant, e.g. Claude). */
function preferredAgent(conn: Connection) {
  agentId ??= conn
    .sendMessagePromise<{ pipelines: { id: string; conversation_engine: string }[]; preferred_pipeline: string | null }>({
      type: 'assist_pipeline/pipeline/list',
    })
    .then((r) => r.pipelines.find((p) => p.id === r.preferred_pipeline)?.conversation_engine || undefined)
    .catch(() => undefined)
  return agentId
}

export async function ask(conn: Connection, text: string, conversationId: string | null) {
  const r = await conn.sendMessagePromise<ConversationResult>({
    type: 'conversation/process',
    text,
    conversation_id: conversationId ?? undefined,
    agent_id: await preferredAgent(conn),
  })
  return { reply: r.response.speech?.plain?.speech ?? 'Done.', conversationId: r.conversation_id }
}
