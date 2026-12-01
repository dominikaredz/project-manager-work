import type { IOperationResult } from '@microsoft/power-apps/data'
import type { IGetAllOptions } from '../generated/models/CommonModels'
import type { Dredz_ideas, Dredz_ideasBase } from '../generated/models/Dredz_ideasModel'
import type { Dredz_project1s } from '../generated/models/Dredz_project1sModel'
import { Dredz_ideasService } from '../generated/services/Dredz_ideasService'
import { Dredz_project1sService } from '../generated/services/Dredz_project1sService'
import { dictionaryStateCodes, entitySets, ideaStages, navigation } from '../config/dataverse'

export type Idea = Pick<Dredz_ideas, 'dredz_ideaid' | 'dredz_pm_name' | 'dredz_pm_description' | 'dredz_pm_effort' | 'dredz_pm_stage' | '_dredz_pm_owner_value' | '_dredz_pm_productid_value'>
export type IdeaStage = NonNullable<Dredz_ideasBase['dredz_pm_stage']>
export type IdeaInput = {
  name: string
  description: string
  stage: IdeaStage
  ownerId?: string
  productId?: string
}
export type IdeaEditableField = 'name' | 'description' | 'stage' | 'ownerId' | 'productId' | 'effort'
export type IdeaEditableValues = {
  name: string
  description: string
  stage: IdeaStage
  ownerId: string
  productId: string
  effort: string
}
export type IdeaProject = Pick<Dredz_project1s, 'dredz_project1id' | 'dredz_pm_name' | 'dredz_pm_stage' | 'statecode' | '_dredz_pm_ideaid_value'>
export type IdeaFilters = {
  stage: string
  ownerId: string
  effortMin: string
  effortMax: string
}

export const unassignedIdeaOwner = 'unassigned'

function effortBound(value: string) {
  if (!value.trim()) return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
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

function bind(entitySet: string, id: string) {
  validateId(id)
  return `/${entitySet}(${id})`
}

function validateId(id: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error('The selected record ID is invalid.')
  }
  return id
}

type NullableIdeaPatch = Omit<
  Partial<Omit<Dredz_ideasBase, 'dredz_ideaid'>>,
  'dredz_pm_description' | 'dredz_pm_effort' | 'dredz_pm_owner@odata.bind' | 'dredz_pm_productid@odata.bind'
> & {
  dredz_pm_description?: string | null
  dredz_pm_effort?: number | null
  'dredz_pm_owner@odata.bind'?: string | null
  'dredz_pm_productid@odata.bind'?: string | null
}

function ideaPatch(field: IdeaEditableField, values: IdeaEditableValues): NullableIdeaPatch {
  switch (field) {
    case 'name': {
      const name = values.name.trim()
      if (!name) throw new Error('Enter an idea title.')
      return { dredz_pm_name: name }
    }
    case 'description':
      return { dredz_pm_description: values.description.trim() || null }
    case 'stage':
      if (!(values.stage in ideaStages)) throw new Error('Select a valid idea status.')
      return { dredz_pm_stage: values.stage }
    case 'ownerId':
      return { 'dredz_pm_owner@odata.bind': values.ownerId ? bind(entitySets.systemUser, values.ownerId) : null }
    case 'productId':
      return { 'dredz_pm_productid@odata.bind': values.productId ? bind(entitySets.product, values.productId) : null }
    case 'effort': {
      if (!values.effort.trim()) return { dredz_pm_effort: null }
      const effort = Number(values.effort)
      if (!Number.isFinite(effort) || effort < 0) throw new Error('Effort must be a non-negative number.')
      return { dredz_pm_effort: effort }
    }
  }
}

export async function updateIdeaField(id: string, field: IdeaEditableField, values: IdeaEditableValues) {
  bind(entitySets.idea, id)
  const patch = ideaPatch(field, values)
  // Dataverse accepts null to clear nullable fields; generated types only model these fields as optional.
  unwrap(await Dredz_ideasService.update(id, patch as Partial<Omit<Dredz_ideasBase, 'dredz_ideaid'>>))
}

export function filterIdeas(ideas: readonly Idea[], filters: IdeaFilters): Idea[] {
  const min = effortBound(filters.effortMin)
  const max = effortBound(filters.effortMax)
  return ideas.filter(idea => {
    if (filters.stage && String(idea.dredz_pm_stage ?? '') !== filters.stage) return false
    if (filters.ownerId === unassignedIdeaOwner && idea._dredz_pm_owner_value) return false
    if (filters.ownerId && filters.ownerId !== unassignedIdeaOwner && idea._dredz_pm_owner_value !== filters.ownerId) return false
    const effort = idea.dredz_pm_effort
    if ((min !== undefined || max !== undefined) && effort == null) return false
    if (min !== undefined && effort !== undefined && effort < min) return false
    if (max !== undefined && effort !== undefined && effort > max) return false
    return true
  })
}

const ideaSelect = ['dredz_ideaid', 'dredz_pm_name', 'dredz_pm_description', 'dredz_pm_effort', 'dredz_pm_stage', '_dredz_pm_owner_value', '_dredz_pm_productid_value']

export function loadIdeas() {
  return allPages<Idea>(options => Dredz_ideasService.getAll<Idea>(options), {
    select: ideaSelect,
    filter: `statecode eq ${dictionaryStateCodes.active}`,
    orderBy: ['dredz_pm_name asc'],
  })
}

export async function createIdea(input: IdeaInput): Promise<Idea> {
  const name = input.name.trim()
  if (!name) throw new Error('Enter an idea title.')
  const record: Omit<Dredz_ideasBase, 'dredz_ideaid'> = {
    dredz_pm_name: name,
    dredz_pm_stage: input.stage,
    statecode: dictionaryStateCodes.active,
    ...(input.description.trim() ? { dredz_pm_description: input.description.trim() } : {}),
    ...(input.ownerId ? { [`${navigation.ideaOwner}@odata.bind`]: bind(entitySets.systemUser, input.ownerId) } : {}),
    ...(input.productId ? { [`${navigation.ideaProduct}@odata.bind`]: bind(entitySets.product, input.productId) } : {}),
  }
  return unwrap(await Dredz_ideasService.create(record))
}

export async function updateIdeaStage(id: string, stage: IdeaStage) {
  bind(entitySets.idea, id)
  if (!(stage in ideaStages)) throw new Error('Select a valid idea status.')
  unwrap(await Dredz_ideasService.update(id, { dredz_pm_stage: stage }))
}

export async function loadIdeaName(id: string) {
  bind(entitySets.idea, id)
  const idea = unwrap(await Dredz_ideasService.get<Pick<Dredz_ideas, 'dredz_ideaid' | 'dredz_pm_name'>>(id, {
    select: ['dredz_ideaid', 'dredz_pm_name'],
  }))
  return idea.dredz_pm_name
}

export async function loadIdeaProjects(ideaIds: string[]): Promise<IdeaProject[]> {
  const projects: IdeaProject[] = []
  for (let index = 0; index < ideaIds.length; index += 20) {
    const batch = ideaIds.slice(index, index + 20)
    if (batch.length === 0) continue
    const filter = `(${batch.map(id => `_dredz_pm_ideaid_value eq ${validateId(id)}`).join(' or ')})`
    projects.push(...await allPages<IdeaProject>(options => Dredz_project1sService.getAll<IdeaProject>(options), {
      select: ['dredz_project1id', 'dredz_pm_name', 'dredz_pm_stage', 'statecode', '_dredz_pm_ideaid_value'],
      filter,
      orderBy: ['dredz_pm_name asc'],
    }))
  }
  return projects
}

