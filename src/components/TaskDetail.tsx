import { useEffect, useState } from 'react'
import { choices, taskStatuses } from '../config/dataverse'
import { deleteTask, errorMessage, loadTask, lookupName, personName, updateTaskStatus } from '../data/projects'
import type { Lookups, Project, Task, TaskSaved } from '../data/projects'
import { Icon, PriorityChip } from './ui'
import { statusToneOf } from './format'

type Props = {
  taskId: string
  projects: Project[]
  lookups: Lookups
  revision: number
  disabled: boolean
  onClose: () => void
  onOpenProject: (id: string) => void
  onEdit: (task: Task) => void
  onChanged: (result: TaskSaved) => void
  onDeleted: (result: TaskSaved) => void
}

function dateTimeLabel(value?: string) {
  if (!value) return '—'
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date)
}

export function TaskDetail({ taskId, projects, lookups, revision, disabled, onClose, onOpenProject, onEdit, onChanged, onDeleted }: Props) {
  const [task, setTask] = useState<Task | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusError, setStatusError] = useState('')
  const [savingStatus, setSavingStatus] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  useEffect(() => {
    let active = true
    loadTask(taskId).then(row => {
      if (active) { setTask(row); setLoading(false) }
    }).catch(error => {
      if (active) { setError(errorMessage(error)); setLoading(false) }
    })
    return () => { active = false }
  }, [taskId, revision])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    document.body.classList.add('task-detail-open')
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.classList.remove('task-detail-open')
    }
  }, [onClose])

  async function changeStatus(value: string) {
    if (!task?._dredz_pm_projectid_value) return
    const status = Object.keys(taskStatuses).map(Number).find(option => option === Number(value))
    if (status === undefined || status === task.dredz_pm_status) return
    setSavingStatus(true)
    setStatusError('')
    try {
      const result = await updateTaskStatus(task.dredz_task1id, task._dredz_pm_projectid_value, status as NonNullable<Task['dredz_pm_status']>)
      setTask(previous => previous ? { ...previous, dredz_pm_status: status as NonNullable<Task['dredz_pm_status']>, modifiedon: new Date().toISOString() } : previous)
      onChanged(result)
    } catch (error) {
      setStatusError(`Could not update the task status. ${errorMessage(error)}`)
    } finally {
      setSavingStatus(false)
    }
  }

  async function removeTask() {
    if (!task?._dredz_pm_projectid_value) return
    setDeleting(true)
    setDeleteError('')
    try {
      const result = await deleteTask(task.dredz_task1id, task._dredz_pm_projectid_value)
      onDeleted(result)
      onClose()
    } catch (error) {
      setDeleteError(`Could not delete the task. ${errorMessage(error)}`)
    } finally {
      setDeleting(false)
    }
  }

  const project = task ? projects.find(item => item.dredz_project1id === task._dredz_pm_projectid_value) : undefined
  const dueDate = task?.dredz_pm_duedate?.slice(0, 10)
  const today = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`
  const dueSoon = dueDate && dueDate >= today && dueDate <= (() => {
    const date = new Date(`${today}T12:00:00`)
    date.setDate(date.getDate() + 2)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  })()
  const overdue = Boolean(dueDate && task?.dredz_pm_status !== choices.done && dueDate < today)

  return <div className="task-detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <aside className="task-detail" role="dialog" aria-modal="true" aria-label={task?.dredz_pm_name ?? 'Task details'}>
      <div className="task-detail-head">
        <div>
          {loading ? <h2>Loading task…</h2> : <h2>{task?.dredz_pm_name ?? 'Task unavailable'}</h2>}
          {task && <div className="task-detail-badges">
            <select className={`status-select chip-${statusToneOf(task.dredz_pm_status)}`} aria-label={`Status of task ${task.dredz_pm_name}`} value={task.dredz_pm_status ?? ''} disabled={disabled || savingStatus} onChange={event => { void changeStatus(event.target.value) }}>
              {task.dredz_pm_status == null && <option value="">Not set</option>}
              {Object.entries(taskStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <PriorityChip priority={task.dredz_pm_priority} />
          </div>}
        </div>
        <button className="icon-button" type="button" aria-label="Close task details" onClick={onClose}><Icon name="x" /></button>
      </div>

      {loading && <p className="muted" role="status">Loading task details…</p>}
      {error && <div className="error" role="alert">Could not load the task. {error}</div>}
      {statusError && <p className="error" role="alert">{statusError}</p>}

      {task && <>
        <dl className="task-detail-fields">
          <div><dt>Project</dt><dd>{project ? <button className="link-button" onClick={() => onOpenProject(project.dredz_project1id)}>{project.dredz_pm_name}</button> : '—'}</dd></div>
          <div><dt>Assignee</dt><dd>{lookupName(lookups.peopleNames, task._dredz_pm_owner_value) === '—' ? 'Unassigned' : personName(lookupName(lookups.peopleNames, task._dredz_pm_owner_value))}</dd></div>
          <div><dt>Requester</dt><dd>{lookupName(lookups.peopleNames, task._dredz_pm_requestedby_value) === '—' ? '—' : personName(lookupName(lookups.peopleNames, task._dredz_pm_requestedby_value))}</dd></div>
          <div><dt>Due date</dt><dd>
            {task.dredz_pm_duedate ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${dueDate}T12:00:00`)) : '—'}
            {overdue && <span className="task-detail-tone overdue">overdue</span>}
            {!overdue && dueSoon && <span className="task-detail-tone due-soon">due soon</span>}
          </dd></div>
          <div><dt>Estimated hours</dt><dd>{task.dredz_pm_estimatedhours == null ? '—' : task.dredz_pm_estimatedhours}</dd></div>
          <div><dt>Created</dt><dd>{dateTimeLabel(task.createdon)}</dd></div>
          <div><dt>Last modified</dt><dd>{dateTimeLabel(task.modifiedon)}</dd></div>
        </dl>
        <div className="task-detail-description"><h3>Description</h3><p>{task.dredz_pm_description ? task.dredz_pm_description : '—'}</p></div>

        {confirmDelete
          ? <section className="delete-confirmation" role="alertdialog" aria-label="Confirm task deletion">
            <p>Delete task “{task.dredz_pm_name}”? This action cannot be undone.</p>
            {deleteError && <p className="error" role="alert">{deleteError}</p>}
            <div className="actions">
              <button className="danger-button" disabled={disabled || deleting} onClick={() => void removeTask()}>{deleting ? 'Deleting…' : 'Delete task'}</button>
              <button className="secondary" disabled={deleting} onClick={() => { setConfirmDelete(false); setDeleteError('') }}>Cancel</button>
            </div>
          </section>
          : <div className="task-detail-actions">
            <button disabled={disabled} onClick={() => onEdit(task)}><Icon name="edit" size={15} />Edit</button>
            <button className="delete-button" disabled={disabled} onClick={() => setConfirmDelete(true)}><Icon name="trash" size={15} />Delete</button>
            <button className="secondary" onClick={onClose}>Close</button>
          </div>}
      </>}
    </aside>
  </div>
}
