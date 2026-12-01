import { useEffect, useState } from 'react'
import { choices, oneOnOneCompletedDays, taskStatuses } from '../config/dataverse'
import { buildOneOnOneTasks } from '../data/delegation'
import { dateLabel, errorMessage, personName, today, updateTaskStatus } from '../data/projects'
import type { Lookups, Project, Task, TaskSaved } from '../data/projects'
import { PriorityChip } from './ui'
import { statusToneOf } from './format'

type Props = {
  projects: Project[]
  tasks: Task[] | null
  tasksError: string
  lookups: Lookups
  personId: string
  personLoading: boolean
  personError: string
  onSelectPerson: (id: string) => void
  onOpenProject: (id: string) => void
  onOpenTask: (id: string) => void
  onTaskChanged: (result: TaskSaved) => void
}

type TaskStatus = NonNullable<Task['dredz_pm_status']>
const taskStatusOptions = Object.keys(taskStatuses).map(Number) as TaskStatus[]

function readMeetingUserId() {
  try { return localStorage.getItem('pm-one-on-one-user-id') ?? '' } catch { return '' }
}

function saveMeetingUserId(id: string) {
  try { localStorage.setItem('pm-one-on-one-user-id', id) } catch { /* Browser storage is unavailable. */ }
}

export function OneOnOneView({ projects, tasks, tasksError, lookups, personId, personLoading, personError, onSelectPerson, onOpenProject, onOpenTask, onTaskChanged }: Props) {
  const [savedMeetingUserId, setSavedMeetingUserId] = useState(readMeetingUserId)
  const [candidatePersonId, setCandidatePersonId] = useState('')
  const [showRecentCompleted, setShowRecentCompleted] = useState(false)
  const [savingStatusId, setSavingStatusId] = useState('')
  const [statusError, setStatusError] = useState('')
  const activeMeetingUsers = lookups.people.filter(user => user.id !== personId)
  const requestedMeetingUserId = activeMeetingUsers.some(user => user.id === savedMeetingUserId) ? savedMeetingUserId : ''
  const data = tasks
    ? buildOneOnOneTasks(tasks, projects, personId, requestedMeetingUserId, showRecentCompleted)
    : undefined
  const meetingUserId = data && requestedMeetingUserId
    && !data.meetingPeople.some(user => user.personId === requestedMeetingUserId)
    ? ''
    : requestedMeetingUserId
  const meetingUsers = data
    ? activeMeetingUsers.filter(user => data.meetingPeople.some(person => person.personId === user.id))
    : activeMeetingUsers
  const meetingSummaries = data?.meetingPeople.filter(summary =>
    meetingUsers.some(user => user.id === summary.personId)) ?? []
  const meetingUser = lookups.peopleNames.find(user => user.id === meetingUserId)

  useEffect(() => {
    saveMeetingUserId(meetingUserId)
  }, [meetingUserId])

  async function changeStatus(task: Task, value: string) {
    const projectId = task._dredz_pm_projectid_value
    const status = taskStatusOptions.find(option => option === Number(value))
    if (!projectId || status === undefined || status === task.dredz_pm_status) return
    setSavingStatusId(task.dredz_task1id)
    setStatusError('')
    try {
      onTaskChanged(await updateTaskStatus(task.dredz_task1id, projectId, status))
    } catch (error) {
      setStatusError(`Could not update the task status. ${errorMessage(error)}`)
    } finally {
      setSavingStatusId('')
    }
  }

  function renderTasks(rows: Task[]) {
    if (!rows.length) return <p className="empty">No tasks to review.</p>
    return <div className="table-scroll"><table>
      <thead><tr><th>Task</th><th>Project</th><th>Due date</th><th>Priority</th><th>Status</th></tr></thead>
      <tbody>{rows.map(task => {
        const project = projects.find(item => item.dredz_project1id === task._dredz_pm_projectid_value)
        const completed = task.dredz_pm_status === choices.done
        const dueDate = task.dredz_pm_duedate?.slice(0, 10)
        const overdue = !completed && dueDate !== undefined && dueDate < today()
        return <tr className={`${completed ? 'delegation-completed' : overdue ? 'delegation-overdue' : ''} clickable-row`} role="button" tabIndex={0} key={task.dredz_task1id} onClick={() => onOpenTask(task.dredz_task1id)} onKeyDown={event => { if (event.key === 'Enter') onOpenTask(task.dredz_task1id) }}>
          <td><button className="link-button task-name-button" onClick={event => { event.stopPropagation(); onOpenTask(task.dredz_task1id) }}>{task.dredz_pm_name}</button></td>
          <td><button className="link-button" disabled={!project} onClick={event => { event.stopPropagation(); if (project) onOpenProject(project.dredz_project1id) }}>{project?.dredz_pm_name ?? '—'}</button></td>
          <td>{dateLabel(task.dredz_pm_duedate)}</td>
          <td><PriorityChip priority={task.dredz_pm_priority} /></td>
          <td><select className={`status-select chip-${statusToneOf(task.dredz_pm_status)}`} aria-label={`Status of task ${task.dredz_pm_name}`} value={task.dredz_pm_status ?? ''} disabled={savingStatusId === task.dredz_task1id} onClick={event => event.stopPropagation()} onChange={event => { event.stopPropagation(); void changeStatus(task, event.target.value) }}>
            {task.dredz_pm_status == null && <option value="">Not set</option>}
            {Object.entries(taskStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></td>
        </tr>
      })}</tbody>
    </table></div>
  }

  if (!personId) {
    return <section className="card my-person-card">
      {personLoading
        ? <p role="status" className="muted">Identifying the signed-in person…</p>
        : <div className="my-person-picker">
          <p>{personError || 'Select who you are to open your 1:1 view.'}</p>
          <label>Who are you?
            <select value={candidatePersonId} onChange={event => setCandidatePersonId(event.target.value)}>
              <option value="">Select a person</option>
              {lookups.people.map(user => <option key={user.id} value={user.id}>{user.name}</option>)}
            </select>
          </label>
          <button disabled={!candidatePersonId} onClick={() => onSelectPerson(candidatePersonId)}>Use this person</button>
        </div>}
    </section>
  }

  return <div className="one-on-one-view">
    {meetingUserId && <section className="card one-on-one-controls">
      <label>Meeting with:
        <select value={meetingUserId} onChange={event => setSavedMeetingUserId(event.target.value)}>
          <option value="">Choose a person</option>
          {meetingUsers.map(user => <option key={user.id} value={user.id}>{user.name}</option>)}
        </select>
      </label>
      <label className="checkbox"><input type="checkbox" checked={showRecentCompleted} onChange={event => setShowRecentCompleted(event.target.checked)} />
        {`Show completed in the last ${oneOnOneCompletedDays} days`}
      </label>
    </section>}
    {statusError && <p className="error" role="alert">{statusError}</p>}
    {tasksError && <p className="error" role="alert">Could not load tasks. {tasksError}</p>}
    {!tasks && !tasksError && <p className="muted" role="status">Loading tasks…</p>}
    {data && (meetingUserId
      ? <div className="one-on-one-sections">
        <section className="card one-on-one-section">
          <div className="card-head"><h2>I delegated to {meetingUser ? personName(meetingUser.name) : 'this user'}</h2><span className="count">{data.delegatedByMe.length}</span></div>
          {renderTasks(data.delegatedByMe)}
        </section>
        <section className="card one-on-one-section">
          <div className="card-head"><h2>{meetingUser ? personName(meetingUser.name) : 'This user'} delegated to me</h2><span className="count">{data.delegatedToMe.length}</span></div>
          {renderTasks(data.delegatedToMe)}
        </section>
      </div>
      : <section className="card one-on-one-section">
        <p>Choose a person you're meeting with</p>
        {!meetingSummaries.length
          ? <p className="empty">No open delegations.</p>
          : <ul className="project-list">{meetingSummaries.map(summary => {
              const person = lookups.people.find(user => user.id === summary.personId)
              if (!person) return null
              return <li className="project-item" key={summary.personId}>
                <button className="project-card" onClick={() => setSavedMeetingUserId(summary.personId)}>
                  <span>{personName(person.name)} — {summary.openCount} open, {summary.overdueCount} overdue</span>
                </button>
              </li>
            })}</ul>}
      </section>)}
  </div>
}
