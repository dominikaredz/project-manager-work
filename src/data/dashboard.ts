import { emptyTaskFilters, filterTasks, OPEN_TASKS_FILTER } from './taskFilters'
import { filterProjectsByAttention } from './projectFilters'
import type { Project, Task } from './projects'

export function dashboardTaskCounts(tasks: Task[], now = new Date()) {
  const filters = { ...emptyTaskFilters(), status: OPEN_TASKS_FILTER }
  return {
    overdue: filterTasks(tasks, { ...filters, due: 'overdue' }, now).length,
    thisWeek: filterTasks(tasks, { ...filters, due: 'thisWeek' }, now).length,
  }
}

export function dashboardProjectCounts(projects: Project[], escalationIds: ReadonlySet<string>, now = new Date()) {
  return {
    inactive: filterProjectsByAttention(projects, 'inactive', escalationIds, now).length,
    escalations: filterProjectsByAttention(projects, 'escalation', escalationIds, now).length,
  }
}
