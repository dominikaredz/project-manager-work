import { activityKindNames, activityKindValue, activityKinds, choices, firstIdeaStageValue, ideaStageValue, openProjectStages, projectStateCodes } from '../config/dataverse'
import { createDictionary, loadDictionaries, updateDictionary } from '../data/dictionaries'
import type { DictionaryInput, DictionaryItem } from '../data/dictionaries'
import { createIdea, loadIdeas, updateIdeaField, updateIdeaStage } from '../data/ideas'
import type { IdeaEditableField, IdeaEditableValues, IdeaInput, IdeaStage } from '../data/ideas'
import { closeProject, createProject, createProjectActivity, createIdeaActivity, createTask, loadProjects, loadTask, loadTasks, moveProjectToStage, restoreProject, today, updateProject, updateTask, updateTaskStatus } from '../data/projects'
import type { Project, ProjectActivityInput, ProjectInput, Task, TaskInput } from '../data/projects'
import { createTasksFromTemplates, createTaskTemplate, loadTaskTemplates, updateTaskTemplate } from '../data/taskTemplates'
import type { TaskTemplate, TaskTemplateInput } from '../data/taskTemplates'

export type AgentActivityInput = { name: string; kind?: number; date?: string; summary?: string }
export type AgentIdeaInput = IdeaInput & { effort?: number }

export interface AppDataApi {
  createProject(input: ProjectInput): Promise<string>
  updateProject(projectId: string, input: ProjectInput): Promise<void>
  getProjectForm(projectId: string): Promise<ProjectInput>
  changeProjectStage(projectId: string, stage: ProjectInput['stage']): Promise<void>
  convertIdeaToProject(ideaId: string, input: ProjectInput): Promise<string>
  createTask(input: TaskInput): Promise<string>
  updateTask(taskId: string, input: TaskInput): Promise<void>
  getTaskForm(taskId: string): Promise<TaskInput>
  changeTaskStatus(taskId: string, status: TaskInput['status']): Promise<void>
  addTasksFromTemplates(projectId: string, templateIds: string[]): Promise<{ created: number; skipped: number; errors: string[] }>
  addProjectActivity(projectId: string, input: AgentActivityInput): Promise<string>
  addIdeaNote(ideaId: string, input: AgentActivityInput): Promise<string>
  createIdea(input: AgentIdeaInput): Promise<string>
  updateIdea(ideaId: string, patch: Partial<AgentIdeaInput>): Promise<void>
  changeIdeaStage(ideaId: string, stage: IdeaStage): Promise<void>
  saveClient(id: string | null, input: Partial<DictionaryInput>): Promise<string>
  saveProduct(id: string | null, input: Partial<DictionaryInput>): Promise<string>
  saveTaskTemplate(id: string | null, input: Partial<TaskTemplateInput>): Promise<string>
}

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

async function findProject(projectId: string): Promise<Project> {
  const [active, archived] = await Promise.all([loadProjects(false), loadProjects(true)])
  const project = [...active, ...archived].find(row => row.dredz_project1id === projectId)
  if (!project) throw new Error('The project could not be found.')
  return project
}

function taskInput(task: Task): TaskInput {
  return {
    name: task.dredz_pm_name,
    projectId: task._dredz_pm_projectid_value ?? '',
    ownerId: task._dredz_pm_owner_value ?? '',
    requestedById: task._dredz_pm_requestedby_value ?? '',
    dueDate: task.dredz_pm_duedate?.slice(0, 10) ?? '',
    status: task.dredz_pm_status ?? choices.notStarted,
    priority: task.dredz_pm_priority ?? choices.medium,
    description: task.dredz_pm_description ?? '',
    estimatedHours: task.dredz_pm_estimatedhours == null ? '' : String(task.dredz_pm_estimatedhours),
  }
}

function ideaEditableValues(idea: Awaited<ReturnType<typeof loadIdeas>>[number]): IdeaEditableValues {
  return {
    name: idea.dredz_pm_name,
    description: idea.dredz_pm_description ?? '',
    stage: idea.dredz_pm_stage ?? firstIdeaStageValue(),
    ownerId: idea._dredz_pm_owner_value ?? '',
    productId: idea._dredz_pm_productid_value ?? '',
    effort: idea.dredz_pm_effort == null ? '' : String(idea.dredz_pm_effort),
  }
}

function choiceValue<T extends number>(value: number | undefined, options: object, field: string): T {
  const allowed = Object.keys(options).map(Number)
  if (value === undefined || !allowed.includes(value)) throw new Error(`Select a valid ${field}.`)
  return value as T
}

function mergeDictionaryInput(current: DictionaryItem, input: Partial<DictionaryInput>): DictionaryInput {
  return {
    name: input.name ?? current.name,
    contact: input.contact ?? current.contact,
    country: input.country ?? current.country,
    industry: input.industry ?? current.industry,
    category: input.category ?? current.category,
  }
}

async function saveDictionary(kind: 'client' | 'product', id: string | null, input: Partial<DictionaryInput>): Promise<string> {
  let saved: DictionaryItem
  if (id) {
    const current = (await loadDictionaries(kind, true)).find(item => item.id === id)
    if (!current) throw new Error(`The ${kind} could not be found.`)
    saved = await updateDictionary(kind, id, mergeDictionaryInput(current, input))
  } else {
    if (!input.name) throw new Error(`A ${kind} name is required.`)
    saved = await createDictionary(kind, { ...input, name: input.name })
  }
  return saved.id
}

export function createAgentDataApi(): AppDataApi {
  return {
    async createProject(input) {
      return (await createProject(input)).dredz_project1id
    },
    async updateProject(projectId, input) {
      const current = await findProject(projectId)
      const previousStage = current.dredz_pm_stage ?? choices.lead
      if (current.statecode === projectStateCodes.inactive && Object.prototype.hasOwnProperty.call(openProjectStages, input.stage)) {
        await updateProject(projectId, { ...input, stage: previousStage }, previousStage)
        await restoreProject(projectId, input.stage, previousStage)
        return
      }
      await updateProject(projectId, input, previousStage)
    },
    async getProjectForm(projectId) {
      return projectInput(await findProject(projectId))
    },
    async changeProjectStage(projectId, stage) {
      const current = await findProject(projectId)
      const previousStage = current.dredz_pm_stage ?? choices.lead
      if (current.statecode === projectStateCodes.inactive) {
        await restoreProject(projectId, stage, previousStage)
      } else if (stage === choices.completed || stage === choices.lost) {
        await closeProject(projectId, stage, previousStage)
      } else {
        await moveProjectToStage(projectId, stage, previousStage)
      }
    },
    async convertIdeaToProject(ideaId, input) {
      const project = await createProject(input, ideaId)
      await updateIdeaStage(ideaId, ideaStageValue('Converted'))
      return project.dredz_project1id
    },
    async createTask(input) {
      const saved = await createTask(input)
      if (!saved.taskId) throw new Error('The task was created, but its ID was not returned.')
      if (saved.activityError) throw new Error(`Task ${saved.taskId} was created, but project activity was not updated. ${saved.activityError}`)
      return saved.taskId
    },
    async updateTask(taskId, input) {
      const result = await updateTask(taskId, input)
      if (result.activityError) throw new Error(`Task was saved, but project activity was not updated. ${result.activityError}`)
    },
    async getTaskForm(taskId) {
      return taskInput(await loadTask(taskId))
    },
    async changeTaskStatus(taskId, status) {
      const task = await loadTask(taskId)
      const projectId = task._dredz_pm_projectid_value
      if (!projectId) throw new Error('The task has no project.')
      const result = await updateTaskStatus(taskId, projectId, status)
      if (result.activityError) throw new Error(`Task status was saved, but project activity was not updated. ${result.activityError}`)
    },
    async addTasksFromTemplates(projectId, templateIds) {
      const [project, templates, tasks] = await Promise.all([
        findProject(projectId), loadTaskTemplates(), loadTasks(projectId),
      ])
      const templateIdsSet = new Set(templateIds)
      const selectedTemplates = templates.filter(template => templateIdsSet.has(template.id))
      if (selectedTemplates.length !== templateIdsSet.size) throw new Error('One or more task templates are unavailable.')
      return createTasksFromTemplates(projectId, project._dredz_pm_owner_value ?? '', selectedTemplates, tasks)
    },
    async addProjectActivity(projectId, input) {
      const result = await createProjectActivity(projectId, {
        name: input.name,
        kind: choiceValue<ProjectActivityInput['kind']>(input.kind ?? activityKindValue(activityKindNames.update), activityKinds, 'activity kind'),
        date: input.date ?? today(),
        summary: input.summary ?? '',
      })
      if (result.lastActivityError) throw new Error(`Activity was created, but the project's last activity was not updated. ${result.lastActivityError}`)
      return result.activity.dredz_activityid
    },
    async addIdeaNote(ideaId, input) {
      const result = await createIdeaActivity(ideaId, {
        name: input.name,
        kind: choiceValue<ProjectActivityInput['kind']>(input.kind ?? activityKindValue(activityKindNames.update), activityKinds, 'activity kind'),
        date: input.date ?? today(),
        summary: input.summary ?? '',
      })
      return result.activity.dredz_activityid
    },
    async createIdea(input) {
      const idea = await createIdea(input)
      if (input.effort !== undefined) {
        await updateIdeaField(idea.dredz_ideaid, 'effort', {
          name: idea.dredz_pm_name, description: idea.dredz_pm_description ?? '',
          stage: idea.dredz_pm_stage ?? firstIdeaStageValue(), ownerId: '', productId: '', effort: String(input.effort),
        })
      }
      return idea.dredz_ideaid
    },
    async updateIdea(ideaId, patch) {
      const idea = (await loadIdeas()).find(item => item.dredz_ideaid === ideaId)
      if (!idea) throw new Error('The idea could not be found.')
      const values = ideaEditableValues(idea)
      if (patch.name !== undefined) values.name = patch.name
      if (patch.description !== undefined) values.description = patch.description
      if (patch.stage !== undefined) values.stage = patch.stage
      if (patch.ownerId !== undefined) values.ownerId = patch.ownerId ?? ''
      if (patch.productId !== undefined) values.productId = patch.productId ?? ''
      if (patch.effort !== undefined) values.effort = patch.effort == null ? '' : String(patch.effort)
      const fields: IdeaEditableField[] = []
      if (patch.name !== undefined) fields.push('name')
      if (patch.description !== undefined) fields.push('description')
      if (patch.stage !== undefined) fields.push('stage')
      if (patch.ownerId !== undefined) fields.push('ownerId')
      if (patch.productId !== undefined) fields.push('productId')
      if (patch.effort !== undefined) fields.push('effort')
      for (const field of fields) await updateIdeaField(ideaId, field, values)
    },
    async changeIdeaStage(ideaId, stage) {
      await updateIdeaStage(ideaId, stage)
    },
    async saveClient(id, input) {
      return saveDictionary('client', id, input)
    },
    async saveProduct(id, input) {
      return saveDictionary('product', id, input)
    },
    async saveTaskTemplate(id, input) {
      if (!id) {
        if (!input.name) throw new Error('A task template name is required.')
        return (await createTaskTemplate({ ...input, name: input.name })).id
      }
      const current = (await loadTaskTemplates(true)).find((template: TaskTemplate) => template.id === id)
      if (!current) throw new Error('The task template could not be found.')
      return (await updateTaskTemplate(id, {
        name: input.name ?? current.name,
        category: input.category ?? current.category,
        estimatedHours: input.estimatedHours ?? current.estimatedHours,
        order: input.order ?? current.order,
      })).id
    },
  }
}