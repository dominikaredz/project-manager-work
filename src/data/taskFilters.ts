import { choices } from '../config/dataverse'
import type { Task } from './projects'
import type { Project } from './projects'
import { filterMyProjects } from './projectFilters'

export const NO_OWNER_FILTER = '__none__'
export const OPEN_TASKS_FILTER = '__open__'

export type TaskDueFilter = '' | 'overdue' | 'thisWeek' | 'nextWeek' | 'noDueDate'

export type KanbanScope = 'mineTasks' | 'mineProjects' | 'allProjects'

export type TaskFilters = {
  search: string
  status: string
  priority: string
  ownerId: string
  requestedById: string
  projectId: string
  due: TaskDueFilter
}

export function emptyTaskFilters(includeProject = true): TaskFilters {
  return {
    search: '',
    status: '',
    priority: '',
    ownerId: '',
    requestedById: '',
    projectId: includeProject ? '' : '',
    due: '',
  }
}

export function normalizeTaskSearch(value: string) {
  return value.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
}

function polandDate(value: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Warsaw',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value)
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

function dateNumber(value: string) {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  if (!year || !month || !day) return NaN
  return Date.UTC(year, month - 1, day) / 86400000
}

export function taskFilterCount(filters: TaskFilters) {
  return Object.entries(filters).filter(([key, value]) => key === 'search' ? false : value !== '').length
}

export function hasTaskFilters(filters: TaskFilters) {
  return Object.values(filters).some(value => value !== '')
}

export function filterTasksByKanbanScope(
  tasks: Task[],
  projects: Project[],
  activeTasks: Task[],
  scope: KanbanScope,
  personId: string,
) {
  if (scope === 'mineTasks') {
    return personId ? tasks.filter(task => task._dredz_pm_owner_value === personId) : []
  }
  if (scope === 'mineProjects') {
    if (!personId) return []
    const myProjectIds = new Set(filterMyProjects(projects, personId, activeTasks).map(project => project.dredz_project1id))
    return tasks.filter(task => {
      const projectId = task._dredz_pm_projectid_value
      return Boolean(projectId && myProjectIds.has(projectId))
    })
  }
  return tasks
}

export function filterTasks(tasks: Task[], filters: TaskFilters, now = new Date()) {
  const search = normalizeTaskSearch(filters.search)
  const today = polandDate(now)
  const todayNumber = dateNumber(today)
  const weekday = new Date(todayNumber * 86400000).getUTCDay()
  const thisWeekStart = todayNumber - ((weekday + 6) % 7)
  const thisWeekEnd = thisWeekStart + 6
  const nextWeekStart = thisWeekEnd + 1
  const nextWeekEnd = nextWeekStart + 6

  return tasks.filter(task => {
    if (search && !normalizeTaskSearch(task.dredz_pm_name).includes(search)) return false
    if (filters.status === OPEN_TASKS_FILTER ? task.dredz_pm_status === choices.done : filters.status && String(task.dredz_pm_status ?? '') !== filters.status) return false
    if (filters.priority && String(task.dredz_pm_priority ?? '') !== filters.priority) return false

    const ownerId = task._dredz_pm_owner_value ?? ''
    if (filters.ownerId === NO_OWNER_FILTER ? ownerId !== '' : filters.ownerId && ownerId !== filters.ownerId) return false

    const requesterId = task._dredz_pm_requestedby_value ?? ''
    if (filters.requestedById && requesterId !== filters.requestedById) return false
    if (filters.projectId && (task._dredz_pm_projectid_value ?? '') !== filters.projectId) return false

    if (filters.due) {
      if (!task.dredz_pm_duedate) {
        if (filters.due !== 'noDueDate') return false
      } else {
        const dueNumber = dateNumber(task.dredz_pm_duedate)
        if (!Number.isFinite(dueNumber)) return false
        if (filters.due === 'noDueDate') return false
        if (filters.due === 'overdue' && (dueNumber >= todayNumber || task.dredz_pm_status === choices.done)) return false
        if (filters.due === 'thisWeek' && (dueNumber < thisWeekStart || dueNumber > thisWeekEnd)) return false
        if (filters.due === 'nextWeek' && (dueNumber < nextWeekStart || dueNumber > nextWeekEnd)) return false
      }
    }
    return true
  })
}
