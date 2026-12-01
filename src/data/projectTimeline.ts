import { daysSinceActivity } from './myTasks'
import { activityKindNames, activityKindValue, projectInactivityDays } from '../config/dataverse'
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
