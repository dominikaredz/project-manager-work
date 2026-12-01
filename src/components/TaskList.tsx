import { useEffect, useState } from 'react'
import { choices, taskPriorities, taskStatuses } from '../config/dataverse'
import { deleteTask, errorMessage, loadTasks, lookupName, personName, updateTaskStatus } from '../data/projects'
import type { Option, Task, TaskSaved } from '../data/projects'
import { Avatar, DueLabel, Icon, PriorityChip, StatusChip } from './ui'
import { statusToneOf } from './format'
import { FilterBar } from './FilterBar'
import { emptyTaskFilters, filterTasks, NO_OWNER_FILTER, taskFilterCount } from '../data/taskFilters'
import type { TaskFilters } from '../data/taskFilters'

function taskFilterStorageKey(projectId: string) {
  return `pm-task-filters-project-${projectId}`
}

function readTaskListFilters(projectId: string): TaskFilters {
  const defaults = emptyTaskFilters(false)
  try {
    const value = JSON.parse(localStorage.getItem(taskFilterStorageKey(projectId)) ?? '{}') as Partial<TaskFilters>
    return {
      search: typeof value.search === 'string' ? value.search : '',
      status: typeof value.status === 'string' ? value.status : '',
      priority: typeof value.priority === 'string' ? value.priority : '',
      ownerId: typeof value.ownerId === 'string' ? value.ownerId : '',
      requestedById: typeof value.requestedById === 'string' ? value.requestedById : '',
      projectId: '',
      due: value.due === 'overdue' || value.due === 'thisWeek' || value.due === 'nextWeek' || value.due === 'noDueDate' ? value.due : '',
    }
  } catch { return defaults }
}

function saveTaskListFilters(projectId: string, filters: TaskFilters) {
  try { localStorage.setItem(taskFilterStorageKey(projectId), JSON.stringify(filters)) } catch { /* Browser storage is unavailable. */ }
}

export function TaskList({ projectId, people, selectablePeople, revision, readOnly = false, disabled = false, onEdit, onOpenTask, onChanged, onDeleted }: {
  projectId: string; people: Option[]; selectablePeople: Option[]; revision: number; readOnly?: boolean; disabled?: boolean
  onEdit: (task: Task) => void; onOpenTask: (id: string) => void; onChanged: (result: TaskSaved) => void; onDeleted: (result: TaskSaved) => void
}) {
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusError, setStatusError] = useState('')
  const [savingStatusId, setSavingStatusId] = useState('')
  const [showCompleted, setShowCompleted] = useState(false)
  const [deletingTask, setDeletingTask] = useState<Task | null>(null)
  const [deleteError, setDeleteError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [retry, setRetry] = useState(0)
  const [taskFilters, setTaskFilters] = useState<TaskFilters>(() => readTaskListFilters(projectId))

  function updateTaskFilter<K extends keyof TaskFilters>(key: K, value: TaskFilters[K]) {
    const next = { ...taskFilters, [key]: value }
    setTaskFilters(next)
    saveTaskListFilters(projectId, next)
  }
  function clearTaskFilters() {
    const next = emptyTaskFilters(false)
    setTaskFilters(next)
    saveTaskListFilters(projectId, next)
  }
  useEffect(() => {
    let active = true
    loadTasks(projectId, readOnly).then(rows => {
      if (active) { setTasks(rows); setError(''); setLoading(false) }
    }).catch(error => {
      if (active) { setError(errorMessage(error)); setLoading(false) }
    })
    return () => { active = false }
  }, [projectId, revision, retry, readOnly])
  if (loading) return <p role="status" className="muted">Loading tasks…</p>
  if (error) return <div className="error" role="alert">Could not load tasks. {error}<button className="secondary" onClick={() => { setLoading(true); setRetry(value => value + 1) }}>Try again</button></div>
  if (!tasks.length) return <p className="empty">{readOnly ? 'This project has no tasks.' : 'This project has no active tasks yet.'}</p>
  const completedTasks = tasks.filter(task => task.dredz_pm_status === choices.done)
  const taskRows = tasks.filter(task =>
    showCompleted
    || taskFilters.status === String(choices.done)
    || task.dredz_pm_status !== choices.done)
  const visibleTasks = filterTasks(taskRows, taskFilters)
    .sort((left, right) => Number(left.dredz_pm_status === choices.done) - Number(right.dredz_pm_status === choices.done))
  return <>
    {!readOnly && <button className={`toggle-pill ${showCompleted ? 'active' : ''}`} aria-pressed={showCompleted} onClick={() => setShowCompleted(value => !value)}>
      <Icon name="check" size={14} />{showCompleted ? 'Hide completed' : `Show completed (${completedTasks.length})`}
    </button>}
    <section className="card task-filter-card">
      <FilterBar
        storageKey={`pm-task-filter-panel-project-${projectId}`}
        searchLabel="Search tasks"
        searchPlaceholder="Search tasks…"
        searchValue={taskFilters.search}
        onSearchChange={value => updateTaskFilter('search', value)}
        activeFilterCount={taskFilterCount(taskFilters)}
        onClear={clearTaskFilters}
        chips={[
          ...(taskFilters.search ? [{ key: 'search', label: `Search: ${taskFilters.search}`, onRemove: () => updateTaskFilter('search', '') }] : []),
          ...(taskFilters.status ? [{ key: 'status', label: taskStatuses[Number(taskFilters.status) as keyof typeof taskStatuses] ?? 'Status', onRemove: () => updateTaskFilter('status', '') }] : []),
          ...(taskFilters.priority ? [{ key: 'priority', label: taskPriorities[Number(taskFilters.priority) as keyof typeof taskPriorities] ?? 'Priority', onRemove: () => updateTaskFilter('priority', '') }] : []),
          ...(taskFilters.ownerId ? [{ key: 'owner', label: taskFilters.ownerId === NO_OWNER_FILTER ? 'Unassigned' : people.find(person => person.id === taskFilters.ownerId)?.name ?? 'Assignee', onRemove: () => updateTaskFilter('ownerId', '') }] : []),
          ...(taskFilters.requestedById ? [{ key: 'requester', label: people.find(person => person.id === taskFilters.requestedById)?.name ?? 'Requester', onRemove: () => updateTaskFilter('requestedById', '') }] : []),
          ...(taskFilters.due ? [{ key: 'due', label: { overdue: 'Overdue', thisWeek: 'This week', nextWeek: 'Next week', noDueDate: 'No due date' }[taskFilters.due], onRemove: () => updateTaskFilter('due', '') }] : []),
        ]}
        panel={<>
          <label>Status
            <select aria-label="Filter tasks by status" value={taskFilters.status} onChange={event => updateTaskFilter('status', event.target.value)}>
              <option value="">All statuses</option>
              {Object.entries(taskStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>Priority
            <select aria-label="Filter tasks by priority" value={taskFilters.priority} onChange={event => updateTaskFilter('priority', event.target.value)}>
              <option value="">All priorities</option>
              {Object.entries(taskPriorities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>Assignee
            <select aria-label="Filter tasks by assignee" value={taskFilters.ownerId} onChange={event => updateTaskFilter('ownerId', event.target.value)}>
              <option value="">Everyone</option>
              <option value={NO_OWNER_FILTER}>Unassigned</option>
              {selectablePeople.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
          <label>Requester
            <select aria-label="Filter tasks by requester" value={taskFilters.requestedById} onChange={event => updateTaskFilter('requestedById', event.target.value)}>
              <option value="">Everyone</option>
              {selectablePeople.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
          <label>Due date
            <select aria-label="Filter tasks by due date" value={taskFilters.due} onChange={event => updateTaskFilter('due', event.target.value as TaskFilters['due'])}>
              <option value="">Any due date</option>
              <option value="overdue">Overdue</option>
              <option value="thisWeek">This week</option>
              <option value="nextWeek">Next week</option>
              <option value="noDueDate">No due date</option>
            </select>
          </label>
        </>}
      />
    </section>
    {deletingTask && <section className="delete-confirmation" role="alertdialog" aria-labelledby="delete-task-confirmation">
      <p id="delete-task-confirmation">Delete task “{deletingTask.dredz_pm_name}”? This action cannot be undone.</p>
      {deleteError && <p className="error" role="alert">{deleteError}</p>}
      <div className="actions">
        <button className="danger-button" disabled={deleting || disabled} onClick={async () => {
          setDeleting(true)
          setDeleteError('')
          try { onDeleted(await deleteTask(deletingTask.dredz_task1id, projectId)) }
          catch (error) { setDeleteError(`Could not delete the task. ${errorMessage(error)}`) }
          finally { setDeleting(false) }
        }}>{deleting ? 'Deleting…' : 'Delete task'}</button>
        <button className="secondary" disabled={deleting} onClick={() => { setDeletingTask(null); setDeleteError('') }}>Cancel</button>
      </div>
    </section>}
    {statusError && <p className="error" role="alert">{statusError}</p>}
    <div className="table-scroll"><table>
      <thead><tr><th>Task</th><th>Assignee</th><th>Due date</th><th>Status</th><th>Priority</th>{!readOnly && <th><span className="sr-only">Actions</span></th>}</tr></thead>
      <tbody>{visibleTasks.map(task => {
        const owner = lookupName(people, task._dredz_pm_owner_value)
        const done = task.dredz_pm_status === choices.done
        return <tr className={`${done ? 'completed-task' : ''} clickable-row`} role="button" tabIndex={0} key={task.dredz_task1id} onClick={() => onOpenTask(task.dredz_task1id)} onKeyDown={event => { if (event.key === 'Enter') onOpenTask(task.dredz_task1id) }}>
          <td><button className="link-button task-name-button" onClick={event => { event.stopPropagation(); onOpenTask(task.dredz_task1id) }}>{task.dredz_pm_name}</button></td>
          <td><span className="person-cell"><Avatar name={owner} size="sm" />{owner === '—' ? '—' : personName(owner)}</span></td>
          <td><DueLabel date={task.dredz_pm_duedate} done={done} /></td>
          <td>{readOnly ? <StatusChip status={task.dredz_pm_status} /> : <select className={`status-select chip-${statusToneOf(task.dredz_pm_status)}`} aria-label={`Status of task ${task.dredz_pm_name}`} value={task.dredz_pm_status ?? ''} disabled={disabled || savingStatusId === task.dredz_task1id} onChange={async event => {
            const status = Number(event.target.value)
            const validStatus = Object.keys(taskStatuses).map(Number).find(value => value === status)
            if (validStatus === undefined || validStatus === task.dredz_pm_status) return
            setSavingStatusId(task.dredz_task1id)
            setStatusError('')
            try { onChanged(await updateTaskStatus(task.dredz_task1id, projectId, validStatus as NonNullable<Task['dredz_pm_status']>)) }
            catch (error) { setStatusError(`Could not change the task status. ${errorMessage(error)}`) }
            finally { setSavingStatusId('') }
          }} onClick={event => event.stopPropagation()}>
            {task.dredz_pm_status == null && <option value="">Not set</option>}
            {Object.entries(taskStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>}</td>
          <td><PriorityChip priority={task.dredz_pm_priority} /></td>
          {!readOnly && <td><div className="task-actions">
            <button className="icon-button" title="Edit" aria-label={`Edit ${task.dredz_pm_name}`} disabled={disabled} onClick={event => { event.stopPropagation(); onEdit(task) }}><Icon name="edit" size={16} /></button>
            <button className="icon-button delete-icon-button" title="Delete" aria-label={`Delete ${task.dredz_pm_name}`} disabled={disabled || deleting} onClick={event => { event.stopPropagation(); setDeletingTask(task); setDeleteError('') }}><Icon name="trash" size={16} /></button>
          </div></td>}
        </tr>
      })}</tbody>
    </table></div>
  </>
}
