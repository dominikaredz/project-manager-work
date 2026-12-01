import type { Dredz_project1sdredz_pm_kind, Dredz_project1sdredz_pm_stage } from '../generated/models/Dredz_project1sModel'
import { Dredz_activitiesdredz_pm_kind } from '../generated/models/Dredz_activitiesModel'
import type { Dredz_activitiesdredz_pm_kind as ActivityKind } from '../generated/models/Dredz_activitiesModel'
import type { Dredz_task1sdredz_pm_priority, Dredz_task1sdredz_pm_status } from '../generated/models/Dredz_task1sModel'
import type { Dredz_clientsdredz_pm_country, Dredz_clientsdredz_pm_industry } from '../generated/models/Dredz_clientsModel'
import type { Dredz_productsdredz_pm_category } from '../generated/models/Dredz_productsModel'
import { Dredz_tasktemplatesdredz_pm_category } from '../generated/models/Dredz_tasktemplatesModel'
import { Dredz_ideasdredz_pm_stage } from '../generated/models/Dredz_ideasModel'

export const entitySets = {
  project: 'dredz_project1s',
  task: 'dredz_task1s',
  activity: 'dredz_activities',
  client: 'dredz_clients',
  product: 'dredz_products',
  idea: 'dredz_ideas',
  systemUser: 'systemusers',
  currency: 'transactioncurrencies',
} as const

export const navigation = {
  projectClient: 'dredz_pm_clientid',
  projectProduct: 'dredz_pm_productid',
  projectOwner: 'dredz_pm_owner',
  projectIdea: 'dredz_pm_ideaid',
  ideaOwner: 'dredz_pm_owner',
  ideaProduct: 'dredz_pm_productid',
  projectCurrency: 'transactioncurrencyid',
  taskProject: 'dredz_pm_projectid',
  taskOwner: 'dredz_pm_owner',
  taskRequestedBy: 'dredz_pm_requestedby',
  activityProject: 'dredz_pm_projectid',
  activityIdea: 'dredz_pm_ideaid',
} as const

export const activityKinds = Dredz_activitiesdredz_pm_kind satisfies Record<ActivityKind, string>

export const activityKindNames = {
  update: 'Update',
  escalation: 'Escalation',
  stageChange: 'Stage change',
} as const

export function manualActivityKindOptions() {
  const stageChangeKind = activityKindValue(activityKindNames.stageChange)
  return Object.entries(activityKinds).filter(([kind]) => Number(kind) !== stageChangeKind)
}

export function activityKindValue(label: string): ActivityKind {
  const entry = Object.entries(activityKinds).find(([, optionLabel]) => optionLabel === label)
  if (!entry) throw new Error(`Activity kind "${label}" is missing from the generated model.`)
  return Number(entry[0]) as ActivityKind
}

export const projectKinds = {
  707970000: 'Client',
  707970001: 'Internal',
} satisfies Record<Dredz_project1sdredz_pm_kind, string>

export const projectStages = {
  707970000: 'Lead',
  707970001: 'Opportunity',
  707970002: 'Budget approved',
  707970003: 'POC',
  707970004: 'In progress',
  707970005: 'Completed',
  707970006: 'Lost',
} satisfies Record<Dredz_project1sdredz_pm_stage, string>

export const openProjectStages = {
  707970000: projectStages[707970000],
  707970001: projectStages[707970001],
  707970002: projectStages[707970002],
  707970003: projectStages[707970003],
  707970004: projectStages[707970004],
} satisfies Partial<Record<Dredz_project1sdredz_pm_stage, string>>

export const projectOpportunityStages = [
  707970000,
  707970001,
  707970002,
] as const satisfies readonly Dredz_project1sdredz_pm_stage[]

export const taskStatuses = {
  707970000: 'Not started',
  707970001: 'In progress',
  707970002: 'Blocked',
  707970003: 'Done',
} satisfies Record<Dredz_task1sdredz_pm_status, string>

export const taskPriorities = {
  707970000: 'Low',
  707970001: 'Medium',
  707970002: 'High',
} satisfies Record<Dredz_task1sdredz_pm_priority, string>

export const clientCountries = {
  707970000: 'Slovakia',
  707970001: 'Greece',
  707970002: 'Poland',
  707970003: 'Other country',
} satisfies Record<Dredz_clientsdredz_pm_country, string>

export const clientIndustries = {
  707970000: 'Finance',
  707970001: 'Technology',
  707970002: 'Healthcare',
  707970003: 'Other industry',
} satisfies Record<Dredz_clientsdredz_pm_industry, string>

export const productCategories = {
  707970000: 'Power Apps',
  707970001: 'Power BI',
  707970002: 'Fabric',
  707970003: 'Copilot Studio',
  707970004: 'Automations',
  707970005: 'Other category',
} satisfies Record<Dredz_productsdredz_pm_category, string>

export const taskTemplateCategoryNames = Dredz_tasktemplatesdredz_pm_category satisfies Record<keyof typeof Dredz_tasktemplatesdredz_pm_category, string>

export const ideaStages = Dredz_ideasdredz_pm_stage satisfies Record<keyof typeof Dredz_ideasdredz_pm_stage, string>

export function ideaStageValue(label: string): keyof typeof Dredz_ideasdredz_pm_stage {
  const entry = Object.entries(ideaStages).find(([, optionLabel]) => optionLabel === label)
  if (!entry) throw new Error(`Idea status "${label}" is missing from the generated model.`)
  return Number(entry[0]) as keyof typeof Dredz_ideasdredz_pm_stage
}

export function firstIdeaStageValue(): keyof typeof Dredz_ideasdredz_pm_stage {
  const firstStage = Object.keys(ideaStages)[0]
  if (firstStage === undefined) throw new Error('The generated model has no idea statuses.')
  return Number(firstStage) as keyof typeof Dredz_ideasdredz_pm_stage
}

export const choices = {
  client: 707970000,
  internal: 707970001,
  lead: 707970000,
  completed: 707970005,
  lost: 707970006,
  notStarted: 707970000,
  medium: 707970001,
  done: 707970003,
} as const

export const projectStateCodes = {
  active: 0,
  inactive: 1,
} as const

export const projectStatusCodes = {
  active: 1,
  inactive: 2,
} as const

export const dictionaryStateCodes = {
  active: 0,
  inactive: 1,
} as const

export const dictionaryStatusCodes = {
  active: 1,
  inactive: 2,
} as const

export const projectInactivityDays = 14
export const teamProjectName = 'Team matters'
export const oneOnOneCompletedDays = 14

export function choiceLabel(labels: Readonly<Record<number, string>>, value?: number) {
  return value == null ? 'Not set' : labels[value] ?? `Unknown option (${value})`
}
