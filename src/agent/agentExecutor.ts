import { activityKinds, choices, clientCountries, clientIndustries, firstIdeaStageValue, ideaStages, productCategories, projectKinds, projectStages, taskPriorities, taskStatuses, taskTemplateCategoryNames } from '../config/dataverse'
import type { DictionaryInput } from '../data/dictionaries'
import type { IdeaInput, IdeaStage } from '../data/ideas'
import type { ProjectInput, TaskInput } from '../data/projects'
import type { TaskTemplateInput } from '../data/taskTemplates'
import { validatePlan } from './agentValidation'
import type { AgentAction, IdRef } from './agentTypes'
import type { AgentActivityInput, AppDataApi } from './agentDataApi'

export interface StepResult {
  index: number
  type: string
  ok: boolean
  id?: string
  details?: string
  error?: string
}

function textValue(params: Record<string, unknown>, key: string): string {
  const value = params[key]
  if (value === undefined || value === null || value === '') return ''
  if (typeof value !== 'string') throw new Error(`${key} must be text.`)
  return value
}

function optionalNumber(params: Record<string, unknown>, key: string): number | undefined {
  const value = params[key]
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new Error(`${key} must be a non-negative number.`)
  return value
}

function choiceValue<T extends number>(params: Record<string, unknown>, key: string, options: object, fallback?: T): T {
  const value = params[key]
  if (value === undefined || value === null || value === '') {
    if (fallback !== undefined) return fallback
    throw new Error(`${key} is required.`)
  }
  const allowed = Object.keys(options).map(Number)
  if (typeof value !== 'number' || !allowed.includes(value)) throw new Error(`${key} has an invalid value.`)
  return value as T
}

function projectInput(params: Record<string, unknown>): ProjectInput {
  const value = optionalNumber(params, 'value')
  return {
    name: textValue(params, 'name'),
    kind: choiceValue<ProjectInput['kind']>(params, 'kind', projectKinds, choices.internal),
    clientId: textValue(params, 'clientId'),
    productId: textValue(params, 'productId'),
    ownerId: textValue(params, 'ownerId'),
    stage: choiceValue<ProjectInput['stage']>(params, 'stage', projectStages, choices.lead),
    startDate: textValue(params, 'startDate'),
    endDate: textValue(params, 'endDate'),
    description: textValue(params, 'description'),
    pinned: typeof params.pinned === 'boolean' ? params.pinned : false,
    value: value === undefined ? '' : String(value),
    currencyId: textValue(params, 'currencyId'),
  }
}

function projectPatch(params: Record<string, unknown>): Partial<ProjectInput> {
  const patch: Partial<ProjectInput> = {}
  if ('name' in params) patch.name = textValue(params, 'name')
  if ('kind' in params) patch.kind = choiceValue<ProjectInput['kind']>(params, 'kind', projectKinds)
  if ('clientId' in params) patch.clientId = textValue(params, 'clientId')
  if ('productId' in params) patch.productId = textValue(params, 'productId')
  if ('ownerId' in params) patch.ownerId = textValue(params, 'ownerId')
  if ('stage' in params) patch.stage = choiceValue<ProjectInput['stage']>(params, 'stage', projectStages)
  if ('startDate' in params) patch.startDate = textValue(params, 'startDate')
  if ('endDate' in params) patch.endDate = textValue(params, 'endDate')
  if ('description' in params) patch.description = textValue(params, 'description')
  if ('pinned' in params) {
    if (typeof params.pinned !== 'boolean') throw new Error('pinned must be true or false.')
    patch.pinned = params.pinned
  }
  if ('value' in params) {
    const value = optionalNumber(params, 'value')
    patch.value = value === undefined ? '' : String(value)
  }
  if ('currencyId' in params) patch.currencyId = textValue(params, 'currencyId')
  return patch
}

function taskInput(params: Record<string, unknown>): TaskInput {
  const hours = optionalNumber(params, 'estimatedHours')
  return {
    name: textValue(params, 'name'),
    projectId: textValue(params, 'projectId'),
    ownerId: textValue(params, 'ownerId'),
    requestedById: textValue(params, 'requestedById'),
    dueDate: textValue(params, 'dueDate'),
    status: choiceValue<TaskInput['status']>(params, 'status', taskStatuses, choices.notStarted),
    priority: choiceValue<TaskInput['priority']>(params, 'priority', taskPriorities, choices.medium),
    description: textValue(params, 'description'),
    estimatedHours: hours === undefined ? '' : String(hours),
  }
}

function taskPatch(params: Record<string, unknown>): Partial<TaskInput> {
  const patch: Partial<TaskInput> = {}
  if ('name' in params) patch.name = textValue(params, 'name')
  if ('projectId' in params) patch.projectId = textValue(params, 'projectId')
  if ('ownerId' in params) patch.ownerId = textValue(params, 'ownerId')
  if ('requestedById' in params) patch.requestedById = textValue(params, 'requestedById')
  if ('dueDate' in params) patch.dueDate = textValue(params, 'dueDate')
  if ('status' in params) patch.status = choiceValue<TaskInput['status']>(params, 'status', taskStatuses)
  if ('priority' in params) patch.priority = choiceValue<TaskInput['priority']>(params, 'priority', taskPriorities)
  if ('description' in params) patch.description = textValue(params, 'description')
  if ('estimatedHours' in params) {
    const hours = optionalNumber(params, 'estimatedHours')
    patch.estimatedHours = hours === undefined ? '' : String(hours)
  }
  return patch
}

function activityInput(params: Record<string, unknown>): AgentActivityInput {
  const input: AgentActivityInput = { name: textValue(params, 'name') }
  if (params.kind !== undefined && params.kind !== null && params.kind !== '') {
    input.kind = choiceValue<number>(params, 'kind', activityKinds)
  }
  if (params.date !== undefined && params.date !== null && params.date !== '') input.date = textValue(params, 'date')
  if (params.summary !== undefined && params.summary !== null) input.summary = textValue(params, 'summary')
  return input
}

function ideaInput(params: Record<string, unknown>): IdeaInput & { effort?: number } {
  const input: IdeaInput & { effort?: number } = {
    name: textValue(params, 'name'),
    description: textValue(params, 'description'),
    stage: choiceValue<IdeaStage>(params, 'stage', ideaStages, firstIdeaStageValue()),
  }
  if (params.ownerId) input.ownerId = textValue(params, 'ownerId')
  if (params.productId) input.productId = textValue(params, 'productId')
  const effort = optionalNumber(params, 'effort')
  if (effort !== undefined) input.effort = effort
  return input
}

function ideaPatch(params: Record<string, unknown>): Partial<IdeaInput & { effort?: number }> {
  const patch: Partial<IdeaInput & { effort?: number }> = {}
  if ('name' in params) patch.name = textValue(params, 'name')
  if ('description' in params) patch.description = textValue(params, 'description')
  if ('stage' in params) patch.stage = choiceValue<IdeaStage>(params, 'stage', ideaStages)
  if ('ownerId' in params) patch.ownerId = textValue(params, 'ownerId')
  if ('productId' in params) patch.productId = textValue(params, 'productId')
  if ('effort' in params) patch.effort = optionalNumber(params, 'effort')
  return patch
}

function dictionaryInput(params: Record<string, unknown>, kind: 'client' | 'product'): Partial<DictionaryInput> {
  const input: Partial<DictionaryInput> = {}
  if ('name' in params) input.name = textValue(params, 'name')
  if (kind === 'client') {
    if ('contact' in params) input.contact = textValue(params, 'contact')
    if ('country' in params && params.country != null && params.country !== '') {
      input.country = choiceValue<NonNullable<DictionaryInput['country']>>(params, 'country', clientCountries)
    }
    if ('industry' in params && params.industry != null && params.industry !== '') {
      input.industry = choiceValue<NonNullable<DictionaryInput['industry']>>(params, 'industry', clientIndustries)
    }
  } else if ('category' in params && params.category != null && params.category !== '') {
    input.category = choiceValue<NonNullable<DictionaryInput['category']>>(params, 'category', productCategories)
  }
  return input
}

function taskTemplateInput(params: Record<string, unknown>): Partial<TaskTemplateInput> {
  const input: Partial<TaskTemplateInput> = {}
  if ('name' in params) input.name = textValue(params, 'name')
  if ('category' in params && params.category != null && params.category !== '') {
    input.category = choiceValue<NonNullable<TaskTemplateInput['category']>>(params, 'category', taskTemplateCategoryNames)
  }
  if ('estimatedHours' in params) input.estimatedHours = optionalNumber(params, 'estimatedHours')
  if ('order' in params) input.order = optionalNumber(params, 'order')
  return input
}

function stringArray(value: unknown, key: string): string[] {
  if (!Array.isArray(value) || !value.every(item => typeof item === 'string')) throw new Error(`${key} must be a list of IDs.`)
  return value
}

function resolveReference(value: string, created: (string | undefined)[], index: number): string {
  if (!value.startsWith('$')) return value
  const ref = value as IdRef
  const createdId = created[Number(ref.slice(1))]
  if (!createdId || Number(ref.slice(1)) >= index) throw new Error(`Record ${value} was not created by an earlier action.`)
  return createdId
}

function resolveIds(params: Record<string, unknown>, created: (string | undefined)[], index: number) {
  return Object.fromEntries(Object.entries(params).map(([key, value]) => [
    key,
    key.endsWith('Id') && typeof value === 'string' ? resolveReference(value, created, index) : value,
  ]))
}

export async function executePlan(api: AppDataApi, actions: AgentAction[]): Promise<StepResult[]> {
  const validationErrors = validatePlan(actions)
  if (validationErrors.length) throw new Error(`The assistant proposed an invalid change: ${validationErrors.join(' ')}`)
  const created: (string | undefined)[] = []
  const results: StepResult[] = []

  for (const [index, action] of actions.entries()) {
    try {
      const params = resolveIds(action.params, created, index)
      let id: string | undefined
      let details: string | undefined
      switch (action.type) {
        case 'createProject': id = await api.createProject(projectInput(params)); break
        case 'updateProject': {
          const projectId = textValue(params, 'projectId')
          const current = await api.getProjectForm(projectId)
          await api.updateProject(projectId, { ...current, ...projectPatch(params) })
          break
        }
        case 'changeProjectStage':
          await api.changeProjectStage(textValue(params, 'projectId'), choiceValue<ProjectInput['stage']>(params, 'stage', projectStages))
          break
        case 'convertIdeaToProject': {
          const ideaId = textValue(params, 'ideaId')
          const input = projectInput(params)
          id = await api.convertIdeaToProject(ideaId, input)
          break
        }
        case 'createTask': id = await api.createTask(taskInput(params)); break
        case 'updateTask': {
          const taskId = textValue(params, 'taskId')
          const current = await api.getTaskForm(taskId)
          await api.updateTask(taskId, { ...current, ...taskPatch(params) })
          break
        }
        case 'changeTaskStatus':
          await api.changeTaskStatus(textValue(params, 'taskId'), choiceValue<TaskInput['status']>(params, 'status', taskStatuses))
          break
        case 'addTasksFromTemplates': {
          const summary = await api.addTasksFromTemplates(textValue(params, 'projectId'), stringArray(params.templateIds, 'templateIds'))
          details = `${summary.created} tasks created; ${summary.skipped} duplicates skipped.`
          if (summary.errors.length) throw new Error(`${details} Some tasks failed: ${summary.errors.join(' ')}`)
          break
        }
        case 'addProjectActivity': id = await api.addProjectActivity(textValue(params, 'projectId'), activityInput(params)); break
        case 'addIdeaNote': id = await api.addIdeaNote(textValue(params, 'ideaId'), activityInput(params)); break
        case 'createIdea': id = await api.createIdea(ideaInput(params)); break
        case 'updateIdea': {
          const patch = { ...params }
          delete patch.ideaId
          await api.updateIdea(textValue(params, 'ideaId'), ideaPatch(patch))
          break
        }
        case 'changeIdeaStage':
          await api.changeIdeaStage(textValue(params, 'ideaId'), choiceValue<IdeaStage>(params, 'stage', ideaStages))
          break
        case 'createClient': id = await api.saveClient(null, dictionaryInput(params, 'client')); break
        case 'updateClient': {
          const patch = { ...params }
          delete patch.clientId
          id = await api.saveClient(textValue(params, 'clientId'), dictionaryInput(patch, 'client'))
          break
        }
        case 'createProduct': id = await api.saveProduct(null, dictionaryInput(params, 'product')); break
        case 'updateProduct': {
          const patch = { ...params }
          delete patch.productId
          id = await api.saveProduct(textValue(params, 'productId'), dictionaryInput(patch, 'product'))
          break
        }
        case 'createTaskTemplate': id = await api.saveTaskTemplate(null, taskTemplateInput(params)); break
        case 'updateTaskTemplate': {
          const patch = { ...params }
          delete patch.templateId
          id = await api.saveTaskTemplate(textValue(params, 'templateId'), taskTemplateInput(patch))
          break
        }
        default: throw new Error('Unsupported action.')
      }
      created[index] = id
      results.push({ index, type: action.type, ok: true, id, details })
    } catch (error) {
      results.push({ index, type: action.type, ok: false, error: error instanceof Error ? error.message : String(error) })
      break
    }
  }
  return results
}