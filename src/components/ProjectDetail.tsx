import { useEffect, useRef, useState } from 'react'
import { choiceLabel, choices, openProjectStages, projectInactivityDays, projectKinds, projectStages, taskStatuses } from '../config/dataverse'
import { dateLabel, errorMessage, loadProjectActivities, loadTasks, lookupName, personName, updateProjectField } from '../data/projects'
import type { Lookups, Option, Project, ProjectActivity, ProjectInput, ProjectInputField, Task, TaskSaved } from '../data/projects'
import { daysSinceActivity } from '../data/myTasks'
import { summarizeProjectTasks } from '../data/projectDetails'
import { sortProjectActivities } from '../data/projectTimeline'
import { loadIdeaName } from '../data/ideas'
import { ActivityTimeline } from './ActivityTimeline'
import { Icon } from './ui'
import { TaskList } from './TaskList'

type Props = {
  project: Project
  lookups: Lookups
  revision: number
  activityRevision: number
  busy: boolean
  onBack: () => void
  onClose: (project: Project, stage?: ProjectInput['stage']) => void
  onRestore: (project: Project) => void
  onMoveNextStage: (project: Project, stage: ProjectInput['stage']) => Promise<void>
  onNewTask: (projectId: string) => void
  onAddTasksFromTemplate: (project: Project, existingTasks: Task[]) => Promise<void>
  onAddUpdate: (projectId: string) => void
  onOpenTask: (id: string) => void
  onEditTask: (task: Task) => void
  onTaskChanged: (result: TaskSaved) => void
  onTaskDeleted: (result: TaskSaved) => void
  onUpdated: () => void
}

type PendingSave = { field: ProjectInputField; input: ProjectInput }
type SaveState = 'saved' | 'saving' | 'error'

function projectInput(project: Project): ProjectInput {
  return {
    name: project.dredz_pm_name,
    kind: project.dredz_pm_kind ?? choices.internal,
    clientId: project._dredz_pm_clientid_value ?? '',
    productId: project._dredz_pm_productid_value ?? '',
    ownerId: project._dredz_pm_owner_value ?? '',
    stage: project.dredz_pm_stage ?? choices.lead,
    endDate: project.dredz_pm_enddate?.slice(0, 10) ?? '',
    startDate: project.dredz_pm_startdate?.slice(0, 10) ?? '',
    description: project.dredz_pm_description ?? '',
    pinned: project.dredz_pm_pinned ?? false,
    value: project.dredz_pm_value == null ? '' : String(project.dredz_pm_value),
    currencyId: project._transactioncurrencyid_value ?? '',
  }
}

function withCurrentOption(options: Option[], id: string, name: string) {
  return id && !options.some(option => option.id === id) ? [...options, { id, name }] : options
}

export function ProjectDetail({ project, lookups, revision, activityRevision, busy, onBack, onClose, onRestore, onMoveNextStage, onNewTask, onAddTasksFromTemplate, onAddUpdate, onOpenTask, onEditTask, onTaskChanged, onTaskDeleted, onUpdated }: Props) {
  const [tasks, setTasks] = useState<Task[]>([])
  const [activityData, setActivityData] = useState<{ projectId: string; revision: number; activities: ProjectActivity[]; error: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [sourceIdeaData, setSourceIdeaData] = useState<{ id: string; name?: string; error?: string } | null>(null)
  const [input, setInput] = useState<ProjectInput>(() => projectInput(project))
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [saveError, setSaveError] = useState('')
  const [moveStageError, setMoveStageError] = useState('')
  const [movingStage, setMovingStage] = useState(false)
  const [addingTemplateTasks, setAddingTemplateTasks] = useState(false)
  const [templateTaskError, setTemplateTaskError] = useState('')
  const savedInput = useRef(projectInput(project))
  const pendingSave = useRef<PendingSave | null>(null)
  const saveQueue = useRef<Promise<void>>(Promise.resolve())
  const textTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const archived = project.statecode === 1
  const pipelineStages = Object.keys(openProjectStages).map(Number) as ProjectInput['stage'][]
  const currentStage = input.stage
  const nextStage = pipelineStages[pipelineStages.indexOf(currentStage) + 1]

  useEffect(() => {
    let active = true
    loadTasks(project.dredz_project1id, archived).then(rows => {
      if (active) { setTasks(rows); setError(''); setLoading(false) }
    }).catch(error => {
      if (active) { setError(errorMessage(error)); setLoading(false) }
    })
    return () => { active = false }
  }, [project.dredz_project1id, archived, revision])

  useEffect(() => {
    let active = true
    loadProjectActivities(project.dredz_project1id).then(rows => {
      if (active) setActivityData({ projectId: project.dredz_project1id, revision: activityRevision, activities: sortProjectActivities(rows), error: '' })
    }).catch(error => {
      if (active) setActivityData({ projectId: project.dredz_project1id, revision: activityRevision, activities: [], error: errorMessage(error) })
    })
    return () => { active = false }
  }, [project.dredz_project1id, activityRevision])

  useEffect(() => {
    const ideaId = project._dredz_pm_ideaid_value
    if (!ideaId) return
    let active = true
    loadIdeaName(ideaId).then(name => {
      if (active) setSourceIdeaData({ id: ideaId, name })
    }).catch(loadError => {
      if (active) setSourceIdeaData({ id: ideaId, error: errorMessage(loadError) })
    })
    return () => { active = false }
  }, [project._dredz_pm_ideaid_value])

  useEffect(() => () => {
    if (textTimer.current) clearTimeout(textTimer.current)
  }, [])

  function saveField(field: ProjectInputField, next: ProjectInput) {
    const sameValue = field === 'value' || field === 'currencyId'
      ? next.value === savedInput.current.value && next.currencyId === savedInput.current.currencyId
      : next[field] === savedInput.current[field]
    if (sameValue) return

    pendingSave.current = { field, input: next }
    saveQueue.current = saveQueue.current.then(async () => {
      setSaveState('saving')
      setSaveError('')
      try {
        const previousStage = savedInput.current.stage
        await updateProjectField(project.dredz_project1id, next, field, previousStage)
        savedInput.current = { ...savedInput.current, [field]: next[field] }
        if (field === 'kind') savedInput.current.clientId = next.clientId
        if (field === 'value' || field === 'currencyId') {
          savedInput.current.value = next.value
          savedInput.current.currencyId = next.currencyId
        }
        if (pendingSave.current?.field === field) pendingSave.current = null
        setSaveState('saved')
        onUpdated()
      } catch (saveError) {
        pendingSave.current = { field, input: next }
        setSaveError(errorMessage(saveError))
        setSaveState('error')
      }
    })
  }

  function changeText(field: 'name' | 'description' | 'value', value: string) {
    const next = { ...input, [field]: value }
    setInput(next)
    if (textTimer.current) clearTimeout(textTimer.current)
    textTimer.current = setTimeout(() => saveField(field, next), 800)
  }

  function blurText(field: 'name' | 'description' | 'value') {
    if (textTimer.current) clearTimeout(textTimer.current)
    saveField(field, input)
  }

  function changeAndSave<K extends ProjectInputField>(field: K, value: ProjectInput[K]) {
    const next = {
      ...input,
      [field]: value,
      ...(field === 'kind' && value !== choices.client ? { clientId: '' } : {}),
    }
    setInput(next)
    if (field === 'kind' && value === choices.client && !next.clientId) return
    if (field === 'clientId' && next.kind === choices.client && savedInput.current.kind !== choices.client) {
      saveField('kind', next)
      return
    }
    saveField(field, next)
  }

  async function moveToNextStage() {
    if (!nextStage || movingStage) return
    setMovingStage(true)
    setMoveStageError('')
    try {
      await onMoveNextStage({ ...project, dredz_pm_stage: currentStage }, nextStage)
    } catch (error) {
      setMoveStageError(errorMessage(error))
    } finally {
      setMovingStage(false)
    }
  }

  async function addTasksFromTemplate() {
    if (addingTemplateTasks || loading || error) return
    setAddingTemplateTasks(true)
    setTemplateTaskError('')
    try { await onAddTasksFromTemplate(project, tasks) }
    catch (addError) { setTemplateTaskError(errorMessage(addError)) }
    finally { setAddingTemplateTasks(false) }
  }

  const currentActivityData = activityData?.projectId === project.dredz_project1id && activityData.revision === activityRevision ? activityData : null
  const activities = currentActivityData?.activities ?? []
  const activitiesLoading = currentActivityData === null
  const activitiesError = currentActivityData?.error ?? ''
  const sourceIdea = project._dredz_pm_ideaid_value ? sourceIdeaData?.id === project._dredz_pm_ideaid_value ? sourceIdeaData : null : null
  const summary = summarizeProjectTasks(tasks)
  const owner = lookupName(lookups.peopleNames, input.ownerId)
  const daysInactive = daysSinceActivity(project.dredz_pm_lastactivity)
  const clients = withCurrentOption(lookups.clients, input.clientId, lookupName(lookups.clientNames, input.clientId))
  const products = withCurrentOption(lookups.products, input.productId, lookupName(lookups.productNames, input.productId))
  const people = withCurrentOption(lookups.people, input.ownerId, owner)
  const currencies = withCurrentOption(lookups.currencies, input.currencyId, lookupName(lookups.currencies, input.currencyId))

  return <div className="project-detail-view">
    <div className="project-detail-toolbar">
      <button className="secondary" onClick={onBack}><Icon name="chevronLeft" size={16} />Back</button>
      <div className="actions">
        {!archived && <>
          <button className="secondary" disabled={busy} onClick={() => onClose(project)}><Icon name="archive" size={15} />Close project</button>
          {nextStage !== undefined && <button className="secondary" disabled={busy || movingStage || saveState !== 'saved'} onClick={() => void moveToNextStage()}>
            {movingStage ? 'Moving…' : `Move to ${projectStages[nextStage]}`}
          </button>}
          <button className="secondary" disabled={busy || loading || Boolean(error) || addingTemplateTasks} onClick={() => void addTasksFromTemplate()}>
            <Icon name="plus" size={15} />{addingTemplateTasks ? 'Adding tasks…' : 'Add tasks from template'}
          </button>
          <button disabled={busy} onClick={() => onNewTask(project.dredz_project1id)}><Icon name="plus" size={15} />New task</button>
        </>}
        {archived && <button disabled={busy} onClick={() => onRestore(project)}><Icon name="restore" size={15} />Restore</button>}
      </div>
      {project._dredz_pm_ideaid_value && <p className="muted project-source-idea">
        From idea: {sourceIdea?.name ?? (sourceIdea?.error ? `Could not load (${sourceIdea.error})` : 'Loading…')}
      </p>}
    </div>
    {templateTaskError && <p className="error project-save-error" role="alert">Could not add tasks from template. {templateTaskError}</p>}

    <section className="card project-detail-header">
      <div className="project-detail-title">
        <p className="eyebrow">{archived ? 'Archived project' : 'Project details'}</p>
        {archived
          ?           <h2>{input.pinned && <span className="pin" title="Pinned"><Icon name="star" size={16} /></span>} {project.dredz_pm_name}</h2>
          : <label className="project-detail-name"><span>{input.pinned && <Icon name="star" size={14} />}Project name</span>
            <input aria-label="Project name" value={input.name} onChange={event => changeText('name', event.target.value)} onBlur={() => blurText('name')} />
          </label>}
        <div className="task-detail-badges">
          <span className="chip chip-brand">{choiceLabel(projectStages, currentStage)}</span>
          <span className="chip chip-neutral">{choiceLabel(projectKinds, input.kind)}</span>
          {!archived &&           <span className="project-save-status" role="status">
            {saveState === 'saving' ? 'Saving…' : saveState === 'error'
              ? <><span>Couldn't save – </span><button className="link-button" onClick={() => pendingSave.current && saveField(pendingSave.current.field, pendingSave.current.input)}>Retry</button></>
              : 'Saved'}
          </span>}
        </div>
        {saveState === 'error' && <p className="error project-save-error" role="alert">{saveError}</p>}
        {moveStageError && <p className="error project-save-error" role="alert">{moveStageError}</p>}
      </div>
    </section>

    <section className="card project-detail-data">
      <div className="project-detail-fields">
        {archived ? <>
          <div><span className="project-detail-label">Client</span><span>{lookupName(lookups.clientNames, project._dredz_pm_clientid_value)}</span></div>
          <div><span className="project-detail-label">Product</span><span>{lookupName(lookups.productNames, project._dredz_pm_productid_value)}</span></div>
          <div><span className="project-detail-label">Responsible</span><span>{lookupName(lookups.peopleNames, project._dredz_pm_owner_value)}</span></div>
          <div><span className="project-detail-label">Stage</span><span>{choiceLabel(projectStages, project.dredz_pm_stage)}</span></div>
          <div><span className="project-detail-label">Start</span><span>{dateLabel(project.dredz_pm_startdate)}</span></div>
          <div><span className="project-detail-label">Planned end</span><span>{dateLabel(project.dredz_pm_enddate)}</span></div>
          <div><span className="project-detail-label">Value</span><span>{project.dredz_pm_value == null ? '—' : `${project.dredz_pm_value.toLocaleString('en-GB', { maximumFractionDigits: 2 })} ${lookupName(lookups.currencies, project._transactioncurrencyid_value)}`}</span></div>
        </> : <>
          <label>Type<select value={input.kind} onChange={event => changeAndSave('kind', Number(event.target.value) as ProjectInput['kind'])}>
            {Object.entries(projectKinds).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
          </select></label>
          {input.kind === choices.client && <label>Client<select value={input.clientId} onChange={event => changeAndSave('clientId', event.target.value)}>
            <option value="">Select…</option>{clients.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
          </select></label>}
          <label>Product<select value={input.productId} onChange={event => changeAndSave('productId', event.target.value)}>
            <option value="">Select…</option>{products.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
          </select></label>
          <label>Responsible<select value={input.ownerId} onChange={event => changeAndSave('ownerId', event.target.value)}>
            <option value="">Select…</option>{people.map(option => <option key={option.id} value={option.id} disabled={!lookups.people.some(person => person.id === option.id)}>{personName(option.name)}</option>)}
          </select></label>
          <label>Stage<select value={currentStage} onChange={event => {
            const stage = Number(event.target.value) as ProjectInput['stage']
            if (stage === choices.completed || stage === choices.lost) onClose(project, stage)
            else changeAndSave('stage', stage)
          }}>
            {Object.entries(projectStages).map(([stage, label]) => <option key={stage} value={stage}>{label}</option>)}
          </select></label>
          <label>Start<input type="date" value={input.startDate} onChange={event => changeAndSave('startDate', event.target.value)} /></label>
          <label>Planned end<input type="date" value={input.endDate} onChange={event => changeAndSave('endDate', event.target.value)} /></label>
          <label>Value<input type="number" min="0" step="0.01" value={input.value} onChange={event => changeText('value', event.target.value)} onBlur={() => blurText('value')} /></label>
          {input.value !== '' && <label>Currency<select value={input.currencyId} onChange={event => changeAndSave('currencyId', event.target.value)}>
            <option value="">Select…</option>{currencies.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
          </select></label>}
          <label className="checkbox"><input type="checkbox" checked={input.pinned} onChange={event => changeAndSave('pinned', event.target.checked)} />Pin project</label>
        </>}
        <div><span className="project-detail-label">Last activity</span><span>{dateLabel(project.dredz_pm_lastactivity)}{daysInactive !== undefined && daysInactive > projectInactivityDays && <span className="project-detail-inactive"><Icon name="clock" size={14} />No activity for {daysInactive} days</span>}</span></div>
      </div>
      <div className="project-detail-description">
        <h3>Description</h3>
        {archived ? <p>{project.dredz_pm_description || '—'}</p>
          : <textarea aria-label="Description" rows={3} value={input.description} onChange={event => changeText('description', event.target.value)} onBlur={() => blurText('description')} />}
      </div>
    </section>

    <section className="card project-detail-summary">
      <div className="card-head"><h2>Tasks</h2><span className="count">{summary.total}</span></div>
      {loading ? <p className="muted" role="status">Loading task summary…</p> : error ? <p className="error" role="alert">Could not load task summary. {error}</p> : <>
        <div className="project-summary-statuses">
          {Object.entries(taskStatuses).map(([status, label]) => <div key={status}><span>{label}</span><strong>{summary.byStatus[Number(status)] ?? 0}</strong></div>)}
        </div>
        <div className="project-progress-detail">
          <div><span>Done</span><strong>{summary.done} / {summary.total} · {summary.percentDone}%</strong></div>
          <div className="bar"><span style={{ width: `${summary.percentDone}%` }} /></div>
        </div>
        <div className="project-summary-metrics">
          <div><span>Overdue</span><strong>{summary.overdue}</strong></div>
          <div><span>Estimated hours</span><strong>{summary.estimatedHours} h</strong></div>
          <div><span>Man-days</span><strong>{Number(summary.manDays.toFixed(2))} MD</strong></div>
        </div>
      </>}
    </section>

    <section className="card project-detail-timeline">
      <div className="card-head"><h2>Timeline</h2>
        {!archived && <button className="secondary" disabled={busy} onClick={() => onAddUpdate(project.dredz_project1id)}><Icon name="plus" size={15} />Add update</button>}
      </div>
      <ActivityTimeline activities={activities} people={lookups.peopleNames} loading={activitiesLoading} error={activitiesError} emptyMessage="No timeline entries yet." sectionName="timeline" />
    </section>

    <section className="card project-detail-tasks" aria-label="Project tasks">
      <TaskList projectId={project.dredz_project1id} people={lookups.peopleNames} selectablePeople={lookups.people} revision={revision} readOnly={archived} disabled={busy}
        onEdit={onEditTask} onOpenTask={onOpenTask} onChanged={onTaskChanged} onDeleted={onTaskDeleted} />
    </section>
  </div>
}
