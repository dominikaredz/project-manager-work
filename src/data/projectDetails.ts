import { choices } from '../config/dataverse'
import type { Task } from './projects'

export type ProjectTaskSummary = {
  total: number
  done: number
  overdue: number
  estimatedHours: number
  manDays: number
  percentDone: number
  byStatus: Record<number, number>
}

export function summarizeProjectTasks(tasks: Task[], now = new Date()) {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const byStatus: Record<number, number> = {}
  let done = 0
  let overdue = 0
  let estimatedHours = 0

  for (const task of tasks) {
    const status = task.dredz_pm_status ?? choices.notStarted
    byStatus[status] = (byStatus[status] ?? 0) + 1
    if (task.dredz_pm_status === choices.done) done += 1
    if (task.dredz_pm_status !== choices.done
      && task.dredz_pm_duedate
      && task.dredz_pm_duedate.slice(0, 10) < today) overdue += 1
    if (typeof task.dredz_pm_estimatedhours === 'number' && Number.isFinite(task.dredz_pm_estimatedhours)) {
      estimatedHours += task.dredz_pm_estimatedhours
    }
  }

  const total = tasks.length
  return {
    total,
    done,
    overdue,
    estimatedHours,
    manDays: estimatedHours / 8,
    percentDone: total ? Math.round(done / total * 100) : 0,
    byStatus,
  } satisfies ProjectTaskSummary
}
