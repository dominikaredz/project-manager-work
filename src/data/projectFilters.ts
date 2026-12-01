import { choices, projectOpportunityStages } from '../config/dataverse'
import type { Lookups, Project, Task } from './projects'
import { closedProjectDate, projectsWithoutActivity, quarterKeyForDate } from './projectTimeline'

export const NO_PROJECT_FILTER = '__none__'
export const INTERNAL_NO_CLIENT_FILTER = '__internal_no_client__'
export const CLIENT_NO_COUNTRY_FILTER = '__client_no_country__'
export type ProjectAttentionFilter = '' | 'inactive' | 'escalation'

export type ProjectFilters = {
  search: string
  stage: string
  stageGroup: string
  kind: string
  clientId: string
  country: string
  productCategory: string
  productId: string
  ownerId: string
  closedQuarter: string
  attention: ProjectAttentionFilter
}

export function emptyProjectFilters(): ProjectFilters {
  return { search: '', stage: '', stageGroup: '', kind: '', clientId: '', country: '', productCategory: '', productId: '', ownerId: '', closedQuarter: '', attention: '' }
}

export function filterProjectsByAttention(projects: Project[], attention: ProjectAttentionFilter, escalationIds: ReadonlySet<string>, now = new Date()) {
  if (attention === 'inactive') return projectsWithoutActivity(projects, now).map(item => item.project)
  if (attention === 'escalation') return projects.filter(project => escalationIds.has(project.dredz_project1id))
  return projects
}

export function hasProjectFilters(filters: ProjectFilters) {
  return Object.values(filters).some(value => value.trim() !== '')
}

export function normalizeProjectSearch(value: string) {
  return value.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
}

export function filterProjects(projects: Project[], filters: ProjectFilters, lookups: Lookups, closedStageDates: ReadonlyMap<string, string> = new Map()) {
  const search = normalizeProjectSearch(filters.search)
  return projects.filter(project => {
    if (filters.stage && String(project.dredz_pm_stage ?? '') !== filters.stage) return false
    if (filters.stageGroup === 'opportunities' && !projectOpportunityStages.some(stage => stage === (project.dredz_pm_stage ?? choices.lead))) return false
    if (filters.kind && String(project.dredz_pm_kind ?? '') !== filters.kind) return false

    const clientId = project._dredz_pm_clientid_value ?? ''
    if (filters.clientId === NO_PROJECT_FILTER ? clientId !== '' : filters.clientId && clientId !== filters.clientId) return false

    if (filters.country) {
      const country = lookups.clientCountries?.find(client => client.id === clientId)?.country
      if (filters.country === NO_PROJECT_FILTER ? country != null
        : filters.country === INTERNAL_NO_CLIENT_FILTER ? Boolean(clientId)
          : filters.country === CLIENT_NO_COUNTRY_FILTER ? !clientId || country != null
            : !clientId || String(country ?? '') !== filters.country) return false
    }

    const productId = project._dredz_pm_productid_value ?? ''
    if (filters.productId && productId !== filters.productId) return false
    const category = lookups.productCategories?.find(product => product.id === productId)?.category
    if (filters.productCategory === NO_PROJECT_FILTER ? category != null : filters.productCategory && String(category ?? '') !== filters.productCategory) return false

    const ownerId = project._dredz_pm_owner_value ?? ''
    if (filters.ownerId === NO_PROJECT_FILTER ? ownerId !== '' : filters.ownerId && ownerId !== filters.ownerId) return false
    if (filters.closedQuarter) {
      if (quarterKeyForDate(closedProjectDate(project, closedStageDates)) !== filters.closedQuarter) return false
    }

    if (search) {
      const clientName = lookups.clientNames.find(option => option.id === clientId)?.name ?? ''
      const searchableText = normalizeProjectSearch(`${project.dredz_pm_name} ${clientName}`)
      if (!searchableText.includes(search)) return false
    }

    return true
  })
}

export function filterMyProjects(projects: Project[], personId: string, activeTasks: Task[]) {
  if (!personId) return []
  const projectIdsWithAssignedTasks = new Set(
    activeTasks
      .filter(task => task._dredz_pm_owner_value === personId && task.dredz_pm_status !== choices.done)
      .map(task => task._dredz_pm_projectid_value)
      .filter((id): id is string => Boolean(id)),
  )
  return projects.filter(project =>
    project._dredz_pm_owner_value === personId || projectIdsWithAssignedTasks.has(project.dredz_project1id),
  )
}
