import { daysSinceActivity } from './myTasks'
import { activityKindNames, activityKindValue, choices, projectInactivityDays, projectStages } from '../config/dataverse'
import type { Project } from './projects'
import type { ProjectActivity } from './projects'

export function sortProjectActivities(activities: ProjectActivity[]) {
  return [...activities].sort((left, right) => {
    const rightDate = (right.dredz_pm_date ?? right.createdon ?? '').slice(0, 10)
    const leftDate = (left.dredz_pm_date ?? left.createdon ?? '').slice(0, 10)
    const dateOrder = rightDate.localeCompare(leftDate)
    return dateOrder || (right.createdon ?? '').localeCompare(left.createdon ?? '')
  })
}

export function quarterKeyForDate(value?: string) {
  if (!value) return ''
  const [year, month] = value.slice(0, 10).split('-').map(Number)
  return year && month >= 1 && month <= 12 ? `${year}-Q${Math.ceil(month / 3)}` : ''
}

export function closedProjectStageDates(projects: Project[], activities: ProjectActivity[]) {
  const projectsById = new Map(projects.map(project => [project.dredz_project1id, project]))
  const dates = new Map<string, string>()
  for (const activity of sortProjectActivities(activities)) {
    const id = activity._dredz_pm_projectid_value
    const project = id ? projectsById.get(id) : undefined
    if (!id || !project || dates.has(id) || activity.dredz_pm_kind !== activityKindValue(activityKindNames.stageChange)) continue
    const stage = project.dredz_pm_stage
    if (stage !== choices.completed && stage !== choices.lost) continue
    const date = activity.dredz_pm_date
    if (date && activity.dredz_pm_name?.startsWith('Stage: ') && activity.dredz_pm_name.endsWith(` → ${projectStages[stage]}`) && quarterKeyForDate(date)) {
      dates.set(id, date)
    }
  }
  return dates
}

export function closedProjectDate(project: Project, stageDates: ReadonlyMap<string, string>) {
  return stageDates.get(project.dredz_project1id) ?? project.dredz_pm_lastactivity
}

/** Creating a project counts as activity, so projects without a saved last activity fall back to their creation date. */
export function projectActivityDate(project: Pick<Project, 'dredz_pm_lastactivity' | 'createdon'>) {
  return project.dredz_pm_lastactivity ?? project.createdon
}

export function projectsWithoutActivity(projects: Project[], now = new Date()) {
  return projects
    .map(project => ({ project, days: daysSinceActivity(projectActivityDate(project), now) }))
    .filter(({ days }) => days === undefined || days > projectInactivityDays)
    .sort((left, right) => (right.days ?? Number.POSITIVE_INFINITY) - (left.days ?? Number.POSITIVE_INFINITY)
      || left.project.dredz_pm_name.localeCompare(right.project.dredz_pm_name))
}

export function projectIdsWithLatestEscalation(projectIds: string[], latestKinds: ReadonlyMap<string, ProjectActivity['dredz_pm_kind']>) {
  const escalationKind = activityKindValue(activityKindNames.escalation)
  return projectIds.filter(projectId => latestKinds.get(projectId) === escalationKind)
}
