import { choices, openProjectStages } from '../config/dataverse'
import type { Project } from './projects'

export type PipelineStage = keyof typeof openProjectStages
export type PipelineColumnTotal = { currencyId: string; value: number }
export type PipelineColumn = {
  stage: PipelineStage
  label: string
  projects: Project[]
  totals: PipelineColumnTotal[]
}

const stages = Object.keys(openProjectStages).map(Number) as PipelineStage[]

export function groupProjectsByStage(projects: Project[]): PipelineColumn[] {
  return stages.map(stage => {
    const stageProjects = projects.filter(project => (project.dredz_pm_stage ?? choices.lead) === stage)
    const totals = new Map<string, number>()
    for (const project of stageProjects) {
      if (project.dredz_pm_value == null) continue
      const currencyId = project._transactioncurrencyid_value ?? ''
      totals.set(currencyId, (totals.get(currencyId) ?? 0) + project.dredz_pm_value)
    }

    return {
      stage,
      label: openProjectStages[stage],
      projects: stageProjects,
      totals: [...totals].map(([currencyId, value]) => ({ currencyId, value })),
    }
  })
}
