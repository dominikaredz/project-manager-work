import { useState } from 'react'
import { projectInactivityDays, projectStages, taskPriorities, taskStatuses } from '../config/dataverse'
import { dateLabel, errorMessage, personName, updateTaskStatus } from '../data/projects'
import type { Lookups, Project, Task, TaskSaved } from '../data/projects'
import { daysSinceActivity, groupMyTasks } from '../data/myTasks'
import { summarizeProjectTasks } from '../data/projectDetails'
import { Icon, PriorityChip } from './ui'
import { statusToneOf } from './format'
import { FilterBar } from './FilterBar'
import { emptyTaskFilters, filterTasks, filterTasksByKanbanScope, NO_OWNER_FILTER, OPEN_TASKS_FILTER, taskFilterCount } from '../data/taskFilters'
import type { KanbanScope, TaskFilters } from '../data/taskFilters'
import { KanbanBoard } from './KanbanBoard'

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
  onShowAllProjects: () => void
  onTaskChanged: (result: TaskSaved) => void
  mode: 'list' | 'board'
  scope: KanbanScope
  onScope: (scope: KanbanScope) => void
  filters: TaskFilters
  onFilters: (filters: TaskFilters) => void
  disabled: boolean
}

type TaskStatus = NonNullable<Task['dredz_pm_status']>

const taskStatusOptions = Object.keys(taskStatuses).map(Number) as TaskStatus[]

export function MyTasksView({ projects, tasks, tasksError, lookups, personId, personLoading, personError, onSelectPerson, onOpenProject, onOpenTask, onShowAllProjects, onTaskChanged, mode, scope, onScope, filters: taskFilters, onFilters, disabled }: Props) {
  const [changingPerson, setChangingPerson] = useState(false)
  const [candidatePersonId, setCandidatePersonId] = useState('')
  const [savingStatusId, setSavingStatusId] = useState('')
  const [statusError, setStatusError] = useState('')
  const person = lookups.peopleNames.find(item => item.id === personId)
  const projectIds = new Set(projects.map(project => project.dredz_project1id))
  const baseTasks = (tasks ?? []).filter(task => task._dredz_pm_projectid_value && projectIds.has(task._dredz_pm_projectid_value))
  const scopedTasks = filterTasksByKanbanScope(baseTasks, projects, baseTasks, scope, personId)
  const filteredTasks = filterTasks(scopedTasks, taskFilters)
  const taskSections = scope === 'mineTasks' ? groupMyTasks(filteredTasks, projects, personId) : null
  const groupedIds = new Set(taskSections ? Object.values(taskSections).flat().map(task => task.dredz_task1id) : [])
  const otherTasks = taskSections ? filteredTasks.filter(task => !groupedIds.has(task.dredz_task1id)) : []
  const ownedProjects = personId ? projects.filter(project => project._dredz_pm_owner_value === personId) : []
  const taskSummary = summarizeProjectTasks(filteredTasks)
  let percent = 0
  const donut = Object.entries(taskStatuses).map(([status, label]) => {
    const value = taskSummary.byStatus[Number(status)] ?? 0
    const start = percent
    percent += filteredTasks.length ? value / filteredTasks.length * 100 : 0
    return { status: Number(status), label, value, start, end: percent }
  })
  const gradient = filteredTasks.length
    ? `conic-gradient(${donut.map(slice => `var(--fill-${statusToneOf(slice.status)}) ${slice.start}% ${slice.end}%`).join(', ')})`
    : 'conic-gradient(var(--border) 0 100%)'

  function updateTaskFilter<K extends keyof TaskFilters>(key: K, value: TaskFilters[K]) {
    const next = { ...taskFilters, [key]: value }
    onFilters(next)
  }
  function clearTaskFilters() {
    const next = emptyTaskFilters()
    onFilters(next)
  }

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

  function renderTaskSection(title: string, sectionTasks: Task[], overdue = false) {
    if (!sectionTasks.length) return null
    return <section className={`card my-task-section ${overdue ? 'my-task-overdue' : ''}`} key={title}>
      <div className="card-head"><h2>{title}</h2><span className="count">{sectionTasks.length}</span></div>
      <div className="table-scroll"><table>
        <thead><tr><th>Task</th><th>Project</th><th>Due date</th><th>Priority</th><th>Status</th></tr></thead>
        <tbody>{sectionTasks.map(task => {
          const project = projects.find(item => item.dredz_project1id === task._dredz_pm_projectid_value)
          return <tr className="clickable-row" role="button" tabIndex={0} key={task.dredz_task1id} onClick={() => onOpenTask(task.dredz_task1id)} onKeyDown={event => { if (event.key === 'Enter') onOpenTask(task.dredz_task1id) }}>
            <td><button className="link-button task-name-button" onClick={event => { event.stopPropagation(); onOpenTask(task.dredz_task1id) }}>{task.dredz_pm_name}</button></td>
            <td><button className="link-button" disabled={!project} onClick={event => { event.stopPropagation(); if (project) onOpenProject(project.dredz_project1id) }}>{project?.dredz_pm_name ?? '—'}</button></td>
            <td>{dateLabel(task.dredz_pm_duedate)}</td>
            <td><PriorityChip priority={task.dredz_pm_priority} /></td>
            <td><select className={`status-select chip-${statusToneOf(task.dredz_pm_status)}`} aria-label={`Status of task ${task.dredz_pm_name}`} value={task.dredz_pm_status ?? ''} disabled={disabled || savingStatusId === task.dredz_task1id} onClick={event => event.stopPropagation()} onChange={event => { event.stopPropagation(); void changeStatus(task, event.target.value) }}>
              {task.dredz_pm_status == null && <option value="">Not set</option>}
              {Object.entries(taskStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></td>
          </tr>
        })}</tbody>
      </table></div>
    </section>
  }

  return <div className="my-tasks-view">
    <section className="card my-person-card">
      {personId && person && !changingPerson
        ? <div className="my-person-current"><span>Tasks for <strong>{personName(person.name)}</strong></span><button className="link-button" onClick={() => { setCandidatePersonId(personId); setChangingPerson(true) }}>Change person</button></div>
        : personLoading && !changingPerson
          ? <p role="status" className="muted">Identifying the signed-in person…</p>
          : <div className="my-person-picker">
            <label>Who are you?
              <select value={candidatePersonId} onChange={event => setCandidatePersonId(event.target.value)}>
                <option value="">Select a person</option>
                {lookups.people.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <div className="actions">
              <button disabled={!candidatePersonId} onClick={() => {
                onSelectPerson(candidatePersonId)
                setChangingPerson(false)
              }}>Use this person</button>
              {personId && <button className="secondary" onClick={() => setChangingPerson(false)}>Cancel</button>}
            </div>
            {!personId && personError && <p className="error" role="alert">{personError}</p>}
            {!personId && !personError && !lookups.people.length && <p className="muted">No active organization users are available to assign.</p>}
          </div>}
    </section>

    <>
      <section className="card task-filter-card">
        <div className="segmented kanban-scope" role="group" aria-label="Task scope">
          <button className={scope === 'mineTasks' ? 'active' : ''} aria-pressed={scope === 'mineTasks'} disabled={!personId} onClick={() => onScope('mineTasks')}>My tasks</button>
          <button className={scope === 'mineProjects' ? 'active' : ''} aria-pressed={scope === 'mineProjects'} disabled={!personId} onClick={() => onScope('mineProjects')}>My projects</button>
          <button className={scope === 'allProjects' ? 'active' : ''} aria-pressed={scope === 'allProjects'} onClick={() => onScope('allProjects')}>All projects</button>
        </div>
        <FilterBar
          storageKey="pm-task-filter-panel"
          searchLabel="Search tasks"
          searchPlaceholder="Search tasks…"
          searchValue={taskFilters.search}
          onSearchChange={value => updateTaskFilter('search', value)}
          activeFilterCount={taskFilterCount(taskFilters)}
          onClear={clearTaskFilters}
          chips={[
            ...(taskFilters.search ? [{ key: 'search', label: `Search: ${taskFilters.search}`, onRemove: () => updateTaskFilter('search', '') }] : []),
            ...(taskFilters.status ? [{ key: 'status', label: taskFilters.status === OPEN_TASKS_FILTER ? 'Open tasks' : taskStatuses[Number(taskFilters.status) as keyof typeof taskStatuses] ?? 'Status', onRemove: () => updateTaskFilter('status', '') }] : []),
            ...(taskFilters.priority ? [{ key: 'priority', label: taskPriorities[Number(taskFilters.priority) as keyof typeof taskPriorities] ?? 'Priority', onRemove: () => updateTaskFilter('priority', '') }] : []),
            ...(taskFilters.ownerId ? [{ key: 'owner', label: taskFilters.ownerId === NO_OWNER_FILTER ? 'Unassigned' : lookups.peopleNames.find(person => person.id === taskFilters.ownerId)?.name ?? 'Assignee', onRemove: () => updateTaskFilter('ownerId', '') }] : []),
            ...(taskFilters.requestedById ? [{ key: 'requester', label: lookups.peopleNames.find(person => person.id === taskFilters.requestedById)?.name ?? 'Requester', onRemove: () => updateTaskFilter('requestedById', '') }] : []),
            ...(taskFilters.projectId ? [{ key: 'project', label: projects.find(project => project.dredz_project1id === taskFilters.projectId)?.dredz_pm_name ?? 'Project', onRemove: () => updateTaskFilter('projectId', '') }] : []),
            ...(taskFilters.due ? [{ key: 'due', label: { overdue: 'Overdue', thisWeek: 'This week', nextWeek: 'Next week', noDueDate: 'No due date' }[taskFilters.due], onRemove: () => updateTaskFilter('due', '') }] : []),
          ]}
          panel={<>
            <label>Status
              <select aria-label="Filter tasks by status" value={taskFilters.status} onChange={event => updateTaskFilter('status', event.target.value)}>
                <option value="">All statuses</option>
                <option value={OPEN_TASKS_FILTER}>Open tasks</option>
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
                {lookups.people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
              </select>
            </label>
            <label>Requester
              <select aria-label="Filter tasks by requester" value={taskFilters.requestedById} onChange={event => updateTaskFilter('requestedById', event.target.value)}>
                <option value="">Everyone</option>
                {lookups.people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
              </select>
            </label>
            <label>Project
              <select aria-label="Filter tasks by project" value={taskFilters.projectId} onChange={event => updateTaskFilter('projectId', event.target.value)}>
                <option value="">All projects</option>
                {projects.map(project => <option key={project.dredz_project1id} value={project.dredz_project1id}>{project.dredz_pm_name}</option>)}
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
      {statusError && <p className="error" role="alert">{statusError}</p>}
      {tasksError && <p className="error" role="alert">Could not load tasks. {tasksError}</p>}
      {!tasks && !tasksError && <p className="muted" role="status">Loading your tasks…</p>}
      {tasks && mode === 'list' && <section className="card task-summary">
        <div className="card-head"><h2>Tasks by status</h2></div>
        <div className="donut-wrap">
          <div className="donut" style={{ background: gradient }}><div><strong>{filteredTasks.length}</strong><span>tasks</span></div></div>
          <ul className="legend">{donut.map(slice => <li key={slice.status}>
            <span className={`dot tone-bg-${statusToneOf(slice.status)}`} />{slice.label}<strong>{slice.value}</strong>
          </li>)}</ul>
        </div>
      </section>}
      {tasks && (mode === 'board'
        ? <KanbanBoard projects={projects} tasks={filteredTasks} lookups={lookups} projectFilter={taskFilters.projectId} disabled={disabled} onOpenTask={onOpenTask} onChanged={onTaskChanged} />
        : !filteredTasks.length ? <p className="empty">No tasks match the selected scope and filters.</p>
          : taskSections ? <>
            {renderTaskSection('Overdue', taskSections.overdue, true)}
            {renderTaskSection('This week', taskSections.thisWeek)}
            {renderTaskSection('Next week', taskSections.nextWeek)}
            {renderTaskSection('Later', taskSections.later)}
            {renderTaskSection('No due date', taskSections.noDueDate)}
            {renderTaskSection('Other tasks', otherTasks)}
          </> : renderTaskSection('Tasks', filteredTasks))}

      {mode === 'list' && scope === 'mineTasks' && personId && <section className="my-owned-projects">
        <h2>My projects</h2>
        {!ownedProjects.length
          ? <div className="empty project-filter-empty"><p>You don't have any assigned projects yet.</p><button className="secondary" onClick={onShowAllProjects}>Show all projects</button></div>
          : <div className="card table-scroll"><table>
            <thead><tr><th>Project</th><th>Stage</th><th>Last activity</th></tr></thead>
            <tbody>{ownedProjects.map(project => {
              const days = daysSinceActivity(project.dredz_pm_lastactivity)
              return <tr className="clickable-row" role="button" tabIndex={0} key={project.dredz_project1id} onClick={() => onOpenProject(project.dredz_project1id)} onKeyDown={event => { if (event.key === 'Enter') onOpenProject(project.dredz_project1id) }}>
                <td><button className="link-button task-name-button" onClick={event => { event.stopPropagation(); onOpenProject(project.dredz_project1id) }}>{project.dredz_pm_name}</button></td>
                <td>{project.dredz_pm_stage == null ? 'Not set' : projectStages[project.dredz_pm_stage] ?? 'Unknown stage'}</td>
                <td>
                  {dateLabel(project.dredz_pm_lastactivity)}
                  {days !== undefined && days > projectInactivityDays && <span className="my-project-stalled"><Icon name="clock" size={14} />No activity for {days} days</span>}
                </td>
              </tr>
            })}</tbody>
          </table></div>}
      </section>}
    </>
  </div>
}
