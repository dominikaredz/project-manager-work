import { choices, clientCountries, openProjectStages, productCategories, projectOpportunityStages } from '../config/dataverse'
import type { Lookups, Project } from './projects'
import { CLIENT_NO_COUNTRY_FILTER, INTERNAL_NO_CLIENT_FILTER, NO_PROJECT_FILTER } from './projectFilters'
import { closedProjectDate, quarterKeyForDate } from './projectTimeline'

export type InsightMetric = { count: number; valueBase: number; missingValueCount: number }
export type InsightGroup = InsightMetric & { key: string; label: string }
export type StageInsight = InsightMetric & { stage: number; label: string }
export type ClosedQuarterInsight = {
  key: string
  label: string
  completed: InsightMetric
  lost: InsightMetric
}

export type ProjectInsights = {
  stages: StageInsight[]
  opportunities: InsightMetric
  closedQuarters: ClosedQuarterInsight[]
  countries: InsightGroup[]
  productCategories: InsightGroup[]
}

function metric(projects: Project[]): InsightMetric {
  return {
    count: projects.length,
    valueBase: projects.reduce((total, project) => total + (project.dredz_pm_value_base ?? 0), 0),
    missingValueCount: projects.filter(project => project.dredz_pm_value_base == null).length,
  }
}

function quarterKeys(now: Date) {
  const year = now.getFullYear()
  const quarter = Math.floor(now.getMonth() / 3) + 1
  const currentKey = `${year}-Q${quarter}`
  const previousKey = quarter === 1 ? `${year - 1}-Q4` : `${year}-Q${quarter - 1}`
  return [currentKey, previousKey]
}

export function quarterLabel(key: string) {
  const match = /^(\d{4})-Q([1-4])$/.exec(key)
  return match ? `Q${match[2]} ${match[1]}` : key
}

function groupBy(projects: Project[], keyFor: (project: Project) => { key: string; label: string }) {
  const groups = new Map<string, { label: string; projects: Project[] }>()
  for (const project of projects) {
    const { key, label } = keyFor(project)
    const group = groups.get(key) ?? { label, projects: [] }
    group.projects.push(project)
    groups.set(key, group)
  }
  return [...groups].map(([key, group]) => ({ key, label: group.label, ...metric(group.projects) }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label))
}

export function aggregateProjectInsights(activeProjects: Project[], closedProjects: Project[], lookups: Lookups, now = new Date(), closedStageDates: ReadonlyMap<string, string> = new Map()): ProjectInsights {
  const stages = Object.entries(openProjectStages).map(([stage, label]) => {
    const stageNumber = Number(stage)
    return {
      stage: stageNumber,
      label,
      ...metric(activeProjects.filter(project => (project.dredz_pm_stage ?? choices.lead) === stageNumber)),
    }
  })
  const opportunities = metric(activeProjects.filter(project =>
    projectOpportunityStage(project.dredz_pm_stage ?? choices.lead),
  ))
  const [currentQuarter, previousQuarter] = quarterKeys(now)
  const closedQuarters = [currentQuarter, previousQuarter].map(key => {
    const quarterProjects = closedProjects.filter(project =>
      (project.dredz_pm_stage === choices.completed || project.dredz_pm_stage === choices.lost)
      && quarterKeyForDate(closedProjectDate(project, closedStageDates)) === key,
    )
    return {
      key,
      label: quarterLabel(key),
      completed: metric(quarterProjects.filter(project => project.dredz_pm_stage === choices.completed)),
      lost: metric(quarterProjects.filter(project => project.dredz_pm_stage === choices.lost)),
    }
  })
  const countries = groupBy(activeProjects, project => {
    const clientId = project._dredz_pm_clientid_value ?? ''
    if (!clientId) return { key: INTERNAL_NO_CLIENT_FILTER, label: 'Internal (no client)' }
    const country = lookups.clientCountries.find(client => client.id === clientId)?.country
    return country == null
      ? { key: CLIENT_NO_COUNTRY_FILTER, label: 'Client without country' }
      : { key: String(country), label: clientCountries[country as keyof typeof clientCountries] ?? 'Other country' }
  })
  const categories = groupBy(activeProjects, project => {
    const productId = project._dredz_pm_productid_value ?? ''
    const category = lookups.productCategories.find(product => product.id === productId)?.category
    return category == null
      ? { key: NO_PROJECT_FILTER, label: 'Uncategorized' }
      : { key: String(category), label: productCategories[category as keyof typeof productCategories] ?? 'Other category' }
  })

  return { stages, opportunities, closedQuarters, countries, productCategories: categories }
}

function projectOpportunityStage(stage: number) {
  return projectOpportunityStages.includes(stage as typeof projectOpportunityStages[number])
}

export function projectInsightFilterForGroup(kind: 'country' | 'productCategory', key: string) {
  return kind === 'country' ? { country: key } : { productCategory: key }
}
