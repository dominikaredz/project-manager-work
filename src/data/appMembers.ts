import { appId, environmentId } from '../../power.config.json'
import { PowerAppsforMakersService } from '../generated/services/PowerAppsforMakersService'
import type { Option } from './projects'

type MemberResult = { objectIds: Set<string>; warning: false } | { warning: true }

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

function objectId(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const id = value.trim().toLowerCase()
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id) ? id : undefined
}

export function appMemberIds(assignments: unknown, ownerId: unknown): MemberResult {
  const response = record(assignments)
  const owner = objectId(ownerId)
  if (!owner || !response || !Array.isArray(response.value) || response.nextLink || response['@odata.nextLink']) return { warning: true }
  const objectIds = new Set([owner])
  for (const assignment of response.value) {
    const principal = record(record(record(assignment)?.properties)?.principal)
    const id = objectId(principal?.id)
    if (typeof principal?.type !== 'string' || principal.type.toLowerCase() !== 'user' || !id) return { warning: true }
    objectIds.add(id)
  }
  return { objectIds, warning: false }
}

export function selectAppMembers(users: Option[], members: MemberResult) {
  if (members.warning) return { people: users, warning: true }
  return {
    people: users.filter(user => {
      const id = objectId(user.azureObjectId)
      return id !== undefined && members.objectIds.has(id)
    }),
    warning: false,
  }
}

let membershipPromise: Promise<MemberResult> | undefined

export function loadAppMembers(): Promise<MemberResult> {
  if (!membershipPromise) {
    membershipPromise = (async () => {
      try {
        const [assignments, app] = await Promise.all([
          PowerAppsforMakersService.Get_AppRoleAssignment(appId),
          PowerAppsforMakersService.Get_App(appId),
        ])
        if (!assignments.success) throw assignments.error ?? new Error('Could not load app role assignments.')
        if (!app.success) throw app.error ?? new Error('Could not load app owner.')
        const environment = app.data.properties?.environment
        const configuredEnvironment = environmentId.toLowerCase()
        const actualEnvironment = environment?.name?.toLowerCase() ?? environment?.id?.split('/').pop()?.toLowerCase()
        if (actualEnvironment !== configuredEnvironment) throw new Error('The app environment does not match the configured environment.')
        return appMemberIds(assignments.data, app.data.properties?.owner?.id)
      } catch (error) {
        console.warn("Couldn't load app members – showing all users", error)
        return { warning: true }
      }
    })()
  }
  return membershipPromise
}
