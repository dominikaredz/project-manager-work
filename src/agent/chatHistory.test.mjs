import assert from 'node:assert/strict'
import { test } from 'node:test'

export function registerChatHistoryTests({ service, history, state }) {
  test('assistant requests send the last ten truncated turns without a conversation id', async () => {
    const turns = Array.from({ length: 12 }, (_, index) => ({
      role: index % 2 ? 'assistant' : 'user',
      text: `${index}:` + 'x'.repeat(650),
    }))
    await service.askAssistant('TEST current message', { projectId: 'TEST project' }, turns)
    const parameters = state.calls[0].parameters
    const payload = JSON.parse(parameters.body.message)
    assert.equal(payload.userText, 'TEST current message')
    assert.equal(payload.context.projectId, 'TEST project')
    assert.deepEqual(payload.history, turns.slice(-10).map(turn => ({ ...turn, text: turn.text.slice(0, 600) })))
    assert.ok(payload.history.every(turn => turn.text.length === 600))
    assert.equal(parameters['x-ms-conversation-id'], undefined)
    assert.equal(JSON.stringify(parameters).includes('x-ms-conversation-id'), false)
    assert.equal(turns[2].text.length > 600, true)
  })

  test('assistant request defaults to empty history', async () => {
    await service.askAssistant('TEST message', {})
    assert.deepEqual(JSON.parse(state.calls[0].parameters.body.message).history, [])
  })

  test('chat history records plan summaries and resets without carrying previous turns', () => {
    let turns = history.chatHistoryReducer([], { type: 'append', turn: { role: 'user', text: 'TEST request' } })
    turns = history.chatHistoryReducer(turns, {
      type: 'append',
      turn: history.assistantTurn({ status: 'plan', message: 'Proposed changes.', plan: { summary: 'Create a task', actions: [] } }),
    })
    assert.deepEqual(turns, [
      { role: 'user', text: 'TEST request' },
      { role: 'assistant', text: 'Proposed changes. Plan: Create a task' },
    ])
    assert.deepEqual(history.assistantTurn({ status: 'answer', message: 'TEST answer', plan: null }), { role: 'assistant', text: 'TEST answer' })
    turns = history.chatHistoryReducer(turns, { type: 'reset' })
    assert.deepEqual(turns, [])
    turns = history.chatHistoryReducer(turns, { type: 'append', turn: { role: 'user', text: 'TEST next request' } })
    assert.deepEqual(turns, [{ role: 'user', text: 'TEST next request' }])
  })
}
