import { localRpc } from './conversation-rpc.mjs'

// One local JSONL connection per desk. Never send protocol frames, history,
// stderr, provider errors or arbitrary fields back to the browser.
export async function initialize(rpc) {
  const result = await rpc.call('initialize', {
    clientInfo: { name: 'garden_office', title: 'Garden Office', version: '0.1.0' },
    capabilities: {
      // Include additional command permissions and the exact allowed decisions.
      experimentalApi: true,
      requiredHumanApproval: true,
      optOutNotificationMethods: [
        'item/reasoning/summaryTextDelta',
        'item/reasoning/summaryPartAdded',
        'item/reasoning/textDelta',
        'item/commandExecution/outputDelta',
        'item/fileChange/outputDelta',
        'turn/diff/updated',
      ],
    },
  })
  rpc.write({ method: 'initialized', params: {} })
  return result
}

export function codexRpc(child, receive, onExit, signal) {
  return localRpc(child, receive, onExit, signal, { name: 'Codex' })
}
