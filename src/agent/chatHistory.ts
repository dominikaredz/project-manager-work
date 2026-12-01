import type { AgentResponse, ChatTurn } from './agentTypes'

type ChatHistoryAction =
  | { type: 'append'; turn: ChatTurn }
  | { type: 'reset' }

export function chatHistoryReducer(history: ChatTurn[], action: ChatHistoryAction): ChatTurn[] {
  return action.type === 'reset' ? [] : [...history, action.turn]
}

export function assistantTurn(response: AgentResponse): ChatTurn {
  return {
    role: 'assistant',
    text: response.message + (response.status === 'plan' && response.plan ? ` Plan: ${response.plan.summary}` : ''),
  }
}
