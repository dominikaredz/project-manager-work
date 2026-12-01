import { useEffect, useRef, useState } from 'react'
import { ideaStages } from '../config/dataverse'
import { ActivityForm } from './ActivityForm'
import { ActivityTimeline } from './ActivityTimeline'
import { errorMessage, lookupName, personName, loadIdeaActivities } from '../data/projects'
import { sortProjectActivities } from '../data/projectTimeline'
import { updateIdeaField } from '../data/ideas'
import type { Idea, IdeaEditableField, IdeaEditableValues, IdeaProject, IdeaStage } from '../data/ideas'
import type { Lookups, Option, ProjectActivity } from '../data/projects'
import { Icon } from './ui'

type SaveState = 'saved' | 'saving' | 'error'

function ideaInput(idea: Idea): IdeaEditableValues {
  return {
    name: idea.dredz_pm_name,
    description: idea.dredz_pm_description ?? '',
    stage: idea.dredz_pm_stage ?? (Number(Object.keys(ideaStages)[0]) as IdeaStage),
    ownerId: idea._dredz_pm_owner_value ?? '',
    productId: idea._dredz_pm_productid_value ?? '',
    effort: idea.dredz_pm_effort == null ? '' : String(idea.dredz_pm_effort),
  }
}

function withCurrentOption(options: Option[], id: string, name: string) {
  return id && !options.some(option => option.id === id) ? [...options, { id, name }] : options
}

function mergeIdea(idea: Idea, field: IdeaEditableField, values: IdeaEditableValues): Idea {
  switch (field) {
    case 'name': return { ...idea, dredz_pm_name: values.name.trim() }
    case 'description': return { ...idea, dredz_pm_description: values.description.trim() || undefined }
    case 'stage': return { ...idea, dredz_pm_stage: values.stage }
    case 'ownerId': return { ...idea, _dredz_pm_owner_value: values.ownerId || undefined }
    case 'productId': return { ...idea, _dredz_pm_productid_value: values.productId || undefined }
    case 'effort': return { ...idea, dredz_pm_effort: values.effort.trim() ? Number(values.effort) : undefined }
  }
}

export function IdeaDetail({ idea, lookups, projects, refreshKey, onClose, onUpdated, onActivitiesChanged, onOpenProject, onConvertToProject }: {
  idea: Idea
  lookups: Lookups
  projects: IdeaProject[]
  refreshKey: number
  onClose: () => void
  onUpdated: (idea: Idea) => void
  onActivitiesChanged: () => void
  onOpenProject: (id: string) => void
  onConvertToProject: (idea: Idea) => void
}) {
  const [input, setInput] = useState<IdeaEditableValues>(() => ideaInput(idea))
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [saveError, setSaveError] = useState('')
  const [activityData, setActivityData] = useState<{ ideaId: string; revision: number; activities: ProjectActivity[]; error: string } | null>(null)
  const [showActivityForm, setShowActivityForm] = useState(false)
  const savedInput = useRef(ideaInput(idea))
  const editedIdea = useRef(idea)
  const pendingSaves = useRef(new Map<IdeaEditableField, IdeaEditableValues>())
  const failedSaves = useRef(new Map<IdeaEditableField, { values: IdeaEditableValues; error: string }>())
  const saveQueue = useRef<Promise<void>>(Promise.resolve())
  const textTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    let active = true
    loadIdeaActivities(idea.dredz_ideaid).then(rows => {
      if (active) setActivityData({ ideaId: idea.dredz_ideaid, revision: refreshKey, activities: sortProjectActivities(rows), error: '' })
    }).catch(error => {
      if (active) setActivityData({ ideaId: idea.dredz_ideaid, revision: refreshKey, activities: [], error: errorMessage(error) })
    })
    return () => { active = false }
  }, [idea.dredz_ideaid, refreshKey])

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

  useEffect(() => () => {
    if (textTimer.current) clearTimeout(textTimer.current)
  }, [])

  function updateSaveState() {
    const failed = failedSaves.current.values().next().value as { values: IdeaEditableValues; error: string } | undefined
    if (failed) {
      setSaveState('error')
      setSaveError(failed.error)
    } else if (pendingSaves.current.size > 0) setSaveState('saving')
    else {
      setSaveState('saved')
      setSaveError('')
    }
  }

  function saveField(field: IdeaEditableField, next: IdeaEditableValues) {
    const savedValue = savedInput.current[field]
    if (next[field] === savedValue) {
      pendingSaves.current.delete(field)
      failedSaves.current.delete(field)
      updateSaveState()
      return
    }
    pendingSaves.current.set(field, next)
    failedSaves.current.delete(field)
    saveQueue.current = saveQueue.current.then(async () => {
      if (pendingSaves.current.get(field) !== next) return
      setSaveState('saving')
      setSaveError('')
      try {
        await updateIdeaField(idea.dredz_ideaid, field, next)
        savedInput.current = { ...savedInput.current, [field]: next[field] }
        editedIdea.current = mergeIdea(editedIdea.current, field, next)
        onUpdated(editedIdea.current)
        if (pendingSaves.current.get(field) === next) pendingSaves.current.delete(field)
        failedSaves.current.delete(field)
      } catch (error) {
        failedSaves.current.set(field, { values: next, error: errorMessage(error) })
      }
      updateSaveState()
    })
  }

  function retrySave() {
    const retries = [...failedSaves.current.entries()]
    failedSaves.current.clear()
    for (const [field, failed] of retries) saveField(field, failed.values)
  }

  function changeText(field: 'name' | 'description' | 'effort', value: string) {
    const next = { ...input, [field]: value }
    setInput(next)
    if (textTimer.current) clearTimeout(textTimer.current)
    textTimer.current = setTimeout(() => saveField(field, next), 800)
  }

  function blurText(field: 'name' | 'description' | 'effort') {
    if (textTimer.current) clearTimeout(textTimer.current)
    saveField(field, input)
  }

  function changeAndSave<K extends IdeaEditableField>(field: K, value: IdeaEditableValues[K]) {
    const next = { ...input, [field]: value }
    setInput(next)
    saveField(field, next)
  }

  function activitiesChanged() {
    onActivitiesChanged()
  }

  const activities = activityData?.ideaId === idea.dredz_ideaid && activityData.revision === refreshKey ? activityData.activities : []
  const activitiesLoading = !activityData || activityData.ideaId !== idea.dredz_ideaid || activityData.revision !== refreshKey
  const activitiesError = activitiesLoading ? '' : activityData.error
  const people = withCurrentOption(lookups.people, input.ownerId, lookupName(lookups.peopleNames, input.ownerId))
  const products = withCurrentOption(lookups.products, input.productId, lookupName(lookups.productNames, input.productId))
  const linkedProjects = projects.filter(project => project._dredz_pm_ideaid_value === idea.dredz_ideaid)

  return <div className="task-detail-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <aside className="task-detail idea-detail" role="dialog" aria-modal="true" aria-label={`${idea.dredz_pm_name} details`}>
      <div className="task-detail-head">
        <div className="idea-detail-title">
          <p className="eyebrow">Idea details</p>
        <h2>{input.name || 'Untitled idea'}</h2>
        {saveState === 'error'
          ? <button className="link-button idea-save-state error" type="button" onClick={retrySave}>Couldn't save – Retry</button>
          : <span className={`idea-save-state ${saveState}`} role="status">{saveState === 'saving' ? 'Saving…' : 'Saved'}</span>}
        </div>
        <button className="icon-button" type="button" aria-label="Close idea details" onClick={onClose}><Icon name="x" /></button>
      </div>
      {saveState === 'error' && <p className="error" role="alert">Could not save this idea. {saveError}</p>}

      <div className="idea-edit-fields">
        <label>Title *<input value={input.name} onChange={event => changeText('name', event.target.value)} onBlur={() => blurText('name')} /></label>
        <label>Status<select value={input.stage} onChange={event => changeAndSave('stage', Number(event.target.value) as IdeaStage)}>
          {Object.entries(ideaStages).map(([stage, label]) => <option key={stage} value={stage}>{label}</option>)}
        </select></label>
        <label>Person<select value={input.ownerId} onChange={event => changeAndSave('ownerId', event.target.value)}>
          <option value="">Unassigned</option>
          {people.map(person => <option key={person.id} value={person.id} disabled={!lookups.people.some(option => option.id === person.id)}>{personName(person.name)}</option>)}
        </select></label>
        <label>Product<select value={input.productId} onChange={event => changeAndSave('productId', event.target.value)}>
          <option value="">No product</option>
          {products.map(product => <option key={product.id} value={product.id}>{product.name}</option>)}
        </select></label>
        <label>Effort<input type="number" min="0" step="0.25" value={input.effort} onChange={event => changeText('effort', event.target.value)} onBlur={() => blurText('effort')} /></label>
        <label className="wide">Description<textarea rows={4} value={input.description} onChange={event => changeText('description', event.target.value)} onBlur={() => blurText('description')} /></label>
      </div>

      {linkedProjects.length > 0 && <section className="idea-detail-projects">
        <h3>Linked projects</h3>
        {linkedProjects.map(project => <button type="button" className="link-button" key={project.dredz_project1id} onClick={() => onOpenProject(project.dredz_project1id)}>{project.dredz_pm_name}</button>)}
      </section>}

      <section className="card idea-detail-notes">
        <div className="card-head">
          <div><h3>Notes &amp; files</h3><span className="muted">{activities.filter(activity => activity.dredz_pm_attachments_name).length} files</span></div>
          <button type="button" className="secondary" onClick={() => setShowActivityForm(value => !value)}><Icon name="plus" size={15} />Add note</button>
        </div>
        {showActivityForm && <ActivityForm
          target={{ type: 'idea', id: idea.dredz_ideaid, name: idea.dredz_pm_name }}
          onCancel={() => setShowActivityForm(false)}
          onSaved={activitiesChanged} />}
        <ActivityTimeline activities={activities} people={lookups.peopleNames} loading={activitiesLoading} error={activitiesError} emptyMessage="No notes or files yet." />
        {activitiesError && <button type="button" className="secondary" onClick={activitiesChanged}>Try again</button>}
      </section>

      <div className="idea-detail-actions">
        {linkedProjects.length === 0 && <button type="button" className="secondary" onClick={() => onConvertToProject(idea)}>Convert to project</button>}
        <button type="button" className="secondary" onClick={onClose}>Close</button>
      </div>
    </aside>
  </div>
}
