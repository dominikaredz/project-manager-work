import type { IOperationResult } from '@microsoft/power-apps/data'
import type { IGetAllOptions } from '../generated/models/CommonModels'
import type { Dredz_tasktemplates, Dredz_tasktemplatesBase } from '../generated/models/Dredz_tasktemplatesModel'
import { Dredz_tasktemplatesdredz_pm_category } from '../generated/models/Dredz_tasktemplatesModel'
import { Dredz_productsdredz_pm_category } from '../generated/models/Dredz_productsModel'
import { Dredz_tasktemplatesService } from '../generated/services/Dredz_tasktemplatesService'
import { choices, dictionaryStateCodes, dictionaryStatusCodes } from '../config/dataverse'
import { createTask, errorMessage } from './projects'
import type { Task, TaskInput } from './projects'

export type TaskTemplate = {
  id: string
  name: string
  category?: keyof typeof Dredz_tasktemplatesdredz_pm_category
  order?: number
  estimatedHours?: number
  statecode: number
}

export type TaskTemplateInput = {
  name: string
  category?: keyof typeof Dredz_tasktemplatesdredz_pm_category
  order?: number
  estimatedHours?: number
}

export type TaskTemplateCreationSummary = {
  created: number
  skipped: number
  errors: string[]
}

function unwrap<T>(result: IOperationResult<T>): T {
  if (!result.success) throw result.error ?? new Error('Dataverse did not confirm the operation.')
  return result.data
}

async function allPages<T>(
  getPage: (options: IGetAllOptions) => Promise<IOperationResult<T[]>>,
  options: IGetAllOptions,
): Promise<T[]> {
  const rows: T[] = []
  let skipToken: string | undefined
  do {
    const result = await getPage({ ...options, skipToken })
    rows.push(...unwrap(result))
    skipToken = result.skipToken
  } while (skipToken)
  return rows
}

function mapTemplate(row: Pick<Dredz_tasktemplates, 'dredz_tasktemplateid' | 'dredz_pm_name' | 'dredz_pm_category' | 'dredz_pm_order' | 'dredz_pm_estimatedhours' | 'statecode'>): TaskTemplate {
  return {
    id: row.dredz_tasktemplateid,
    name: row.dredz_pm_name,
    category: row.dredz_pm_category,
    order: row.dredz_pm_order,
    estimatedHours: row.dredz_pm_estimatedhours,
    statecode: row.statecode,
  }
}

export function sortTaskTemplates(templates: readonly TaskTemplate[]): TaskTemplate[] {
  return [...templates].sort((a, b) => {
    const categoryA = a.category == null ? '' : Dredz_tasktemplatesdredz_pm_category[a.category]
    const categoryB = b.category == null ? '' : Dredz_tasktemplatesdredz_pm_category[b.category]
    return categoryA.localeCompare(categoryB)
      || (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER)
      || a.name.localeCompare(b.name)
  })
}

export async function loadTaskTemplates(includeHidden = false): Promise<TaskTemplate[]> {
  const rows = await allPages<Pick<Dredz_tasktemplates, 'dredz_tasktemplateid' | 'dredz_pm_name' | 'dredz_pm_category' | 'dredz_pm_order' | 'dredz_pm_estimatedhours' | 'statecode'>>(
    options => Dredz_tasktemplatesService.getAll(options),
    {
      select: ['dredz_tasktemplateid', 'dredz_pm_name', 'dredz_pm_category', 'dredz_pm_order', 'dredz_pm_estimatedhours', 'statecode'],
      filter: includeHidden ? undefined : `statecode eq ${dictionaryStateCodes.active}`,
      orderBy: ['dredz_pm_category asc', 'dredz_pm_order asc', 'dredz_pm_name asc'],
    },
  )
  return sortTaskTemplates(rows.map(mapTemplate))
}

function validateInput(input: TaskTemplateInput): TaskTemplateInput {
  const name = input.name.trim()
  if (!name) throw new Error('A task template name is required.')
  if (input.order !== undefined && (!Number.isInteger(input.order) || input.order < 0)) {
    throw new Error('Template order must be a non-negative whole number.')
  }
  if (input.estimatedHours !== undefined && (!Number.isFinite(input.estimatedHours) || input.estimatedHours < 0)) {
    throw new Error('Estimated hours must be a non-negative number.')
  }
  return { ...input, name }
}

function templateFields(input: TaskTemplateInput) {
  const values = validateInput(input)
  return {
    dredz_pm_name: values.name,
    ...(values.category !== undefined ? { dredz_pm_category: values.category } : {}),
    ...(values.order !== undefined ? { dredz_pm_order: values.order } : {}),
    ...(values.estimatedHours !== undefined ? { dredz_pm_estimatedhours: values.estimatedHours } : {}),
  }
}

export async function createTaskTemplate(input: TaskTemplateInput): Promise<TaskTemplate> {
  const row = unwrap(await Dredz_tasktemplatesService.create({
    statecode: dictionaryStateCodes.active,
    ...templateFields(input),
  }))
  return mapTemplate(row)
}

export async function updateTaskTemplate(id: string, input: TaskTemplateInput): Promise<TaskTemplate> {
  const fields = templateFields(input)
  const row = unwrap(await Dredz_tasktemplatesService.update(id, {
    ...fields,
    dredz_pm_category: fields.dredz_pm_category ?? null,
    dredz_pm_order: fields.dredz_pm_order ?? null,
    dredz_pm_estimatedhours: fields.dredz_pm_estimatedhours ?? null,
  } as Partial<Omit<Dredz_tasktemplatesBase, 'dredz_tasktemplateid'>>))
  return mapTemplate(row)
}

export async function hideTaskTemplate(id: string): Promise<void> {
  unwrap(await Dredz_tasktemplatesService.update(id, {
    statecode: dictionaryStateCodes.inactive,
    statuscode: dictionaryStatusCodes.inactive,
  }))
}

export async function restoreTaskTemplate(id: string): Promise<void> {
  unwrap(await Dredz_tasktemplatesService.update(id, {
    statecode: dictionaryStateCodes.active,
    statuscode: dictionaryStatusCodes.active,
  }))
}

export function matchTaskTemplatesByCategory<T extends { category?: number }>(
  templates: readonly T[],
  productCategory?: number,
  productCategoryLabels: Readonly<Record<number, string>> = Dredz_productsdredz_pm_category,
  templateCategoryLabels: Readonly<Record<number, string>> = Dredz_tasktemplatesdredz_pm_category,
): T[] {
  if (productCategory == null) return []
  const productLabel = productCategoryLabels[productCategory]
  if (!productLabel) return []
  return templates.filter(template => template.category != null && templateCategoryLabels[template.category] === productLabel)
}

export function planTemplateTaskCreation(templates: readonly TaskTemplate[], existingTasks: readonly Pick<Task, 'dredz_pm_name'>[]) {
  const names = new Set(existingTasks.map(task => task.dredz_pm_name.trim().toLocaleLowerCase()))
  const toCreate: TaskTemplate[] = []
  let skipped = 0
  for (const template of templates) {
    const normalizedName = template.name.trim().toLocaleLowerCase()
    if (names.has(normalizedName)) {
      skipped += 1
      continue
    }
    names.add(normalizedName)
    toCreate.push(template)
  }
  return { toCreate, skipped }
}

function taskInputFromTemplate(template: TaskTemplate, projectId: string, ownerId: string): TaskInput {
  return {
    name: template.name,
    projectId,
    ownerId,
    requestedById: '',
    dueDate: '',
    status: choices.notStarted,
    priority: choices.medium,
    description: '',
    estimatedHours: template.estimatedHours == null ? '' : String(template.estimatedHours),
  }
}

export async function createTasksFromTemplates(
  projectId: string,
  ownerId: string,
  templates: readonly TaskTemplate[],
  existingTasks: readonly Pick<Task, 'dredz_pm_name'>[],
): Promise<TaskTemplateCreationSummary> {
  if (!ownerId) throw new Error('The project must have an owner before adding template tasks.')
  const plan = planTemplateTaskCreation(templates, existingTasks)
  const summary: TaskTemplateCreationSummary = { created: 0, skipped: plan.skipped, errors: [] }
  for (const template of plan.toCreate) {
    try {
      const saved = await createTask(taskInputFromTemplate(template, projectId, ownerId))
      summary.created += 1
      if (saved.activityError) summary.errors.push(`"${template.name}": task saved, but project activity could not be updated. ${saved.activityError}`)
    } catch (error) {
      summary.errors.push(`"${template.name}": ${errorMessage(error)}`)
    }
  }
  return summary
}
