import { choices, oneOnOneCompletedDays, teamProjectName } from '../config/dataverse'
import type { Project, Task } from './projects'

export type MeetingPersonSummary = { personId: string; openCount: number; overdueCount: number }
export type OneOnOneTasks = {
  delegatedByMe: Task[]
  delegatedToMe: Task[]
  meetingPeople: MeetingPersonSummary[]
}

function normalizedName(value: string) {
  return value.trim().toLocaleLowerCase()
}

export function findTeamProject(projects: Project[]) {
  const expectedName = normalizedName(teamProjectName)
  return projects.find(project =>
    project.statecode === 0
    && project.dredz_pm_kind === choices.internal
    && normalizedName(project.dredz_pm_name) === expectedName)
}

function isRecentDoneTask(task: Task, now: Date) {
  if (task.dredz_pm_status !== choices.done || !task.modifiedon) return false
  const modifiedAt = Date.parse(task.modifiedon)
  const cutoff = now.getTime() - oneOnOneCompletedDays * 24 * 60 * 60 * 1000
  return Number.isFinite(modifiedAt) && modifiedAt >= cutoff && modifiedAt <= now.getTime()
}

function isDelegationTask(task: Task) {
  const requesterId = task._dredz_pm_requestedby_value
  const ownerId = task._dredz_pm_owner_value
  return Boolean(requesterId && ownerId && requesterId !== ownerId)
}

function localDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function sortTasks(tasks: Task[]) {
  return [...tasks].sort((left, right) => {
    const leftDate = left.dredz_pm_duedate?.slice(0, 10)
    const rightDate = right.dredz_pm_duedate?.slice(0, 10)
    if (!leftDate && rightDate) return 1
    if (leftDate && !rightDate) return -1
    return (leftDate ?? '').localeCompare(rightDate ?? '')
      || left.dredz_pm_name.localeCompare(right.dredz_pm_name)
  })
}

export function buildOneOnOneTasks(
  tasks: Task[],
  activeProjects: Project[],
  currentUserId: string,
  meetingUserId: string,
  showRecentCompleted: boolean,
  now = new Date(),
): OneOnOneTasks {
  const empty: OneOnOneTasks = { delegatedByMe: [], delegatedToMe: [], meetingPeople: [] }
  if (!currentUserId) return empty

  const activeProjectIds = new Set(activeProjects
    .filter(project => project.statecode === 0)
    .map(project => project.dredz_project1id))
  const eligibleTasks = tasks.filter(task => {
    if (!isDelegationTask(task)) return false
    const projectId = task._dredz_pm_projectid_value
    if (!projectId || !activeProjectIds.has(projectId)) return false
    return task.dredz_pm_status !== choices.done
      || (showRecentCompleted && isRecentDoneTask(task, now))
  })

  const people = new Map<string, MeetingPersonSummary>()
  const today = localDate(now)
  for (const task of eligibleTasks) {
    if (task.dredz_pm_status === choices.done) continue
    const requesterId = task._dredz_pm_requestedby_value
    const ownerId = task._dredz_pm_owner_value
    if (!requesterId || !ownerId || requesterId === ownerId) continue
    const personId = requesterId === currentUserId
      ? ownerId
      : ownerId === currentUserId
        ? requesterId
        : undefined
    if (!personId) continue
    const summary = people.get(personId) ?? { personId, openCount: 0, overdueCount: 0 }
    summary.openCount += 1
    if (task.dredz_pm_duedate && task.dredz_pm_duedate.slice(0, 10) < today) summary.overdueCount += 1
    people.set(personId, summary)
  }
  const meetingPeople = [...people.values()].sort((left, right) => left.personId.localeCompare(right.personId))

  if (meetingUserId) {
    return {
      delegatedByMe: sortTasks(eligibleTasks.filter(task =>
        task._dredz_pm_requestedby_value === currentUserId && task._dredz_pm_owner_value === meetingUserId)),
      delegatedToMe: sortTasks(eligibleTasks.filter(task =>
        task._dredz_pm_requestedby_value === meetingUserId && task._dredz_pm_owner_value === currentUserId)),
      meetingPeople,
    }
  }

  return {
    delegatedByMe: [],
    delegatedToMe: [],
    meetingPeople,
  }
}
