import { useEffect, useState } from 'react'
import { getContext } from '@microsoft/power-apps/app'
import { ProjectForm } from './components/ProjectForm'
import { ProjectLifecyclePanel } from './components/ProjectLifecyclePanel'
import { ProjectList } from './components/ProjectList'
import { MyTasksView } from './components/MyTasksView'
import { OneOnOneView } from './components/OneOnOneView'
import { DelegateTaskForm } from './components/DelegateTaskForm'
import { TaskForm } from './components/TaskForm'
import { TaskList } from './components/TaskList'
import { DictionariesView } from './components/DictionariesView'
import { Dashboard } from './components/Dashboard'
import type { DashboardScope } from './components/Dashboard'
import { FilterBar } from './components/FilterBar'
import { TaskDetail } from './components/TaskDetail'
import { ProjectDetail } from './components/ProjectDetail'
import { ActivityForm } from './components/ActivityForm'
import { PipelineBoard } from './components/PipelineBoard'
import { InsightsView } from './components/InsightsView'
import { IdeasView } from './components/IdeasView'
import { CopilotAgentView } from './components/CopilotAgentView'
import { TeamWorkload } from './components/TeamWorkload'
import { Icon, Modal } from './components/ui'
import type { IconName } from './components/ui'
import { errorMessage, findSystemUser, loadAllTasks, loadLatestProjectActivityKinds, loadLookups, loadProjects, loadProjectStageChanges, moveProjectToStage, today, updateLastActivity } from './data/projects'
import type { Lookups, Project, ProjectInput, SignedInIdentity, Task, TaskSaved } from './data/projects'
import { findTeamProject } from './data/delegation'
import { choices, clientCountries, ideaStageValue, openProjectStages, productCategories, projectKinds, projectStages, projectStateCodes, teamProjectName } from './config/dataverse'
import type { DictionaryProject } from './data/dictionaries'
import { CLIENT_NO_COUNTRY_FILTER, emptyProjectFilters, filterMyProjects, filterProjects, filterProjectsByAttention, hasProjectFilters, INTERNAL_NO_CLIENT_FILTER, NO_PROJECT_FILTER } from './data/projectFilters'
import type { ProjectAttentionFilter, ProjectFilters } from './data/projectFilters'
import { projectInsightFilterForGroup, quarterLabel } from './data/projectInsights'
import { closedProjectStageDates, projectIdsWithLatestEscalation } from './data/projectTimeline'
import { updateIdeaStage } from './data/ideas'
import { loadAppMembers, selectAppMembers } from './data/appMembers'
import type { Idea } from './data/ideas'
import { createTasksFromTemplates, loadTaskTemplates, matchTaskTemplatesByCategory } from './data/taskTemplates'
import type { TaskTemplateCreationSummary } from './data/taskTemplates'
import { emptyTaskFilters, OPEN_TASKS_FILTER } from './data/taskFilters'
import type { KanbanScope, TaskFilters } from './data/taskFilters'
import './App.css'

type View = 'dashboard' | 'projects' | 'insights' | 'ideas' | 'tasks' | 'team' | 'catalog'
type Theme = 'dark' | 'light'
type ProjectScope = 'mine' | 'all'
type TaskMode = 'list' | 'board'

const tabs: { id: View; label: string; icon: IconName; subtitle: string }[] = [
  { id: 'dashboard', label: 'Home', icon: 'home', subtitle: 'Your projects and tasks at a glance' },
  { id: 'tasks', label: 'Tasks', icon: 'check', subtitle: 'Tasks across active projects' },
  { id: 'projects', label: 'Projects', icon: 'folder', subtitle: 'Active projects, tasks, and owners' },
  { id: 'ideas', label: 'Ideas', icon: 'book', subtitle: 'Backlog of ideas and potential projects' },
  { id: 'team', label: 'Team', icon: 'users', subtitle: 'Team workload and 1:1' },
  { id: 'insights', label: 'Insights', icon: 'chart', subtitle: 'Project value and outcomes' },
  { id: 'catalog', label: 'Catalog', icon: 'catalog', subtitle: 'Clients, products, and task templates' },
]

function taskTemplateSummaryText(summary: TaskTemplateCreationSummary) {
  const taskLabel = summary.created === 1 ? 'task' : 'tasks'
  const duplicateLabel = summary.skipped === 1 ? 'duplicate' : 'duplicates'
  const message = `${summary.created} ${taskLabel} added; ${summary.skipped} ${duplicateLabel} skipped.`
  return summary.errors.length ? `${message} Issues: ${summary.errors.join(' ')}` : message
}

function projectFilterStorageKey(archived: boolean) {
  return `pm-project-filters-${archived ? 'archive' : 'active'}`
}

function readProjectFilters(archived: boolean): ProjectFilters {
  const defaults = emptyProjectFilters()
  try {
    const saved = localStorage.getItem(projectFilterStorageKey(archived))
    if (!saved) return defaults
    const value = JSON.parse(saved) as Partial<ProjectFilters>
    return {
      search: typeof value.search === 'string' ? value.search : defaults.search,
      stage: typeof value.stage === 'string' ? value.stage : defaults.stage,
      stageGroup: typeof value.stageGroup === 'string' ? value.stageGroup : defaults.stageGroup,
      kind: typeof value.kind === 'string' ? value.kind : defaults.kind,
      clientId: typeof value.clientId === 'string' ? value.clientId : defaults.clientId,
      country: typeof value.country === 'string' ? value.country : defaults.country,
      productCategory: typeof value.productCategory === 'string' ? value.productCategory : defaults.productCategory,
      productId: typeof value.productId === 'string' ? value.productId : defaults.productId,
      ownerId: typeof value.ownerId === 'string' ? value.ownerId : defaults.ownerId,
      closedQuarter: typeof value.closedQuarter === 'string' ? value.closedQuarter : defaults.closedQuarter,
      attention: value.attention === 'inactive' || value.attention === 'escalation' ? value.attention : '',
    }
  } catch {
    return defaults
  }
}

function saveProjectFilters(archived: boolean, filters: ProjectFilters) {
  try { localStorage.setItem(projectFilterStorageKey(archived), JSON.stringify(filters)) } catch { /* Browser storage is unavailable. */ }
}

function initialProjectScope(): ProjectScope {
  try { return localStorage.getItem('pm-project-scope') === 'all' ? 'all' : 'mine' } catch { return 'mine' }
}

function initialTheme(): Theme {
  try { return localStorage.getItem('pm-theme') === 'light' ? 'light' : 'dark' } catch { return 'dark' }
}

function initialKanbanScope(): KanbanScope {
  try {
    const value = localStorage.getItem('pm-kanban-scope')
    return value === 'mineTasks' || value === 'mineProjects' || value === 'allProjects' ? value : 'mineTasks'
  } catch { return 'mineTasks' }
}

function initialTaskMode(): TaskMode {
  try { return localStorage.getItem('pm-task-mode') === 'board' ? 'board' : 'list' } catch { return 'list' }
}

function readTaskFilters(): TaskFilters {
  try {
    const value = JSON.parse(localStorage.getItem('pm-task-filters') ?? localStorage.getItem('pm-task-filters-my-tasks') ?? '{}') as Partial<TaskFilters>
    return {
      search: typeof value.search === 'string' ? value.search : '',
      status: typeof value.status === 'string' ? value.status : '',
      priority: typeof value.priority === 'string' ? value.priority : '',
      ownerId: typeof value.ownerId === 'string' ? value.ownerId : '',
      requestedById: typeof value.requestedById === 'string' ? value.requestedById : '',
      projectId: typeof value.projectId === 'string' ? value.projectId : '',
      due: value.due === 'overdue' || value.due === 'thisWeek' || value.due === 'nextWeek' || value.due === 'noDueDate' ? value.due : '',
    }
  } catch { return emptyTaskFilters() }
}

function App() {
  const [linkedProjectId] = useState(() => new URLSearchParams(window.location.search).get('project') ?? '')
  const [view, setView] = useState<View>(() => linkedProjectId ? 'tasks' : 'dashboard')
  const [theme, setTheme] = useState<Theme>(initialTheme)
  const [projects, setProjects] = useState<Project[]>([])
  const [lookups, setLookups] = useState<Lookups | null>(null)
  const [membersWarning, setMembersWarning] = useState(false)
  const [selectedId, setSelectedId] = useState('')
  const [kanbanScope, setKanbanScope] = useState<KanbanScope>(() => linkedProjectId ? 'allProjects' : initialKanbanScope())
  const [taskMode, setTaskMode] = useState<TaskMode>(() => linkedProjectId ? 'board' : initialTaskMode())
  const [taskFilters, setTaskFilters] = useState<TaskFilters>(() => linkedProjectId ? { ...emptyTaskFilters(), projectId: linkedProjectId } : readTaskFilters())
  const [projectMode, setProjectMode] = useState<'list' | 'pipeline'>('list')
  const [copilotOpen, setCopilotOpen] = useState(false)
  const [copilotStarted, setCopilotStarted] = useState(false)
  const [form, setForm] = useState<'project' | 'task' | 'delegate' | null>(null)
  const [editingProject, setEditingProject] = useState<Project | null>(null)
  const [convertingIdea, setConvertingIdea] = useState<Idea | null>(null)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [taskProjectId, setTaskProjectId] = useState('')
  const [archived, setArchived] = useState(false)
  const [projectFilters, setProjectFilters] = useState(() => readProjectFilters(false))
  const [projectScope, setProjectScope] = useState<ProjectScope>(initialProjectScope)
  // Pulpit zawsze startuje od projektów zalogowanej osoby; wybór „Wszystkie” obowiązuje tylko w bieżącej sesji.
  const [dashboardScope, setDashboardScope] = useState<DashboardScope>('mine')
  const [taskLoad, setTaskLoad] = useState<{ revision: number; tasks: Task[] | null; error: string }>({ revision: -1, tasks: null, error: '' })
  const [signedInAccount, setSignedInAccount] = useState<{ status: 'loading' | 'ready' | 'error'; identity: SignedInIdentity | null; error: string }>({ status: 'loading', identity: null, error: '' })
  const [lifecycle, setLifecycle] = useState<{ mode: 'close' | 'restore'; project: Project; stage?: ProjectInput['stage'] } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)
  const [taskRevision, setTaskRevision] = useState(0)
  const [openTaskId, setOpenTaskId] = useState('')
  const [openProjectId, setOpenProjectId] = useState('')
  const [activityProjectId, setActivityProjectId] = useState('')
  const [projectDetailBackView, setProjectDetailBackView] = useState<View>('projects')
  const [pendingActivity, setPendingActivity] = useState<TaskSaved | null>(null)
  const [retryingActivity, setRetryingActivity] = useState(false)
  const [projectMoveUndo, setProjectMoveUndo] = useState<{ projectId: string; previousStage: ProjectInput['stage']; movedStage: ProjectInput['stage'] } | null>(null)
  const [undoingProjectMove, setUndoingProjectMove] = useState(false)
  const [activityMarkers, setActivityMarkers] = useState<{ projectIdsKey: string; revision: number; escalationIds: string[]; error: string } | null>(null)
  const [closedFilterData, setClosedFilterData] = useState<{ projects: Project[]; revision: number; dates: ReadonlyMap<string, string>; error: string } | null>(null)

  useEffect(() => {
    if (!copilotOpen) return
    function onKey(event: KeyboardEvent) { if (event.key === 'Escape') setCopilotOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [copilotOpen])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('pm-theme', theme) } catch { /* Browser storage is unavailable. */ }
  }, [theme])

  useEffect(() => {
    try { localStorage.setItem('pm-task-mode', taskMode) } catch { /* Browser storage is unavailable. */ }
  }, [taskMode])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => { setNotice(''); setProjectMoveUndo(null) }, 4500)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    let active = true
    Promise.all([loadProjects(archived), loadLookups(), loadAppMembers()]).then(([rows, options, members]) => {
      if (!active) return
      const selectedMembers = selectAppMembers(options.people, members)
      setProjects(rows)
      setLookups({ ...options, people: selectedMembers.people })
      setMembersWarning(selectedMembers.warning)
      setSelectedId(previous => rows.some(row => row.dredz_project1id === previous) ? previous : rows[0]?.dredz_project1id ?? '')
      setError('')
      setLoading(false)
    }).catch(error => {
      if (active) { setError(errorMessage(error)); setLoading(false) }
    })
    return () => { active = false }
  }, [revision, archived])

  useEffect(() => {
    let active = true
    loadAllTasks().then(rows => {
      if (active) setTaskLoad({ revision, tasks: rows, error: '' })
    }).catch(error => {
      if (active) setTaskLoad({ revision, tasks: null, error: errorMessage(error) })
    })
    return () => { active = false }
  }, [revision])

  useEffect(() => {
    if (!archived || !projectFilters.closedQuarter || loading) return
    let active = true
    loadProjectStageChanges(projects.map(project => project.dredz_project1id)).then(activities => {
      if (active) setClosedFilterData({ projects, revision, dates: closedProjectStageDates(projects, activities), error: '' })
    }).catch(error => {
      if (active) setClosedFilterData({ projects, revision, dates: new Map(), error: errorMessage(error) })
    })
    return () => { active = false }
  }, [archived, projectFilters.closedQuarter, loading, projects, revision])

  const projectIdsKey = projects.map(project => project.dredz_project1id).sort().join('|')
  useEffect(() => {
    let active = true
    const projectIds = projectIdsKey.split('|').filter(Boolean)
    loadLatestProjectActivityKinds(projectIds)
      .then(latestKinds => {
        if (!active) return
        setActivityMarkers({
          projectIdsKey,
          revision,
          escalationIds: projectIdsWithLatestEscalation(projectIds, latestKinds),
          error: '',
        })
      })
      .catch(error => {
        if (active) setActivityMarkers({ projectIdsKey, revision, escalationIds: [], error: errorMessage(error) })
      })
    return () => { active = false }
  }, [projectIdsKey, revision])

  useEffect(() => {
    let active = true
    getContext().then(context => {
      if (!active) return
      const identity: SignedInIdentity = {
        systemUserId: context.user.systemUserId?.trim(),
        objectId: context.user.objectId?.trim(),
        userPrincipalName: context.user.userPrincipalName?.trim(),
      }
      if (!identity.systemUserId && !identity.objectId && !identity.userPrincipalName) {
        setSignedInAccount({ status: 'error', identity: null, error: 'Could not read the signed-in account identity.' })
      } else setSignedInAccount({ status: 'ready', identity, error: '' })
    }).catch(error => {
      if (active) setSignedInAccount({ status: 'error', identity: null, error: `Could not identify the signed-in user. ${errorMessage(error)}` })
    })
    return () => { active = false }
  }, [])

  const activeTasks = taskLoad.revision === revision ? taskLoad.tasks : null
  const activeTasksError = taskLoad.revision === revision ? taskLoad.error : ''
  const accountSystemUser = signedInAccount.status === 'ready'
    ? findSystemUser(lookups?.peopleNames ?? [], signedInAccount.identity ?? undefined)
    : undefined
  const currentPersonLoading = !lookups || signedInAccount.status === 'loading'
  const currentPersonId = accountSystemUser?.id ?? ''
  const currentPersonError = signedInAccount.status === 'error'
      ? signedInAccount.error
      : lookups && signedInAccount.status === 'ready' && !accountSystemUser
        ? 'The signed-in account was not found in the user list.'
        : ''
  const myProjectsLoading = currentPersonLoading || (activeTasks === null && !activeTasksError)
  const myProjectsError = currentPersonError || activeTasksError
  const scopedProjects = projectScope === 'all'
    ? projects
    : myProjectsError ? [] : filterMyProjects(projects, currentPersonId, activeTasks ?? [])
  const currentActivityMarkers = activityMarkers?.projectIdsKey === projectIdsKey && activityMarkers.revision === revision ? activityMarkers : null
  const escalationProjectIds = new Set(currentActivityMarkers?.escalationIds ?? [])
  const activityMarkerError = currentActivityMarkers?.error ?? ''
  const needsClosedDates = archived && Boolean(projectFilters.closedQuarter)
  const currentClosedFilterData = needsClosedDates && closedFilterData?.projects === projects && closedFilterData.revision === revision ? closedFilterData : null
  const filteredProjects = filterProjectsByAttention(
    lookups ? filterProjects(scopedProjects, projectFilters, lookups, currentClosedFilterData?.dates) : scopedProjects,
    projectFilters.attention,
    escalationProjectIds,
  )
  const selectedProject = filteredProjects.find(project => project.dredz_project1id === selectedId)
  const filtersActive = hasProjectFilters(projectFilters)
  const activeProjectFilterCount = Object.entries(projectFilters).filter(([key, value]) => key !== 'search' && value !== '').length
  const busy = form !== null || lifecycle !== null || activityProjectId !== ''
  const tab = tabs.find(item => item.id === view)!

  function refresh() { setLoading(true); setRevision(value => value + 1) }
  function notify(message: string, undo?: { projectId: string; previousStage: ProjectInput['stage']; movedStage: ProjectInput['stage'] }) {
    setProjectMoveUndo(undo ?? null)
    setNotice(message)
  }
  function clearNotice() {
    setNotice('')
    setProjectMoveUndo(null)
  }
  async function changeProjectPipelineStage(project: Project, stage: ProjectInput['stage'], allowUndo = false) {
    const previousStage = project.dredz_pm_stage ?? choices.lead
    if (previousStage === stage) return
    try {
      await moveProjectToStage(project.dredz_project1id, stage, previousStage)
      setProjects(previous => previous.map(row => row.dredz_project1id === project.dredz_project1id
        ? { ...row, dredz_pm_stage: stage, dredz_pm_lastactivity: today() }
        : row))
      notify(
        `Project moved to ${projectStages[stage]}.`,
        allowUndo ? { projectId: project.dredz_project1id, previousStage, movedStage: stage } : undefined,
      )
      refresh()
    } catch (error) {
      refresh()
      notify(`Could not move the project. ${errorMessage(error)}`)
      throw error
    }
  }
  async function undoProjectPipelineStage() {
    const undo = projectMoveUndo
    if (!undo || undoingProjectMove) return
    setUndoingProjectMove(true)
    try {
      await moveProjectToStage(undo.projectId, undo.previousStage, undo.movedStage)
      setProjects(previous => previous.map(row => row.dredz_project1id === undo.projectId
        ? { ...row, dredz_pm_stage: undo.previousStage, dredz_pm_lastactivity: today() }
        : row))
      notify(`Move undone. Project is back in ${projectStages[undo.previousStage]}.`)
      refresh()
    } catch (error) {
      setProjectMoveUndo(undo)
      setNotice(`Could not undo the project move. ${errorMessage(error)}`)
    } finally {
      setUndoingProjectMove(false)
    }
  }
  function changeArchiveView(value: boolean) {
    if (value === archived) return
    setArchived(value)
    setProjectFilters(readProjectFilters(value))
  }
  function showArchive(value: boolean) {
    if (value === archived) return
    setLoading(true); changeArchiveView(value); setSelectedId(''); setLifecycle(null)
  }
  function updateProjectFilter<K extends keyof ProjectFilters>(key: K, value: ProjectFilters[K]) {
    const next = { ...projectFilters, [key]: value }
    if (key === 'stage' && value) next.stageGroup = ''
    if (key === 'stageGroup' && value) next.stage = ''
    setProjectFilters(next)
    saveProjectFilters(archived, next)
  }
  function clearProjectFilters() {
    const next = emptyProjectFilters()
    setProjectFilters(next)
    saveProjectFilters(archived, next)
  }
  function showInsightsProjects(filters: Partial<ProjectFilters>, includeArchive = false) {
    const next = { ...emptyProjectFilters(), ...filters }
    setProjectScope('all')
    try { localStorage.setItem('pm-project-scope', 'all') } catch { /* Browser storage is unavailable. */ }
    setProjectFilters(next)
    saveProjectFilters(includeArchive, next)
    if (archived !== includeArchive) setLoading(true)
    setArchived(includeArchive)
    setSelectedId('')
    setOpenProjectId('')
    setProjectMode('list')
    setView('projects')
  }
  function changeTaskMode(mode: TaskMode) {
    setTaskMode(mode)
    try { localStorage.setItem('pm-task-mode', mode) } catch { /* Browser storage is unavailable. */ }
  }
  function changeTaskScope(scope: KanbanScope) {
    setKanbanScope(scope)
    try { localStorage.setItem('pm-kanban-scope', scope) } catch { /* Browser storage is unavailable. */ }
  }
  function changeTaskFilters(filters: TaskFilters) {
    setTaskFilters(filters)
    try { localStorage.setItem('pm-task-filters', JSON.stringify(filters)) } catch { /* Browser storage is unavailable. */ }
  }
  function openDashboardTaskDue(due: 'overdue' | 'thisWeek') {
    changeTaskFilters({ ...emptyTaskFilters(), status: OPEN_TASKS_FILTER, due })
    changeTaskScope(dashboardScope === 'mine' ? 'mineTasks' : 'allProjects')
    changeTaskMode('list')
    setView('tasks')
  }
  function openDashboardProjectAttention(attention: Exclude<ProjectAttentionFilter, ''>) {
    const filters = { ...emptyProjectFilters(), attention }
    changeProjectScope(dashboardScope)
    setProjectFilters(filters)
    saveProjectFilters(false, filters)
    setProjectMode('list')
    setView('projects')
  }
  function openKanbanAssignee(personId: string, scope: KanbanScope) {
    changeTaskFilters({ ...emptyTaskFilters(), ownerId: personId })
    changeTaskScope(scope)
    changeTaskMode('board')
    setView('tasks')
  }
  function changeProjectScope(value: ProjectScope) {
    setProjectScope(value)
    try { localStorage.setItem('pm-project-scope', value) } catch { /* Browser storage is unavailable. */ }
  }
  function navigate(next: View) {
    setOpenProjectId('')
    setView(next)
    if (next === 'projects') refresh()
    else showArchive(false)
  }
  function closeForm() { setForm(null); setEditingProject(null); setEditingTask(null); setConvertingIdea(null) }
  function openNewProject() {
    clearNotice(); showArchive(false); setEditingProject(null); setConvertingIdea(null); setEditingTask(null); setLifecycle(null); setForm('project')
  }
  function openProjectFromIdea(idea: Idea) {
    clearNotice()
    setEditingProject(null)
    setEditingTask(null)
    setConvertingIdea(idea)
    setForm('project')
  }
  function openNewTask(projectId: string) {
    clearNotice(); setEditingTask(null); setEditingProject(null); setTaskProjectId(projectId); setForm('task')
  }
  function openProjectActivity(projectId: string) {
    if (!projectId || busy) return
    clearNotice()
    setActivityProjectId(projectId)
  }
  function openDelegateTask() {
    clearNotice(); setEditingTask(null); setEditingProject(null); setTaskProjectId(''); setForm('delegate')
  }
  function openEditTask(task: Task) {
    setEditingTask(task); setEditingProject(null); clearNotice(); setTaskProjectId(task._dredz_pm_projectid_value ?? ''); setForm('task')
  }
  function taskSaved(result: TaskSaved, successMessage: string) {
    setForm(null)
    setEditingTask(null)
    setSelectedId(result.projectId)
    setPendingActivity(result.activityError ? result : null)
    notify(result.activityError ? '' : successMessage)
    setTaskRevision(value => value + 1)
    refresh()
  }
  async function addProjectTasksFromTemplate(project: Project, existingTasks: Task[]) {
    const category = lookups?.productCategories.find(item => item.id === project._dredz_pm_productid_value)?.category
    if (category == null) throw new Error('Select a product on this project before adding suggested tasks.')
    const templates = matchTaskTemplatesByCategory(await loadTaskTemplates(), category)
    if (templates.length === 0) {
      notify('No active task templates match the product category.')
      return
    }
    const summary = await createTasksFromTemplates(project.dredz_project1id, project._dredz_pm_owner_value ?? '', templates, existingTasks)
    notify(taskTemplateSummaryText(summary))
    setTaskRevision(value => value + 1)
    refresh()
  }
  function openProjectDetail(projectId: string) {
    if (!projectId) {
      setOpenProjectId('')
      setView('projects')
      showArchive(false)
      return
    }
    setOpenTaskId('')
    setProjectDetailBackView(view)
    setOpenProjectId(projectId)
  }
  function backFromProjectDetail() {
    setOpenProjectId('')
    setView(projectDetailBackView)
    if (projectDetailBackView === 'catalog') showArchive(false)
  }
  function openCatalogProject(project: DictionaryProject) {
    openProjectDetail(project.dredz_project1id)
    showArchive(project.statecode === projectStateCodes.inactive)
  }
  const projectListLoading = loading || (needsClosedDates && !currentClosedFilterData) || (projectScope === 'mine' && myProjectsLoading) || (projectFilters.attention === 'escalation' && !currentActivityMarkers)
  const canAddTask = !archived && !busy && pendingActivity === null && !!lookups && projects.length > 0
  const projectOptions = projects.map(project => ({ id: project.dredz_project1id, name: project.dredz_pm_name }))
  const teamProject = findTeamProject(projects)

  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark">P</span><span className="brand-name">Projects<small>Work management</small></span></div>
      <nav className="nav" aria-label="Application tabs">
        {tabs.map(item => <button key={item.id} className={`nav-item ${view === item.id ? 'active' : ''}`} aria-label={item.label} title={item.label} aria-current={view === item.id ? 'page' : undefined} disabled={busy} onClick={() => navigate(item.id)}>
          <Icon name={item.icon} size={19} /><span>{item.label}</span>
        </button>)}
      </nav>
      <button className="nav-item theme-toggle" aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
        <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={19} /><span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
      </button>
    </aside>

    <main className="content">
      <header className="topbar">
        <div><h1>{tab.label}</h1><p className="muted">{view === 'dashboard'
          ? new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())
          : tab.subtitle}</p></div>
        <div className="actions">
          <button className="secondary copilot-button" onClick={() => { setCopilotStarted(true); setCopilotOpen(true) }}>Copilot</button>
          <button className="icon-button bordered" title="Refresh" aria-label="Refresh" disabled={loading || busy} onClick={() => { refresh(); setTaskRevision(value => value + 1) }}><Icon name="refresh" /></button>
          {!openProjectId && (view === 'dashboard' || view === 'tasks' || view === 'team') && <button disabled={loading || busy || !lookups || !currentPersonId || pendingActivity !== null} onClick={openDelegateTask}><Icon name="plus" size={16} />Delegate task</button>}
          {!openProjectId && view === 'tasks' && <button disabled={!canAddTask} onClick={() => openNewTask(taskFilters.projectId)}><Icon name="plus" size={16} />New task</button>}
          {!openProjectId && (view === 'dashboard' || view === 'projects') && <button disabled={loading || !lookups || busy} onClick={openNewProject}><Icon name="plus" size={16} />New project</button>}
        </div>
      </header>

      {notice && <div className="toast" role="status"><Icon name="check" size={16} />{notice}
        {projectMoveUndo && <button className="link-button" disabled={undoingProjectMove} onClick={() => void undoProjectPipelineStage()}>{undoingProjectMove ? 'Undoing…' : 'Undo'}</button>}
        <button className="icon-button" aria-label="Dismiss notification" onClick={clearNotice}><Icon name="x" size={14} /></button>
      </div>}
      {membersWarning && <p className="error" role="alert">Couldn't load app members – showing all users</p>}
      {activityMarkerError && <div className="error" role="alert">Could not load latest project activity indicators. {activityMarkerError}<button className="secondary" onClick={refresh}>Try again</button></div>}
      {pendingActivity && <div className="error" role="alert">
        The task change was saved, but the project's last activity could not be updated. Do not save the task again.
        <p>{pendingActivity.activityError}</p>
        <button disabled={retryingActivity} onClick={async () => {
          setRetryingActivity(true)
          try {
            await updateLastActivity(pendingActivity.projectId, pendingActivity.activityDate)
            setPendingActivity(null)
            notify("The project's last activity was updated.")
            refresh()
          } catch (error) { setPendingActivity({ ...pendingActivity, activityError: errorMessage(error) }) }
          finally { setRetryingActivity(false) }
        }}>{retryingActivity ? 'Updating…' : 'Retry date update only'}</button>
      </div>}
      {error && <div className="error" role="alert">Could not load data. {error}<button className="secondary" onClick={refresh}>Try again</button></div>}
      {!lookups && loading && <p role="status" className="muted">Loading projects and options…</p>}

      {openProjectId && lookups && (() => {
        const openProject = projects.find(project => project.dredz_project1id === openProjectId)
        return openProject && (openProject.statecode === projectStateCodes.inactive) === archived ? <ProjectDetail key={`${openProjectId}-${openProject.dredz_pm_stage ?? choices.lead}`}
          project={openProject}
          lookups={lookups}
          revision={taskRevision}
          activityRevision={revision}
          busy={busy || pendingActivity !== null}
          onBack={backFromProjectDetail}
          onClose={(project, stage) => { setLifecycle({ mode: 'close', project, stage }); clearNotice() }}
          onRestore={project => { setLifecycle({ mode: 'restore', project }); clearNotice() }}
          onMoveNextStage={(project, stage) => changeProjectPipelineStage(project, stage, true)}
          onNewTask={openNewTask}
          onAddTasksFromTemplate={addProjectTasksFromTemplate}
          onAddUpdate={openProjectActivity}
          onOpenTask={setOpenTaskId}
          onEditTask={openEditTask}
          onUpdated={refresh}
          onTaskChanged={result => taskSaved(result, 'Task status updated.')}
          onTaskDeleted={result => taskSaved(result, 'Task deleted.')} /> : <div>
            <button className="secondary" onClick={backFromProjectDetail}><Icon name="chevronLeft" size={16} />Back</button>
            {loading ? <p className="muted" role="status">Loading project…</p> : !error && <p className="error" role="alert">This project could not be found in the selected archive.</p>}
          </div>
      })()}

      {view === 'catalog' && <div hidden={Boolean(openProjectId)}><DictionariesView onOpenProject={openCatalogProject} refreshKey={revision} /></div>}

      {view === 'dashboard' && !openProjectId && lookups && !archived && <Dashboard projects={projects} projectsLoading={loading} tasks={activeTasks} tasksError={activeTasksError} lookups={lookups}
        scope={dashboardScope} onScope={setDashboardScope}
        personId={currentPersonId} personLoading={currentPersonLoading} personError={currentPersonError}
        onOpenProject={id => id ? openProjectDetail(id) : (() => {
          changeProjectScope(dashboardScope)
          const filters = emptyProjectFilters()
          saveProjectFilters(false, filters)
          setProjectFilters(filters)
          setProjectMode('list'); setView('projects'); showArchive(false)
        })()}
        onOpenTask={setOpenTaskId}
        onOpenTaskDue={openDashboardTaskDue}
        onOpenProjectAttention={openDashboardProjectAttention}
        onAddUpdate={openProjectActivity}
        escalationProjectIds={escalationProjectIds}
        escalationsReady={Boolean(currentActivityMarkers && !activityMarkerError)} />}

      {view === 'insights' && !openProjectId && lookups && !archived && <InsightsView
        activeProjects={projects}
        lookups={lookups}
        revision={revision}
        onOpenStage={stage => showInsightsProjects({ stage: String(stage) })}
        onOpenOpportunities={() => showInsightsProjects({ stageGroup: 'opportunities' })}
        onOpenClosed={(stage, quarter) => showInsightsProjects({ stage: String(stage), closedQuarter: quarter }, true)}
        onOpenCountry={key => showInsightsProjects(projectInsightFilterForGroup('country', key))}
        onOpenProductCategory={key => showInsightsProjects(projectInsightFilterForGroup('productCategory', key))} />}

      {view === 'ideas' && !openProjectId && lookups && !archived && <IdeasView
        lookups={lookups}
        currentPersonId={currentPersonId}
        refreshKey={revision}
        onConvertToProject={openProjectFromIdea}
        onOpenProject={openProjectDetail} />}

      {view === 'tasks' && !openProjectId && lookups && <>
        <div className="segmented view-mode" role="group" aria-label="Task view">
          <button className={taskMode === 'list' ? 'active' : ''} aria-pressed={taskMode === 'list'} onClick={() => changeTaskMode('list')}>List</button>
          <button className={taskMode === 'board' ? 'active' : ''} aria-pressed={taskMode === 'board'} onClick={() => changeTaskMode('board')}>Board</button>
        </div>
        <MyTasksView projects={projects} tasks={activeTasks} tasksError={activeTasksError} lookups={lookups}
        personId={currentPersonId} personLoading={currentPersonLoading} personError={currentPersonError}
        mode={taskMode} scope={kanbanScope} onScope={changeTaskScope} filters={taskFilters} onFilters={changeTaskFilters} disabled={busy || pendingActivity !== null}
        onOpenProject={id => openProjectDetail(id)}
        onShowAllProjects={() => { changeProjectScope('all'); setProjectMode('list'); navigate('projects') }}
        onOpenTask={setOpenTaskId}
        onTaskChanged={result => taskSaved(result, 'Task status updated.')} />
      </>}

      {view === 'team' && !openProjectId && lookups && <div className="team-view">
        {myProjectsError ? <section className="card"><h2>Team on my projects</h2><p className="error" role="alert">Could not load team workload. {myProjectsError}</p></section>
          : myProjectsLoading ? <section className="card"><h2>Team on my projects</h2><p className="muted" role="status">Loading team workload…</p></section>
          : <TeamWorkload projects={filterMyProjects(projects, currentPersonId, activeTasks ?? [])} tasks={activeTasks} lookups={lookups} personId={currentPersonId}
            title="Team on my projects"
            onOpenTasks={() => { changeTaskFilters(emptyTaskFilters()); changeTaskScope('mineProjects'); changeTaskMode('list'); setView('tasks') }}
            onOpenAssignee={id => openKanbanAssignee(id, 'mineProjects')} />}
        <h2>1:1</h2>
        <OneOnOneView projects={projects} tasks={activeTasks} tasksError={activeTasksError} lookups={lookups}
        personId={currentPersonId} personLoading={currentPersonLoading} personError={currentPersonError}
        onOpenProject={id => openProjectDetail(id)}
        onOpenTask={setOpenTaskId}
        onTaskChanged={result => taskSaved(result, 'Task status updated.')} />
      </div>}

      {view === 'projects' && !openProjectId && lookups && <div className={projectMode === 'list' ? 'workspace' : 'project-pipeline-workspace'}>
        <section className="card projects-panel">
          <div className="card-head">
            <div className="segmented" role="group" aria-label="Project display">
              <button className={projectMode === 'list' ? 'active' : ''} aria-pressed={projectMode === 'list'} onClick={() => setProjectMode('list')}>List</button>
              <button className={projectMode === 'pipeline' ? 'active' : ''} aria-pressed={projectMode === 'pipeline'} disabled={busy} onClick={() => { showArchive(false); setProjectMode('pipeline') }}>Pipeline</button>
            </div>
            {projectMode === 'list' &&
            <div className="segmented" role="group" aria-label="Project view">
              <button className={archived ? '' : 'active'} aria-pressed={!archived} disabled={busy} onClick={() => showArchive(false)}>Active</button>
              <button className={archived ? 'active' : ''} aria-pressed={archived} disabled={busy} onClick={() => showArchive(true)}>Archive</button>
            </div>}
            <span className="count">{projectListLoading || currentClosedFilterData?.error || (projectFilters.attention === 'escalation' && activityMarkerError) ? '…' : `Projects: ${filteredProjects.length} of ${scopedProjects.length}`}</span>
          </div>
          <div className="segmented project-scope" role="group" aria-label="Project scope">
            <button className={projectScope === 'mine' ? 'active' : ''} aria-pressed={projectScope === 'mine'} onClick={() => changeProjectScope('mine')}>My projects</button>
            <button className={projectScope === 'all' ? 'active' : ''} aria-pressed={projectScope === 'all'} onClick={() => changeProjectScope('all')}>All projects</button>
          </div>
          <FilterBar
            storageKey={`pm-project-filter-panel-${archived ? 'archive' : 'active'}`}
            searchLabel="Search projects"
            searchPlaceholder="Search projects…"
            searchValue={projectFilters.search}
            onSearchChange={value => updateProjectFilter('search', value)}
            activeFilterCount={activeProjectFilterCount}
            onClear={clearProjectFilters}
            chips={[
              ...(projectFilters.search ? [{ key: 'search', label: `Search: ${projectFilters.search}`, onRemove: () => updateProjectFilter('search', '') }] : []),
              ...(projectFilters.stage ? [{ key: 'stage', label: projectStages[Number(projectFilters.stage) as keyof typeof projectStages] ?? 'Stage', onRemove: () => updateProjectFilter('stage', '') }] : []),
              ...(projectFilters.stageGroup === 'opportunities' ? [{ key: 'stage-group', label: 'Opportunities', onRemove: () => updateProjectFilter('stageGroup', '') }] : []),
              ...(projectFilters.kind ? [{ key: 'kind', label: projectKinds[Number(projectFilters.kind) as keyof typeof projectKinds] ?? 'Type', onRemove: () => updateProjectFilter('kind', '') }] : []),
              ...(projectFilters.clientId ? [{ key: 'client', label: projectFilters.clientId === NO_PROJECT_FILTER ? 'No client' : lookups.clientNames.find(client => client.id === projectFilters.clientId)?.name ?? 'Client', onRemove: () => updateProjectFilter('clientId', '') }] : []),
              ...(projectFilters.country ? [{ key: 'country', label: projectFilters.country === NO_PROJECT_FILTER ? 'No country' : projectFilters.country === INTERNAL_NO_CLIENT_FILTER ? 'Internal (no client)' : projectFilters.country === CLIENT_NO_COUNTRY_FILTER ? 'Client without country' : clientCountries[Number(projectFilters.country) as keyof typeof clientCountries] ?? 'Country', onRemove: () => updateProjectFilter('country', '') }] : []),
              ...(projectFilters.productCategory ? [{ key: 'product-category', label: projectFilters.productCategory === NO_PROJECT_FILTER ? 'Uncategorized' : productCategories[Number(projectFilters.productCategory) as keyof typeof productCategories] ?? 'Product category', onRemove: () => updateProjectFilter('productCategory', '') }] : []),
              ...(projectFilters.productId ? [{ key: 'product', label: lookups.productNames.find(product => product.id === projectFilters.productId)?.name ?? 'Product', onRemove: () => updateProjectFilter('productId', '') }] : []),
              ...(projectFilters.ownerId ? [{ key: 'owner', label: projectFilters.ownerId === NO_PROJECT_FILTER ? 'No owner' : lookups.peopleNames.find(person => person.id === projectFilters.ownerId)?.name ?? 'Owner', onRemove: () => updateProjectFilter('ownerId', '') }] : []),
              ...(projectFilters.closedQuarter ? [{ key: 'closed-quarter', label: `Closed: ${quarterLabel(projectFilters.closedQuarter)}`, onRemove: () => updateProjectFilter('closedQuarter', '') }] : []),
              ...(projectFilters.attention ? [{ key: 'attention', label: projectFilters.attention === 'inactive' ? 'Projects without activity' : 'Escalations', onRemove: () => updateProjectFilter('attention', '') }] : []),
            ]}
            panel={<>
              <label>Attention
                <select aria-label="Filter by attention" value={projectFilters.attention} onChange={event => {
                  const value = event.target.value
                  updateProjectFilter('attention', value === 'inactive' || value === 'escalation' ? value : '')
                }}>
                  <option value="">All projects</option>
                  <option value="inactive">Projects without activity</option>
                  <option value="escalation">Escalations</option>
                </select>
              </label>
              <label>Stage
                <select aria-label="Filter by stage" value={projectFilters.stage} onChange={event => updateProjectFilter('stage', event.target.value)}>
                  <option value="">All stages</option>
                  {Object.entries(archived ? {
                    [choices.completed]: projectStages[choices.completed],
                    [choices.lost]: projectStages[choices.lost],
                  } : openProjectStages).map(([stage, label]) => <option key={stage} value={stage}>{label}</option>)}
                </select>
              </label>
              <label>Stage group
                <select aria-label="Filter by stage group" value={projectFilters.stageGroup} onChange={event => updateProjectFilter('stageGroup', event.target.value)}>
                  <option value="">All stage groups</option>
                  <option value="opportunities">Opportunities</option>
                </select>
              </label>
              <label>Type
                <select aria-label="Filter by type" value={projectFilters.kind} onChange={event => updateProjectFilter('kind', event.target.value)}>
                  <option value="">All types</option>
                  {Object.entries(projectKinds).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
                </select>
              </label>
              <label>Client
                <select aria-label="Filter by client" value={projectFilters.clientId} onChange={event => updateProjectFilter('clientId', event.target.value)}>
                  <option value="">All clients</option>
                  <option value={NO_PROJECT_FILTER}>No client</option>
                  {lookups.clientNames.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}
                </select>
              </label>
              <label>Country
                <select aria-label="Filter by country" value={projectFilters.country} onChange={event => updateProjectFilter('country', event.target.value)}>
                  <option value="">All countries</option>
                  <option value={NO_PROJECT_FILTER}>No country</option>
                  <option value={INTERNAL_NO_CLIENT_FILTER}>Internal (no client)</option>
                  <option value={CLIENT_NO_COUNTRY_FILTER}>Client without country</option>
                  {Object.entries(clientCountries).map(([country, label]) => <option key={country} value={country}>{label}</option>)}
                </select>
              </label>
              <label>Product category
                <select aria-label="Filter by product category" value={projectFilters.productCategory} onChange={event => updateProjectFilter('productCategory', event.target.value)}>
                  <option value="">All categories</option>
                  <option value={NO_PROJECT_FILTER}>Uncategorized</option>
                  {Object.entries(productCategories).map(([category, label]) => <option key={category} value={category}>{label}</option>)}
                </select>
              </label>
              <label>Product
                <select aria-label="Filter by product" value={projectFilters.productId} onChange={event => updateProjectFilter('productId', event.target.value)}>
                  <option value="">All products</option>
                  {lookups.productNames.map(product => <option key={product.id} value={product.id}>{product.name}</option>)}
                </select>
              </label>
              <label>Owner
                <select aria-label="Filter by owner" value={projectFilters.ownerId} onChange={event => updateProjectFilter('ownerId', event.target.value)}>
                  <option value="">All owners</option>
                  <option value={NO_PROJECT_FILTER}>No owner</option>
                  {lookups.people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
                </select>
              </label>
            </>}
          />
          {projectListLoading ? <p role="status" className="muted">Loading projects…</p>
            : currentClosedFilterData?.error ? <div className="error" role="alert">Could not filter closed projects. {currentClosedFilterData.error}<button className="secondary" onClick={refresh}>Try again</button></div>
            : projectFilters.attention === 'escalation' && activityMarkerError ? <p className="error" role="alert">Could not filter escalations. {activityMarkerError}</p>
            : projectScope === 'mine' && myProjectsError
              ? <div className="error project-filter-empty" role="alert">{myProjectsError}<button className="secondary" onClick={() => changeProjectScope('all')}>Show all projects</button></div>
              : projectScope === 'mine' && scopedProjects.length === 0
                ? <div className="empty project-filter-empty"><p>You don't have any assigned projects yet.</p><button className="secondary" onClick={() => changeProjectScope('all')}>Show all projects</button></div>
                : filteredProjects.length === 0 && filtersActive
                  ? <div className="empty project-filter-empty"><p>No projects match the criteria.</p><button className="secondary" onClick={clearProjectFilters}>Clear filters</button></div>
                  : projectMode === 'pipeline' ? <PipelineBoard projects={filteredProjects} lookups={lookups} onOpenProject={openProjectDetail}
                    onMoveProject={(project, stage) => changeProjectPipelineStage(project, stage)} disabled={busy || loading} />
                  : <ProjectList projects={filteredProjects} lookups={lookups} selectedId={selectedId} archived={archived} disabled={busy} escalationProjectIds={escalationProjectIds}
                          onSelect={id => { setSelectedId(id); closeForm(); setLifecycle(null) }}
                          onOpen={openProjectDetail}
              onEdit={project => { setSelectedId(project.dredz_project1id); setEditingProject(project); setEditingTask(null); clearNotice(); setForm('project') }}
              onClose={project => { setLifecycle({ mode: 'close', project }); clearNotice() }}
              onRestore={project => { setLifecycle({ mode: 'restore', project }); clearNotice() }} />}
        </section>
        {projectMode === 'list' && <section className="card tasks-panel" aria-label="Project tasks">
          <div className="card-head">
            <div><p className="eyebrow">{archived ? 'Archive · tasks' : 'Project tasks'}</p><h2>{selectedProject?.dredz_pm_name ?? 'Select a project'}</h2></div>
            {!archived && <button disabled={!selectedProject || !canAddTask} onClick={() => openNewTask(selectedId)}><Icon name="plus" size={16} />New task</button>}
          </div>
          {selectedProject && !projectListLoading && !currentClosedFilterData?.error
            ? <TaskList key={`${selectedId}-${archived}`} projectId={selectedId} people={lookups.peopleNames} selectablePeople={lookups.people} revision={taskRevision} readOnly={archived} disabled={busy || pendingActivity !== null}
              onEdit={openEditTask} onOpenTask={setOpenTaskId} onChanged={result => taskSaved(result, 'Task status updated.')} onDeleted={result => taskSaved(result, 'Task deleted.')} />
            : <p className="empty">Select a project to view its tasks.</p>}
        </section>}
      </div>}
    </main>

    {copilotStarted && <div className="task-detail-backdrop" hidden={!copilotOpen} onMouseDown={event => { if (event.target === event.currentTarget) setCopilotOpen(false) }}>
      <aside className="task-detail copilot-panel" role="dialog" aria-modal="true" aria-label="Copilot">
        <div className="copilot-panel-close"><button className="icon-button" aria-label="Close Copilot" onClick={() => setCopilotOpen(false)}><Icon name="x" /></button></div>
        <CopilotAgentView context={{ currentUserId: currentPersonId || null, projectId: openProjectId || selectedId || null }}
          onPlanExecuted={() => { refresh(); setTaskRevision(value => value + 1) }} />
      </aside>
    </div>}

    {openTaskId && lookups && <TaskDetail
      key={`${openTaskId}-${taskRevision}`}
      taskId={openTaskId}
      projects={projects}
      lookups={lookups}
      revision={taskRevision}
      disabled={busy || pendingActivity !== null}
      onClose={() => setOpenTaskId('')}
      onOpenProject={id => { setOpenTaskId(''); openProjectDetail(id) }}
      onEdit={task => { setOpenTaskId(''); openEditTask(task) }}
      onChanged={result => taskSaved(result, 'Task status updated.')}
      onDeleted={result => taskSaved(result, 'Task deleted.')} />}

    {lifecycle && <Modal onClose={() => setLifecycle(null)}>
      <ProjectLifecyclePanel key={`${lifecycle.mode}-${lifecycle.project.dredz_project1id}-${lifecycle.stage ?? ''}`} mode={lifecycle.mode} project={lifecycle.project} initialStage={lifecycle.stage} onCancel={() => setLifecycle(null)} onSaved={() => {
        const { mode, project } = lifecycle
        setLifecycle(null)
        changeArchiveView(mode === 'close')
        setSelectedId(project.dredz_project1id)
        notify(mode === 'close' ? 'Project closed and moved to the archive.' : 'Project restored.')
        refresh()
      }} />
    </Modal>}
    {activityProjectId && (() => {
      const activityProject = projects.find(project => project.dredz_project1id === activityProjectId)
      return activityProject ? <Modal onClose={() => setActivityProjectId('')}>
        <ActivityForm
          target={{ type: 'project', id: activityProject.dredz_project1id, name: activityProject.dredz_pm_name }}
          onCancel={() => setActivityProjectId('')}
          onSaved={refresh} />
      </Modal> : null
    })()}
    {lookups && form === 'project' && <Modal onClose={closeForm}>
      <ProjectForm lookups={lookups} project={editingProject ?? undefined} sourceIdea={convertingIdea ?? undefined} defaultOwnerId={currentPersonId}
        onIdeaConverted={async ideaId => { await updateIdeaStage(ideaId, ideaStageValue('Converted')) }}
        onCancel={closeForm} onSaved={(closed, taskSummary) => {
        setForm(null)
        changeArchiveView(closed)
        if (editingProject) setSelectedId(editingProject.dredz_project1id)
        notify(convertingIdea ? 'Idea converted and linked to the new project.'
          : closed ? 'Project closed and moved to the archive.'
          : editingProject ? 'Project updated.'
            : taskSummary ? `Project created. ${taskTemplateSummaryText(taskSummary)}`
              : 'Project created.')
        setConvertingIdea(null)
        setEditingProject(null)
        refresh()
      }} />
    </Modal>}
    {lookups && form === 'task' && <Modal onClose={closeForm}>
      <TaskForm lookups={lookups} projectId={taskProjectId} projects={taskProjectId ? undefined : projectOptions} task={editingTask ?? undefined} onCancel={closeForm}
        onSaved={result => taskSaved(result, editingTask ? 'Task updated.' : 'Task created.')} />
    </Modal>}
    {lookups && form === 'delegate' && <Modal onClose={closeForm}>
      <DelegateTaskForm projects={projects} lookups={lookups} currentPersonId={currentPersonId} teamProject={teamProject} onCancel={closeForm}
        onSaved={result => taskSaved(result, 'Task delegated.')}
        onTeamProjectCreated={() => { notify(`${teamProjectName} project created.`); refresh() }} />
    </Modal>}
  </div>
}

export default App
