import {
  activityKindNames,
  activityKindValue,
  clientCountries,
  clientIndustries,
  ideaStages,
  ideaStageValue,
  manualActivityKindOptions,
  productCategories,
  projectKinds,
  projectStages,
  taskPriorities,
  taskStatuses,
} from '../config/dataverse'
import type { ActionType } from './agentTypes'

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const REF = /^\$\d+$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

export const PLAN_LIMITS = {
  maxActions: 10,
  perType: {
    createProject: 3,
    convertIdeaToProject: 3,
    createTask: 10,
    createClient: 3,
    createProduct: 3,
    createTaskTemplate: 3,
  },
} as const satisfies { maxActions: number; perType: Partial<Record<ActionType, number>> }

type LimitedActionType = keyof typeof PLAN_LIMITS.perType

const LIMIT_DESCRIPTIONS: Record<LimitedActionType, string> = {
  createProject: 'creates {count} projects',
  convertIdeaToProject: 'converts {count} ideas to projects',
  createTask: 'creates {count} tasks',
  createClient: 'creates {count} clients',
  createProduct: 'creates {count} products',
  createTaskTemplate: 'creates {count} task templates',
}

function choiceValues(options: object) {
  return Object.keys(options).map(Number)
}

const convertedIdeaStage = ideaStageValue('Converted')
const stageChangeKind = activityKindValue(activityKindNames.stageChange)
const CHOICES = {
  projectKind: choiceValues(projectKinds),
  projectStage: choiceValues(projectStages),
  taskStatus: choiceValues(taskStatuses),
  taskPriority: choiceValues(taskPriorities),
  country: choiceValues(clientCountries),
  industry: choiceValues(clientIndustries),
  category: choiceValues(productCategories),
  ideaStage: choiceValues(ideaStages).filter(value => value !== convertedIdeaStage),
  activityKind: manualActivityKindOptions().map(([value]) => Number(value)).filter(value => value !== stageChangeKind),
} as const

type ChoiceName = keyof typeof CHOICES
type Rule = 'id' | 'idReq' | 'text' | 'textReq' | 'date' | 'num' | 'bool' | 'ids'
  | ChoiceName | `${ChoiceName}Req`

const projectFields: Record<string, Rule> = {
  name: 'text', kind: 'projectKind', ownerId: 'id', clientId: 'id', productId: 'id',
  startDate: 'date', endDate: 'date', description: 'text', value: 'num', currencyId: 'id', pinned: 'bool',
}
const taskFields: Record<string, Rule> = {
  projectId: 'id', name: 'text', ownerId: 'id', requestedById: 'id', dueDate: 'date',
  priority: 'taskPriority', estimatedHours: 'num', description: 'text',
}
const activityFields: Record<string, Rule> = { name: 'textReq', kind: 'activityKind', date: 'date', summary: 'text' }

const SCHEMA: Record<ActionType, Record<string, Rule>> = {
  createProject: { ...projectFields, name: 'textReq', kind: 'projectKindReq', ownerId: 'idReq', stage: 'projectStage' },
  updateProject: { projectId: 'idReq', ...projectFields },
  changeProjectStage: { projectId: 'idReq', stage: 'projectStageReq' },
  convertIdeaToProject: { ideaId: 'idReq', ...projectFields, name: 'textReq', kind: 'projectKindReq', ownerId: 'idReq', stage: 'projectStage' },
  createTask: { ...taskFields, projectId: 'idReq', name: 'textReq', status: 'taskStatus' },
  updateTask: { taskId: 'idReq', ...taskFields },
  changeTaskStatus: { taskId: 'idReq', status: 'taskStatusReq' },
  addTasksFromTemplates: { projectId: 'idReq', templateIds: 'ids' },
  addProjectActivity: { projectId: 'idReq', ...activityFields },
  addIdeaNote: { ideaId: 'idReq', ...activityFields },
  createIdea: { name: 'textReq', description: 'text', ownerId: 'id', productId: 'id', effort: 'num', stage: 'ideaStage' },
  updateIdea: { ideaId: 'idReq', name: 'text', description: 'text', ownerId: 'id', productId: 'id', effort: 'num' },
  changeIdeaStage: { ideaId: 'idReq', stage: 'ideaStageReq' },
  createClient: { name: 'textReq', contact: 'text', country: 'country', industry: 'industry' },
  updateClient: { clientId: 'idReq', name: 'text', contact: 'text', country: 'country', industry: 'industry' },
  createProduct: { name: 'textReq', category: 'category' },
  updateProduct: { productId: 'idReq', name: 'text', category: 'category' },
  createTaskTemplate: { name: 'textReq', category: 'category', estimatedHours: 'num', order: 'num' },
  updateTaskTemplate: { templateId: 'idReq', name: 'text', category: 'category', estimatedHours: 'num', order: 'num' },
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isActionType(value: string): value is ActionType {
  return Object.prototype.hasOwnProperty.call(SCHEMA, value)
}

function isLimitedActionType(value: string): value is LimitedActionType {
  return Object.prototype.hasOwnProperty.call(PLAN_LIMITS.perType, value)
}

function check(rule: Rule, value: unknown, index: number): string | null {
  const required = rule.endsWith('Req')
  const base = (required ? rule.slice(0, -3) : rule) as Rule
  if (value === undefined || value === null || value === '') return required ? 'is required' : null
  switch (base) {
    case 'id': {
      if (typeof value !== 'string') return 'must be an ID'
      if (REF.test(value)) return Number(value.slice(1)) < index ? null : 'refers to a later action'
      return GUID.test(value) ? null : 'must be a GUID'
    }
    case 'ids':
      return Array.isArray(value) && value.length > 0 && value.every(item => typeof item === 'string' && GUID.test(item))
        ? null : 'must be a list of GUIDs'
    case 'text': return typeof value === 'string' && value.trim() ? null : 'must be text'
    case 'date': return typeof value === 'string' && DATE.test(value) ? null : 'must be YYYY-MM-DD'
    case 'num': return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? null : 'must be a number >= 0'
    case 'bool': return typeof value === 'boolean' ? null : 'must be true/false'
    default: {
      const allowed = CHOICES[base as ChoiceName] as readonly number[]
      return typeof value === 'number' && allowed.includes(value) ? null : 'has an invalid value'
    }
  }
}

export function validatePlan(actions: readonly unknown[]): string[] {
  const errors: string[] = []
  const counts: Partial<Record<LimitedActionType, number>> = {}
  if (actions.length === 0) errors.push('The plan is empty.')
  if (actions.length > PLAN_LIMITS.maxActions) {
    errors.push(`This plan has ${actions.length} actions; the assistant can perform at most ${PLAN_LIMITS.maxActions} at once. Please split the request.`)
  }
  actions.forEach((action, index) => {
    if (!isRecord(action) || typeof action.type !== 'string' || !isActionType(action.type)) {
      const type = isRecord(action) && typeof action.type === 'string' ? action.type : 'undefined'
      errors.push(`#${index + 1}: unknown action "${type}".`)
      return
    }
    if (isLimitedActionType(action.type)) {
      counts[action.type] = (counts[action.type] ?? 0) + 1
    }
    if (!isRecord(action.params)) {
      errors.push(`#${index + 1} ${action.type}: params must be an object.`)
      return
    }
    const schema = SCHEMA[action.type]
    for (const key of Object.keys(action.params)) {
      if (!Object.prototype.hasOwnProperty.call(schema, key)) errors.push(`#${index + 1} ${action.type}: unexpected field "${key}".`)
    }
    for (const [key, rule] of Object.entries(schema)) {
      const error = check(rule, action.params[key], index)
      if (error) errors.push(`#${index + 1} ${action.type}: ${key} ${error}.`)
    }
  })
  for (const type in PLAN_LIMITS.perType) {
    if (isLimitedActionType(type)) {
      const count = counts[type] ?? 0
      const limit = PLAN_LIMITS.perType[type]
      if (count > limit) {
        errors.push(`This plan ${LIMIT_DESCRIPTIONS[type].replace('{count}', String(count))}; the assistant can ${type === 'convertIdeaToProject' ? 'convert' : 'create'} at most ${limit} at once. Please split the request.`)
      }
    }
  }
  return errors
}