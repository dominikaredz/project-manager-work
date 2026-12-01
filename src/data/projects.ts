import type { IOperationResult } from '@microsoft/power-apps/data'
import type { IGetAllOptions } from '../generated/models/CommonModels'
import type { Dredz_project1s, Dredz_project1sBase } from '../generated/models/Dredz_project1sModel'
import type { Dredz_task1s, Dredz_task1sBase } from '../generated/models/Dredz_task1sModel'
import type { Dredz_activities, Dredz_activitiesBase } from '../generated/models/Dredz_activitiesModel'
import { Dredz_project1sService } from '../generated/services/Dredz_project1sService'
import { Dredz_task1sService } from '../generated/services/Dredz_task1sService'
import { Dredz_activitiesService } from '../generated/services/Dredz_activitiesService'
import { Dredz_clientsService } from '../generated/services/Dredz_clientsService'
import { Dredz_productsService } from '../generated/services/Dredz_productsService'
import { SystemusersService } from '../generated/services/SystemusersService'
import { TransactioncurrenciesService } from '../generated/services/TransactioncurrenciesService'
import { activityKindNames, activityKindValue, choices, entitySets, navigation, openProjectStages, projectStages, projectStateCodes, projectStatusCodes } from '../config/dataverse'

export type Project = Pick<Dredz_project1s, 'dredz_project1id' | 'dredz_pm_name' | 'dredz_pm_kind' | 'dredz_pm_stage' | 'dredz_pm_enddate' | 'dredz_pm_startdate' | 'dredz_pm_description' | 'dredz_pm_value' | 'dredz_pm_value_base' | 'dredz_pm_lastactivity' | 'createdon' | 'dredz_pm_pinned' | 'statecode' | 'statuscode' | '_dredz_pm_clientid_value' | '_dredz_pm_productid_value' | '_dredz_pm_owner_value' | '_dredz_pm_ideaid_value' | '_transactioncurrencyid_value'>
export type Task = Pick<Dredz_task1s, 'dredz_task1id' | 'dredz_pm_name' | 'dredz_pm_duedate' | 'dredz_pm_status' | 'dredz_pm_priority' | 'dredz_pm_description' | 'dredz_pm_estimatedhours' | 'createdon' | 'modifiedon' | '_dredz_pm_owner_value' | '_dredz_pm_requestedby_value' | '_dredz_pm_projectid_value'>
export type ProjectActivity = Omit<Pick<Dredz_activities, 'dredz_activityid' | 'dredz_pm_name' | 'dredz_pm_kind' | 'dredz_pm_date' | 'dredz_pm_summary' | 'dredz_pm_attachments_name' | 'createdby' | '_createdby_value' | '_dredz_pm_projectid_value' | '_dredz_pm_ideaid_value' | 'createdon'>, 'createdby'> & {
  createdby?: { fullname?: string }
}
export type ActivityTarget =
  | { type: 'project'; id: string; name: string }
  | { type: 'idea'; id: string; name: string }
export type ProjectActivityInput = {
  name: string
  kind: NonNullable<Dredz_activitiesBase['dredz_pm_kind']>
  date: string
  summary: string
  file?: File
}
export type ProjectActivitySaved = {
  activity: ProjectActivity
  attachmentError?: string
  lastActivityError?: string
}
export type Option = { id: string; name: string; email?: string; azureObjectId?: string }
export type ClientCountry = { id: string; country?: number }
export type ProductCategory = { id: string; category?: number }
export type SignedInIdentity = { systemUserId?: string; objectId?: string; userPrincipalName?: string }
export type Lookups = {
  clients: Option[]; products: Option[]; people: Option[]; currencies: Option[]
  clientNames: Option[]; productNames: Option[]; peopleNames: Option[]
  clientCountries: ClientCountry[]
  productCategories: ProductCategory[]
  baseCurrencyCode?: string
}
export type ProjectInput = {
  name: string; kind: NonNullable<Dredz_project1sBase['dredz_pm_kind']>
  clientId: string; productId: string; ownerId: string
  stage: NonNullable<Dredz_project1sBase['dredz_pm_stage']>
  endDate: string; startDate: string; description: string; pinned: boolean
  value: string; currencyId: string
}
export type TaskInput = {
  name: string; projectId: string; ownerId: string; requestedById: string
  dueDate: string; status: NonNullable<Dredz_task1sBase['dredz_pm_status']>
  priority: NonNullable<Dredz_task1sBase['dredz_pm_priority']>
  description: string; estimatedHours: string
}
export type TaskSaved = { projectId: string; activityDate: string; activityError?: string; taskId?: string }

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message
  return typeof error === 'string' ? error : 'Unknown error. Please try again.'
}

function unwrap<T>(result: IOperationResult<T>): T {
  if (!result.success) throw result.error ?? new Error('Dataverse did not confirm the operation.')
  return result.data
}

async function allPages<T>(getPage: (options: IGetAllOptions) => Promise<IOperationResult<T[]>>, options: IGetAllOptions) {
  const rows: T[] = []
  let skipToken: string | undefined
  do {
    const result = await getPage({ ...options, skipToken })
    rows.push(...unwrap(result))
    skipToken = result.skipToken
  } while (skipToken)
  return rows
}

export function validateRecordId(id: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error('The selected record ID is invalid.')
  }
  return id
}

function bind(entitySet: string, id: string) {
  return `/${entitySet}(${validateRecordId(id)})`
}

export function today() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function dateLabel(value?: string) {
  return value ? new Intl.DateTimeFormat('en-GB').format(new Date(`${value.slice(0, 10)}T12:00:00`)) : '—'
}

export function personName(name: string) {
  return name.replace(/\s*\([^)]*@[^)]*\)\s*$/, '')
}

export function initials(name: string) {
  const parts = personName(name).trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

export function daysUntil(value?: string) {
  if (!value) return undefined
  const due = new Date(`${value.slice(0, 10)}T12:00:00`).getTime()
  const now = new Date(`${today()}T12:00:00`).getTime()
  return Math.round((due - now) / 86400000)
}

export function lookupName(options: Option[], id?: string) {
  return id ? options.find(option => option.id === id)?.name ?? 'Record not in the active list' : '—'
}

export function findSystemUser(users: Option[], identity?: SignedInIdentity) {
  const systemUserId = identity?.systemUserId?.trim().toLowerCase()
  if (systemUserId) {
    const user = users.find(option => option.id.toLowerCase() === systemUserId)
    if (user) return user
  }
  const objectId = identity?.objectId?.trim().toLowerCase()
  if (objectId) {
    const user = users.find(option => option.azureObjectId?.trim().toLowerCase() === objectId)
    if (user) return user
  }
  const email = identity?.userPrincipalName?.trim().toLowerCase()
  return email ? users.find(option => option.email?.trim().toLowerCase() === email) : undefined
}

export function loadProjects(archived = false) {
  return allPages<Project>(options => Dredz_project1sService.getAll<Project>(options), {
    select: ['dredz_project1id', 'dredz_pm_name', 'dredz_pm_kind', 'dredz_pm_stage', 'dredz_pm_enddate', 'dredz_pm_startdate', 'dredz_pm_description', 'dredz_pm_value', 'dredz_pm_value_base', 'dredz_pm_lastactivity', 'createdon', 'dredz_pm_pinned', 'statecode', 'statuscode', '_dredz_pm_clientid_value', '_dredz_pm_productid_value', '_dredz_pm_owner_value', '_dredz_pm_ideaid_value', '_transactioncurrencyid_value'],
    filter: archived
      ? `statecode eq ${projectStateCodes.inactive}`
      : `statecode eq ${projectStateCodes.active} and (dredz_pm_stage eq null or (dredz_pm_stage ne ${choices.completed} and dredz_pm_stage ne ${choices.lost}))`,
    orderBy: archived ? ['dredz_pm_lastactivity desc', 'dredz_pm_name asc'] : ['dredz_pm_pinned desc', 'dredz_pm_name asc'],
  })
}

export async function countIncompleteTasks(projectId: string) {
  bind(entitySets.project, projectId)
  const tasks = await allPages<Pick<Dredz_task1s, 'dredz_task1id'>>(options => Dredz_task1sService.getAll<Pick<Dredz_task1s, 'dredz_task1id'>>(options), {
    select: ['dredz_task1id'],
    filter: `_dredz_pm_projectid_value eq ${projectId} and (dredz_pm_status eq null or dredz_pm_status ne ${choices.done})`,
  })
  return tasks.length
}

const taskSelect = ['dredz_task1id', 'dredz_pm_name', 'dredz_pm_duedate', 'dredz_pm_status', 'dredz_pm_priority', 'dredz_pm_description', 'dredz_pm_estimatedhours', 'createdon', 'modifiedon', '_dredz_pm_owner_value', '_dredz_pm_requestedby_value', '_dredz_pm_projectid_value']

export function loadAllTasks() {
  return allPages<Task>(options => Dredz_task1sService.getAll<Task>(options), {
    select: taskSelect,
    filter: 'statecode eq 0',
    orderBy: ['dredz_pm_duedate asc', 'dredz_pm_name asc'],
  })
}

export async function loadTask(taskId: string) {
  bind(entitySets.task, taskId)
  const result = await Dredz_task1sService.get<Task>(taskId, { select: taskSelect })
  return unwrap(result)
}

export function loadTasks(projectId: string, includeInactive = false) {
  bind(entitySets.project, projectId)
  return allPages<Task>(options => Dredz_task1sService.getAll<Task>(options), {
    select: taskSelect,
    filter: `${includeInactive ? '' : 'statecode eq 0 and '}_dredz_pm_projectid_value eq ${projectId}`,
    orderBy: ['dredz_pm_duedate asc', 'dredz_pm_name asc'],
  })
}

export async function loadLookups(): Promise<Lookups> {
  const [clients, products, people, allPeople, currencies] = await Promise.all([
    allPages(options => Dredz_clientsService.getAll<Pick<import('../generated/models/Dredz_clientsModel').Dredz_clients, 'dredz_clientid' | 'dredz_pm_name' | 'dredz_pm_country' | 'statecode'>>(options), { select: ['dredz_clientid', 'dredz_pm_name', 'dredz_pm_country', 'statecode'], orderBy: ['dredz_pm_name asc'] }),
    allPages(options => Dredz_productsService.getAll<Pick<import('../generated/models/Dredz_productsModel').Dredz_products, 'dredz_productid' | 'dredz_pm_name' | 'dredz_pm_category' | 'statecode'>>(options), { select: ['dredz_productid', 'dredz_pm_name', 'dredz_pm_category', 'statecode'], orderBy: ['dredz_pm_name asc'] }),
    allPages(options => SystemusersService.getAll<Pick<import('../generated/models/SystemusersModel').Systemusers, 'systemuserid' | 'fullname' | 'internalemailaddress' | 'azureactivedirectoryobjectid' | 'isdisabled' | 'accessmode'>>(options), {
      select: ['systemuserid', 'fullname', 'internalemailaddress', 'azureactivedirectoryobjectid', 'isdisabled', 'accessmode'],
      filter: 'isdisabled eq false and accessmode eq 0',
      orderBy: ['fullname asc'],
    }),
    allPages(options => SystemusersService.getAll<Pick<import('../generated/models/SystemusersModel').Systemusers, 'systemuserid' | 'fullname' | 'internalemailaddress' | 'azureactivedirectoryobjectid' | 'isdisabled' | 'accessmode'>>(options), {
      select: ['systemuserid', 'fullname', 'internalemailaddress', 'azureactivedirectoryobjectid', 'isdisabled', 'accessmode'],
      orderBy: ['fullname asc'],
    }),
    allPages(options => TransactioncurrenciesService.getAll<Pick<import('../generated/models/TransactioncurrenciesModel').Transactioncurrencies, 'transactioncurrencyid' | 'currencyname' | 'isocurrencycode' | 'exchangerate'>>(options), { select: ['transactioncurrencyid', 'currencyname', 'isocurrencycode', 'exchangerate'], filter: 'statecode eq 0', orderBy: ['isocurrencycode asc'] }),
  ])
  const systemUserOption = (row: typeof people[number]) => {
    const name = row.fullname?.trim()
    if (!name) throw new Error(`System user ${row.systemuserid} has no full name.`)
    return {
      id: row.systemuserid,
      name: row.internalemailaddress ? `${name} (${row.internalemailaddress})` : name,
      email: row.internalemailaddress || undefined,
      azureObjectId: row.azureactivedirectoryobjectid || undefined,
    }
  }
  const systemUserOptions = allPeople.filter(row => row.fullname?.trim()).map(systemUserOption)
  const activeSystemUserOptions = people.map(systemUserOption)
  const baseCurrencies = currencies.filter(row => row.exchangerate === 1)
  return {
    clients: clients.filter(row => row.statecode === 0).map(row => ({ id: row.dredz_clientid, name: row.dredz_pm_name })),
    clientNames: clients.map(row => ({ id: row.dredz_clientid, name: row.dredz_pm_name })),
    clientCountries: clients.map(row => ({ id: row.dredz_clientid, country: row.dredz_pm_country })),
    products: products.filter(row => row.statecode === 0).map(row => ({ id: row.dredz_productid, name: row.dredz_pm_name })),
    productNames: products.map(row => ({ id: row.dredz_productid, name: row.dredz_pm_name })),
    productCategories: products.map(row => ({ id: row.dredz_productid, category: row.dredz_pm_category })),
    people: activeSystemUserOptions,
    peopleNames: systemUserOptions,
    currencies: currencies.map(row => ({ id: row.transactioncurrencyid, name: row.isocurrencycode })),
    ...(baseCurrencies.length === 1 ? { baseCurrencyCode: baseCurrencies[0].isocurrencycode } : {}),
  }
}

function validateProject(input: ProjectInput) {
  if (!input.name.trim()) throw new Error('Enter a project name.')
  if (input.kind === choices.client && !input.clientId) throw new Error('Select a client for a client project.')
  if (!input.ownerId) throw new Error('Select an owner for the project.')
  if (input.startDate && input.endDate && input.endDate < input.startDate) throw new Error('The planned end date cannot be before the start date.')
  const hasValue = input.value.trim() !== ''
  if (hasValue && (!Number.isFinite(Number(input.value)) || Number(input.value) < 0)) throw new Error('Enter a valid, non-negative project value.')
  if (hasValue && !input.currencyId) throw new Error('Select a currency for the entered value.')
  return hasValue
}

function projectFields(input: ProjectInput, sourceIdeaId?: string): Pick<Dredz_project1sBase, 'dredz_pm_name'> & Partial<Omit<Dredz_project1sBase, 'dredz_project1id' | 'statecode' | 'dredz_pm_name'>> {
  const hasValue = input.value.trim() !== ''
  return {
    dredz_pm_name: input.name.trim(),
    dredz_pm_kind: input.kind,
    dredz_pm_stage: input.stage,
    dredz_pm_pinned: input.pinned,
    ...(input.kind === choices.client ? { [`${navigation.projectClient}@odata.bind`]: bind(entitySets.client, input.clientId) } : {}),
    ...(input.productId ? { [`${navigation.projectProduct}@odata.bind`]: bind(entitySets.product, input.productId) } : {}),
    ...(input.ownerId ? { [`${navigation.projectOwner}@odata.bind`]: bind(entitySets.systemUser, input.ownerId) } : {}),
    ...(sourceIdeaId ? { [`${navigation.projectIdea}@odata.bind`]: bind(entitySets.idea, sourceIdeaId) } : {}),
    ...(input.endDate ? { dredz_pm_enddate: input.endDate } : {}),
    ...(input.startDate ? { dredz_pm_startdate: input.startDate } : {}),
    ...(input.description.trim() ? { dredz_pm_description: input.description.trim() } : {}),
    ...(hasValue ? { dredz_pm_value: Number(input.value), [`${navigation.projectCurrency}@odata.bind`]: bind(entitySets.currency, input.currencyId) } : {}),
  }
}

export async function createProject(input: ProjectInput, sourceIdeaId?: string) {
  validateProject(input)
  return unwrap(await Dredz_project1sService.create({ ...projectFields(input, sourceIdeaId), statecode: projectStateCodes.active, dredz_pm_lastactivity: today() }))
}

export async function updateProject(id: string, input: ProjectInput, previousStage?: ProjectInput['stage']) {
  validateProject(input)
  const closed = input.stage === choices.completed || input.stage === choices.lost
  const record = {
    ...projectFields(input),
    ...(closed ? {
      statecode: projectStateCodes.inactive,
      statuscode: projectStatusCodes.inactive,
      dredz_pm_lastactivity: today(),
    } : {}),
    ...(previousStage !== undefined && previousStage !== input.stage ? { dredz_pm_lastactivity: today() } : {}),
    ...(input.kind !== choices.client ? { [`${navigation.projectClient}@odata.bind`]: null } : {}),
    ...(!input.productId ? { [`${navigation.projectProduct}@odata.bind`]: null } : {}),
    ...(!input.ownerId ? { [`${navigation.projectOwner}@odata.bind`]: null } : {}),
    ...(!input.endDate ? { dredz_pm_enddate: null } : {}),
    ...(!input.startDate ? { dredz_pm_startdate: null } : {}),
    ...(!input.description.trim() ? { dredz_pm_description: null } : {}),
    ...(input.value.trim() === '' ? { dredz_pm_value: null, [`${navigation.projectCurrency}@odata.bind`]: null } : {}),
  }
  unwrap(await Dredz_project1sService.update(id, record as Partial<Omit<Dredz_project1sBase, 'dredz_project1id'>>))
  if (previousStage !== undefined && previousStage !== input.stage) await createStageActivity(id, previousStage, input.stage)
}

export type ProjectInputField = keyof ProjectInput

export async function updateProjectField(id: string, input: ProjectInput, field: ProjectInputField, previousStage?: ProjectInput['stage']) {
  validateProject(input)
  if (field === 'stage' && (input.stage === choices.completed || input.stage === choices.lost)) {
    throw new Error('Use the project close dialog to select a Completed or Lost stage.')
  }

  const patch: Record<string, unknown> = {
    name: { dredz_pm_name: input.name.trim() },
    kind: {
      dredz_pm_kind: input.kind,
      [`${navigation.projectClient}@odata.bind`]: input.kind === choices.client ? bind(entitySets.client, input.clientId) : null,
    },
    clientId: { [`${navigation.projectClient}@odata.bind`]: input.clientId ? bind(entitySets.client, input.clientId) : null },
    productId: { [`${navigation.projectProduct}@odata.bind`]: input.productId ? bind(entitySets.product, input.productId) : null },
    ownerId: { [`${navigation.projectOwner}@odata.bind`]: bind(entitySets.systemUser, input.ownerId) },
    stage: { dredz_pm_stage: input.stage, dredz_pm_lastactivity: today() },
    endDate: { dredz_pm_enddate: input.endDate || null },
    startDate: { dredz_pm_startdate: input.startDate || null },
    description: { dredz_pm_description: input.description.trim() || null },
    pinned: { dredz_pm_pinned: input.pinned },
    value: {
      dredz_pm_value: input.value.trim() === '' ? null : Number(input.value),
      [`${navigation.projectCurrency}@odata.bind`]: input.value.trim() === '' ? null : bind(entitySets.currency, input.currencyId),
    },
    currencyId: {
      dredz_pm_value: input.value.trim() === '' ? null : Number(input.value),
      [`${navigation.projectCurrency}@odata.bind`]: input.value.trim() === '' ? null : bind(entitySets.currency, input.currencyId),
    },
  }

  unwrap(await Dredz_project1sService.update(
    id,
    patch[field] as Partial<Omit<Dredz_project1sBase, 'dredz_project1id'>>,
  ))
  if (field === 'stage' && previousStage !== undefined && previousStage !== input.stage) {
    await createStageActivity(id, previousStage, input.stage)
  }
}

export async function moveProjectToStage(id: string, stage: ProjectInput['stage'], previousStage: ProjectInput['stage']) {
  if (!(stage in openProjectStages)) throw new Error('Select an active project stage.')
  bind(entitySets.project, id)
  unwrap(await Dredz_project1sService.update(id, {
    dredz_pm_stage: stage,
    dredz_pm_lastactivity: today(),
  }))
  if (previousStage !== stage) await createStageActivity(id, previousStage, stage)
}

export async function closeProject(id: string, stage: ProjectInput['stage'], previousStage: ProjectInput['stage']) {
  if (stage !== choices.completed && stage !== choices.lost) throw new Error('Select the Completed or Lost stage.')
  bind(entitySets.project, id)
  unwrap(await Dredz_project1sService.update(id, {
    dredz_pm_stage: stage,
    statecode: projectStateCodes.inactive,
    statuscode: projectStatusCodes.inactive,
    dredz_pm_lastactivity: today(),
  }))
  if (previousStage !== stage) await createStageActivity(id, previousStage, stage)
}

export async function restoreProject(id: string, stage: ProjectInput['stage'], previousStage: ProjectInput['stage']) {
  if (!(stage in openProjectStages)) throw new Error('Select an active project stage.')
  bind(entitySets.project, id)
  unwrap(await Dredz_project1sService.update(id, {
    dredz_pm_stage: stage,
    statecode: projectStateCodes.active,
    statuscode: projectStatusCodes.active,
    dredz_pm_lastactivity: today(),
  }))
  if (previousStage !== stage) await createStageActivity(id, previousStage, stage)
}

export async function updateLastActivity(projectId: string, date: string) {
  unwrap(await Dredz_project1sService.update(projectId, { dredz_pm_lastactivity: date }))
}

const activityProjectBind = `${navigation.activityProject}@odata.bind` as const
const activityIdeaBind = `${navigation.activityIdea}@odata.bind` as const

async function createStageActivity(projectId: string, previousStage: ProjectInput['stage'], nextStage: ProjectInput['stage']) {
  bind(entitySets.project, projectId)
  const record: Omit<Dredz_activitiesBase, 'dredz_activityid'> = {
    dredz_pm_name: `Stage: ${projectStages[previousStage]} → ${projectStages[nextStage]}`,
    dredz_pm_kind: activityKindValue(activityKindNames.stageChange),
    dredz_pm_date: today(),
    [activityProjectBind]: bind(entitySets.project, projectId),
    statecode: 0,
  }
  unwrap(await Dredz_activitiesService.create(record))
}

export async function loadProjectActivities(projectId: string) {
  bind(entitySets.project, projectId)
  return allPages<ProjectActivity>(options => Dredz_activitiesService.getAll<ProjectActivity>(options), {
    select: ['dredz_activityid', 'dredz_pm_name', 'dredz_pm_kind', 'dredz_pm_date', 'dredz_pm_summary', 'dredz_pm_attachments_name', 'createdon', '_createdby_value'],
    expand: ['createdby($select=fullname)'],
    filter: `statecode eq 0 and _${navigation.activityProject}_value eq ${projectId}`,
    orderBy: ['dredz_pm_date desc', 'createdon desc'],
  })
}

export async function loadProjectStageChanges(projectIds: string[]) {
  const activities: ProjectActivity[] = []
  for (let index = 0; index < projectIds.length; index += 20) {
    const batch = projectIds.slice(index, index + 20)
    const filter = `statecode eq 0 and dredz_pm_kind eq ${activityKindValue(activityKindNames.stageChange)} and (${batch.map(id => {
      validateRecordId(id)
      return `_${navigation.activityProject}_value eq ${id}`
    }).join(' or ')})`
    activities.push(...await allPages<ProjectActivity>(options => Dredz_activitiesService.getAll<ProjectActivity>(options), {
      select: ['dredz_activityid', 'dredz_pm_name', 'dredz_pm_kind', 'dredz_pm_date', 'createdon', '_dredz_pm_projectid_value'],
      filter,
    }))
  }
  return activities
}

export async function loadIdeaActivities(ideaId: string) {
  bind(entitySets.idea, ideaId)
  return allPages<ProjectActivity>(options => Dredz_activitiesService.getAll<ProjectActivity>(options), {
    select: ['dredz_activityid', 'dredz_pm_name', 'dredz_pm_kind', 'dredz_pm_date', 'dredz_pm_summary', 'dredz_pm_attachments_name', 'createdon', '_createdby_value'],
    expand: ['createdby($select=fullname)'],
    filter: `statecode eq 0 and _${navigation.activityIdea}_value eq ${ideaId}`,
    orderBy: ['dredz_pm_date desc', 'createdon desc'],
  })
}

export async function loadIdeaActivityFileCounts(ideaIds: string[]) {
  const counts = new Map<string, number>()
  for (let index = 0; index < ideaIds.length; index += 20) {
    const batch = ideaIds.slice(index, index + 20)
    if (!batch.length) continue
    const filter = `statecode eq 0 and (${batch.map(id => {
      bind(entitySets.idea, id)
      return `_${navigation.activityIdea}_value eq ${id}`
    }).join(' or ')})`
    const activities = await allPages<ProjectActivity>(options => Dredz_activitiesService.getAll<ProjectActivity>(options), {
      select: ['dredz_activityid', 'dredz_pm_attachments_name', '_dredz_pm_ideaid_value'],
      filter,
    })
    for (const activity of activities) {
      const ideaId = activity._dredz_pm_ideaid_value
      if (ideaId && activity.dredz_pm_attachments_name) counts.set(ideaId, (counts.get(ideaId) ?? 0) + 1)
    }
  }
  return counts
}

export async function loadLatestProjectActivityKind(projectId: string) {
  bind(entitySets.project, projectId)
  const activities = unwrap(await Dredz_activitiesService.getAll<ProjectActivity>({
    select: ['dredz_activityid', 'dredz_pm_kind', 'dredz_pm_date', 'createdon'],
    filter: `statecode eq 0 and _${navigation.activityProject}_value eq ${projectId}`,
    orderBy: ['dredz_pm_date desc', 'createdon desc'],
    top: 1,
  }))
  return activities[0]?.dredz_pm_kind
}

export async function loadLatestProjectActivityKinds(projectIds: string[]) {
  const latestKinds = new Map<string, ProjectActivity['dredz_pm_kind']>()
  for (let index = 0; index < projectIds.length; index += 6) {
    const batch = projectIds.slice(index, index + 6)
    const results = await Promise.all(batch.map(async projectId => [projectId, await loadLatestProjectActivityKind(projectId)] as const))
    for (const [projectId, kind] of results) latestKinds.set(projectId, kind)
  }
  return latestKinds
}

async function createActivity(target: Pick<ActivityTarget, 'type' | 'id'>, input: ProjectActivityInput): Promise<ProjectActivitySaved> {
  if (!input.name.trim()) throw new Error('Enter an update title.')
  if (!input.date) throw new Error('Select an update date.')
  const entitySet = target.type === 'project' ? entitySets.project : entitySets.idea
  bind(entitySet, target.id)
  const record: Omit<Dredz_activitiesBase, 'dredz_activityid'> = {
    dredz_pm_name: input.name.trim(),
    dredz_pm_kind: input.kind,
    dredz_pm_date: input.date,
    dredz_pm_summary: input.summary.trim() || undefined,
    ...(target.type === 'project'
      ? { [activityProjectBind]: bind(entitySets.project, target.id) }
      : { [activityIdeaBind]: bind(entitySets.idea, target.id) }),
    statecode: 0,
  }
  const activity = unwrap(await Dredz_activitiesService.create(record)) as ProjectActivity
  let attachmentError: string | undefined
  let lastActivityError: string | undefined
  if (input.file) {
    try { await uploadActivityAttachment(activity.dredz_activityid, input.file) }
    catch (error) { attachmentError = errorMessage(error) }
  }
  if (target.type === 'project') {
    try { await updateLastActivity(target.id, today()) }
    catch (error) { lastActivityError = errorMessage(error) }
  }
  return { activity, attachmentError, lastActivityError }
}

export async function createProjectActivity(projectId: string, input: ProjectActivityInput) {
  return createActivity({ type: 'project', id: projectId }, input)
}

export async function createIdeaActivity(ideaId: string, input: ProjectActivityInput) {
  return createActivity({ type: 'idea', id: ideaId }, input)
}

export async function uploadActivityAttachment(activityId: string, file: File) {
  unwrap(await Dredz_activitiesService.upload(activityId, 'dredz_pm_attachments', file, file.name))
}

export const uploadProjectActivityAttachment = uploadActivityAttachment

export async function downloadActivityAttachment(activityId: string) {
  return unwrap(await Dredz_activitiesService.downloadFile(activityId, 'dredz_pm_attachments'))
}

export const downloadProjectActivityAttachment = downloadActivityAttachment

function validateTask(input: TaskInput) {
  if (!input.name.trim()) throw new Error('Enter a task name.')
  if (!input.projectId) throw new Error('Select a project.')
  const hours = input.estimatedHours.trim() === '' ? undefined : Number(input.estimatedHours)
  if (hours !== undefined && (!Number.isFinite(hours) || hours < 0)) throw new Error('Estimated hours must be a non-negative number.')
  return hours
}

function taskFields(input: TaskInput): Pick<Dredz_task1sBase, 'dredz_pm_name' | 'dredz_pm_projectid@odata.bind'> & Partial<Omit<Dredz_task1sBase, 'dredz_task1id' | 'statecode' | 'dredz_pm_name' | 'dredz_pm_projectid@odata.bind'>> {
  const hours = validateTask(input)
  return {
    dredz_pm_name: input.name.trim(),
    [`${navigation.taskProject}@odata.bind` as const]: bind(entitySets.project, input.projectId),
    dredz_pm_status: input.status,
    dredz_pm_priority: input.priority,
    ...(input.ownerId ? { [`${navigation.taskOwner}@odata.bind`]: bind(entitySets.systemUser, input.ownerId) } : {}),
    ...(input.requestedById ? { [`${navigation.taskRequestedBy}@odata.bind`]: bind(entitySets.systemUser, input.requestedById) } : {}),
    ...(input.dueDate ? { dredz_pm_duedate: input.dueDate } : {}),
    ...(input.description.trim() ? { dredz_pm_description: input.description.trim() } : {}),
    ...(hours !== undefined ? { dredz_pm_estimatedhours: hours } : {}),
  }
}

async function updateTaskActivity(projectId: string): Promise<TaskSaved> {
  const activityDate = today()
  try {
    await updateLastActivity(projectId, activityDate)
    return { projectId, activityDate }
  } catch (error) {
    return { projectId, activityDate, activityError: errorMessage(error) }
  }
}

export async function createTask(input: TaskInput): Promise<TaskSaved> {
  validateTask(input)
  const task = unwrap(await Dredz_task1sService.create({ ...taskFields(input), statecode: 0 }))
  return { ...(await updateTaskActivity(input.projectId)), taskId: task.dredz_task1id }
}

export async function updateTask(id: string, input: TaskInput): Promise<TaskSaved> {
  validateTask(input)
  const record = {
    ...taskFields(input),
    ...(!input.ownerId ? { [`${navigation.taskOwner}@odata.bind`]: null } : {}),
    ...(!input.requestedById ? { [`${navigation.taskRequestedBy}@odata.bind`]: null } : {}),
    ...(!input.dueDate ? { dredz_pm_duedate: null } : {}),
    ...(!input.description.trim() ? { dredz_pm_description: null } : {}),
    ...(input.estimatedHours.trim() === '' ? { dredz_pm_estimatedhours: null } : {}),
  }
  unwrap(await Dredz_task1sService.update(id, record as Partial<Omit<Dredz_task1sBase, 'dredz_task1id'>>))
  return updateTaskActivity(input.projectId)
}

export async function updateTaskStatus(id: string, projectId: string, status: TaskInput['status']): Promise<TaskSaved> {
  bind(entitySets.project, projectId)
  unwrap(await Dredz_task1sService.update(id, { dredz_pm_status: status }))
  return updateTaskActivity(projectId)
}

export async function deleteTask(id: string, projectId: string): Promise<TaskSaved> {
  bind(entitySets.task, id)
  bind(entitySets.project, projectId)
  unwrap(await Dredz_task1sService.delete(id))
  return updateTaskActivity(projectId)
}
