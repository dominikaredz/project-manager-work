import { useState } from 'react'
import { choiceLabel, choices, projectInactivityDays, projectStages } from '../config/dataverse'
import { personName } from '../data/projects'
import type { Lookups, Project, Task } from '../data/projects'
import { filterMyProjects } from '../data/projectFilters'
import { Icon } from './ui'
import { DeadlineCalendar } from './DeadlineCalendar'
import type { IconName } from './ui'
import { projectsWithoutActivity } from '../data/projectTimeline'
import { dashboardProjectCounts, dashboardTaskCounts } from '../data/dashboard'
import type { ProjectAttentionFilter } from '../data/projectFilters'

export type DashboardScope = 'mine' | 'all'

export function Dashboard({ projects, projectsLoading, tasks, tasksError, lookups, scope, onScope, personId, personLoading, personError, onSelectPerson, onOpenProject, onOpenTask, onOpenTaskDue, onOpenProjectAttention, onAddUpdate, escalationProjectIds, escalationsReady }: {
  projects: Project[]; projectsLoading: boolean; tasks: Task[] | null; tasksError: string; lookups: Lookups
  scope: DashboardScope; onScope: (scope: DashboardScope) => void
  personId: string; personLoading: boolean; personError: string; onSelectPerson: (id: string) => void
  onOpenProject: (id: string) => void; onOpenTask: (id: string) => void
  onOpenTaskDue: (due: 'overdue' | 'thisWeek') => void
  onOpenProjectAttention: (attention: Exclude<ProjectAttentionFilter, ''>) => void
  onAddUpdate: (projectId: string) => void
  escalationProjectIds: ReadonlySet<string>
  escalationsReady: boolean
}) {
  const [candidatePersonId, setCandidatePersonId] = useState('')
  const mine = scope === 'mine'
  const person = lookups.peopleNames.find(item => item.id === personId)
  const firstName = person ? personName(person.name).split(/\s+/)[0] : ''

  const scopedProjects = mine ? filterMyProjects(projects, personId, tasks ?? []) : projects
  const inactiveProjects = projectsWithoutActivity(scopedProjects)
  const projectIds = new Set(scopedProjects.map(project => project.dredz_project1id))
  const projectTasks = (tasks ?? []).filter(task => task._dredz_pm_projectid_value && projectIds.has(task._dredz_pm_projectid_value))
  // W zakresie „Moje” statystyki i terminy dotyczą zadań przypisanych do mnie; postęp projektów liczy wszystkie zadania projektu.
  const focusTasks = mine ? projectTasks.filter(task => task._dredz_pm_owner_value === personId) : projectTasks
  const openTasks = focusTasks.filter(task => task.dredz_pm_status !== choices.done)
  const taskCounts = dashboardTaskCounts(focusTasks)
  const projectCounts = dashboardProjectCounts(scopedProjects, escalationProjectIds)
  const projectsReady = !projectsLoading && (!mine || Boolean(tasks))
  const tasksReady = projectsReady && Boolean(tasks)
  const stats: { label: string; value: number | null; hint: string; icon: IconName; tone: string; onClick: () => void }[] = [
    { label: 'Overdue', value: tasksReady ? taskCounts.overdue : null, hint: 'Open tasks', icon: 'calendar', tone: 'danger', onClick: () => onOpenTaskDue('overdue') },
    { label: 'Due this week', value: tasksReady ? taskCounts.thisWeek : null, hint: 'Open tasks, including overdue', icon: 'clock', tone: 'info', onClick: () => onOpenTaskDue('thisWeek') },
    { label: 'Projects without activity', value: projectsReady ? projectCounts.inactive : null, hint: `Over ${projectInactivityDays} days`, icon: 'folder', tone: 'warning', onClick: () => onOpenProjectAttention('inactive') },
    { label: 'Escalations', value: projectsReady && escalationsReady ? projectCounts.escalations : null, hint: 'Latest project update', icon: 'alert', tone: 'danger', onClick: () => onOpenProjectAttention('escalation') },
  ]

  const sortedProjects = [...scopedProjects]
    .sort((left, right) => Number(right.dredz_pm_pinned ?? false) - Number(left.dredz_pm_pinned ?? false)
      || (left.dredz_pm_enddate ?? '9999').localeCompare(right.dredz_pm_enddate ?? '9999'))
  const progress = sortedProjects.slice(0, 5).map(project => {
      const own = projectTasks.filter(task => task._dredz_pm_projectid_value === project.dredz_project1id)
      const done = own.filter(task => task.dredz_pm_status === choices.done).length
      return { project, total: own.length, done, percent: own.length ? Math.round(done / own.length * 100) : 0, owned: project._dredz_pm_owner_value === personId }
    })

  const projectName = (id?: string) => projects.find(project => project.dredz_project1id === id)?.dredz_pm_name ?? '—'

  const scopeSwitch = <div className="segmented" role="group" aria-label="Dashboard scope">
    <button className={mine ? 'active' : ''} aria-pressed={mine} onClick={() => onScope('mine')}>My projects</button>
    <button className={mine ? '' : 'active'} aria-pressed={!mine} onClick={() => onScope('all')}>All projects</button>
  </div>

  const header = <div className="dash-header">
    <div>
      <h2 className="dash-greeting">{mine && firstName ? `Hi, ${firstName}` : mine ? 'My work' : 'Team overview'}</h2>
      <p className="muted">{mine ? 'Projects you own or have open tasks in.' : 'All active projects of the team.'}</p>
    </div>
    {scopeSwitch}
  </div>

  if (mine && !personId) {
    return <div className="dashboard">
      {header}
      <section className="card dash-identify">
        {personLoading
          ? <p role="status" className="muted">Identifying the signed-in person…</p>
          : <>
            <p>{personError || 'Select who you are to see your projects.'}</p>
            <div className="my-person-picker">
              <label>Who are you?
                <select value={candidatePersonId} onChange={event => setCandidatePersonId(event.target.value)}>
                  <option value="">Select a person</option>
                  {lookups.people.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
              <div className="actions">
                <button disabled={!candidatePersonId} onClick={() => onSelectPerson(candidatePersonId)}>Use this person</button>
                <button className="secondary" onClick={() => onScope('all')}>Show all projects</button>
              </div>
            </div>
          </>}
      </section>
    </div>
  }

  return <div className="dashboard">
    {header}
    {tasksError && <div className="error" role="alert">Could not load tasks. {tasksError}</div>}
    <div className="stat-grid">
      {stats.map(stat => <button type="button" className="card stat-card stat-card-button" key={stat.label} disabled={stat.value === null} onClick={stat.onClick}>
        <span className={`stat-icon tone-${stat.tone}`}><Icon name={stat.icon} size={20} /></span>
        <span className="stat-card-body"><span className="stat-label">{stat.label}</span><span className="stat-value">{stat.value ?? '–'}</span><span className="stat-hint">{stat.hint}</span></span>
      </button>)}
    </div>

    <div className="dash-grid">
      <section className="card dash-progress">
        <div className="card-head"><h2>{mine ? 'My project progress' : 'Project progress'}</h2><button className="link-button" onClick={() => onOpenProject('')}>View all <Icon name="arrowRight" size={14} /></button></div>
        {tasks && !progress.length && <div className="empty"><p>{mine ? "You don't have any active projects yet." : 'No active projects.'}</p>
          {mine && <button className="secondary" onClick={() => onScope('all')}>Show all projects</button>}</div>}
        <ul className="progress-list">{progress.map(({ project, total, done, percent, owned }) => <li key={project.dredz_project1id}>
          <button className="progress-row" onClick={() => onOpenProject(project.dredz_project1id)}>
            <span className="progress-name">{project.dredz_pm_pinned && <span className="pin"><Icon name="star" size={12} /></span>}{project.dredz_pm_name}
              {escalationProjectIds.has(project.dredz_project1id) && <span className="chip chip-danger escalation-project-chip">Escalation</span>}
              {mine && <span className={`chip ${owned ? 'chip-brand' : 'chip-neutral'} role-chip`}>{owned ? 'Owner' : 'Contributor'}</span>}</span>
            <span className="progress-meta">{choiceLabel(projectStages, project.dredz_pm_stage)} · {done}/{total} tasks</span>
            <span className="bar"><span style={{ width: `${percent}%` }} /></span>
            <span className="progress-percent">{percent}%</span>
          </button>
        </li>)}</ul>
      </section>

      <DeadlineCalendar title={mine ? 'My upcoming deadlines' : 'Upcoming deadlines'} tasks={openTasks} projectName={projectName} onOpenTask={onOpenTask} />

      <section className="card dash-inactive">
        <div className="card-head"><div><h2>Projects without activity</h2><p className="muted">{inactiveProjects.length} beyond the {projectInactivityDays}-day threshold</p></div></div>
        {!projectsReady ? !tasksError && <p className="muted" role="status">Loading projects…</p>
          : !inactiveProjects.length
          ? <p className="empty">All projects have recent activity.</p>
          : <ul className="inactive-project-list">{inactiveProjects.map(({ project, days }) => <li key={project.dredz_project1id}>
            <button type="button" className="inactive-project-name" onClick={() => onOpenProject(project.dredz_project1id)}>{project.dredz_pm_name}
              {escalationProjectIds.has(project.dredz_project1id) && <span className="chip chip-danger escalation-project-chip">Escalation</span>}</button>
            <span className="muted">{days === undefined ? 'No activity recorded' : `No activity for ${days} days`}</span>
            <button type="button" className="secondary" onClick={() => onAddUpdate(project.dredz_project1id)}>Add update</button>
          </li>)}</ul>}
      </section>
    </div>
  </div>
}
