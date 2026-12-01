import { useState } from 'react'
import { choices, teamProjectName } from '../config/dataverse'
import { createProject, createTask, errorMessage, personName } from '../data/projects'
import type { Lookups, Option, Project, TaskInput, TaskSaved } from '../data/projects'
import { LookupField } from './FormFields'

export function DelegateTaskForm({ projects, lookups, currentPersonId, teamProject, onSaved, onTeamProjectCreated, onCancel }: {
  projects: Project[]
  lookups: Lookups
  currentPersonId: string
  teamProject?: Project
  onSaved: (result: TaskSaved) => void
  onTeamProjectCreated: () => void
  onCancel: () => void
}) {
  const [input, setInput] = useState<TaskInput>(() => ({
    name: '',
    projectId: teamProject?.dredz_project1id ?? '',
    ownerId: '',
    requestedById: currentPersonId,
    dueDate: '',
    status: choices.notStarted,
    priority: choices.medium,
    description: '',
    estimatedHours: '',
  }))
  const [createdTeamProject, setCreatedTeamProject] = useState<Option | null>(null)
  const [saving, setSaving] = useState(false)
  const [creatingProject, setCreatingProject] = useState(false)
  const [error, setError] = useState('')
  const requester = lookups.peopleNames.find(person => person.id === currentPersonId)
  const projectOptions = [
    ...projects.map(project => ({ id: project.dredz_project1id, name: project.dredz_pm_name })),
    ...(createdTeamProject && !projects.some(project => project.dredz_project1id === createdTeamProject.id) ? [createdTeamProject] : []),
  ]

  function change<K extends keyof TaskInput>(key: K, value: TaskInput[K]) {
    setInput(previous => ({ ...previous, [key]: value }))
  }

  async function createTeamMattersProject() {
    if (creatingProject || !currentPersonId) return
    setCreatingProject(true)
    setError('')
    try {
      const project = await createProject({
        name: teamProjectName,
        kind: choices.internal,
        clientId: '',
        productId: '',
        ownerId: currentPersonId,
        stage: choices.lead,
        endDate: '',
        startDate: '',
        description: '',
        pinned: true,
        value: '',
        currencyId: '',
      })
      const option = { id: project.dredz_project1id, name: project.dredz_pm_name }
      setCreatedTeamProject(option)
      change('projectId', option.id)
      onTeamProjectCreated()
    } catch (error) {
      setError(`Could not create the ${teamProjectName} project. ${errorMessage(error)}`)
    } finally {
      setCreatingProject(false)
    }
  }

  return <section className="panel form-panel" aria-labelledby="delegate-task-title">
    <h2 id="delegate-task-title">Delegate task</h2>
    <form onSubmit={async event => {
      event.preventDefault()
      if (saving || creatingProject) return
      setSaving(true)
      setError('')
      try {
        onSaved(await createTask({ ...input, requestedById: currentPersonId }))
      } catch (error) {
        setError(`Could not delegate the task. ${errorMessage(error)}`)
      } finally {
        setSaving(false)
      }
    }}>
      <fieldset disabled={saving || creatingProject}>
        <div className="form-grid">
          <label className="wide">Task name *<input autoFocus required value={input.name} onChange={event => change('name', event.target.value)} /></label>
          <LookupField label="Assignee" required value={input.ownerId} options={lookups.people} onChange={value => change('ownerId', value)} />
          <label>Due date<input type="date" value={input.dueDate} onChange={event => change('dueDate', event.target.value)} /></label>
          <LookupField label="Project" required value={input.projectId} options={projectOptions} onChange={value => change('projectId', value)} />
          <label className="wide">Description<textarea rows={3} value={input.description} onChange={event => change('description', event.target.value)} /></label>
        </div>
        <p className="muted">Requester: {requester ? personName(requester.name) : 'Current user'}</p>
        {!teamProject && !createdTeamProject && <button type="button" className="secondary" onClick={() => { void createTeamMattersProject() }}>
          {creatingProject ? 'Creating project…' : `Create ${teamProjectName} project`}
        </button>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="submit">{saving ? 'Saving…' : 'Delegate task'}</button>
          <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
        </div>
      </fieldset>
    </form>
  </section>
}
