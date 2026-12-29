import { chatModes, chatModels } from './contracts-chat-options.js'
import { conversationProblem, modelInputLength } from './contracts-conversation.js'
import { modelName } from './contracts-models.js'
import { esc } from './studio-ui.js'

export const modeLabel = (provider, mode = '') => chatModes(provider).find((o) => o.value === mode)?.label
export function renderOptions(form, provider, model = '', mode = '', reported) {
  const presets = chatModels(provider)
  const models = reported?.length
    ? [
        presets[0],
        ...reported.map((value) => presets.find((p) => p.value === value) ?? { value, label: modelName(value) }),
      ]
    : presets
  const modes = chatModes(provider)
  const select = (values, unset = 'Default') =>
    values.map((v) => `<option value="${esc(v.value)}">${esc(v.value ? v.label : unset)}</option>`).join('')
  const box = form.querySelector('[data-chat-options]')
  box.innerHTML = `<div class="chat-option-pair">
    <label>Model<select name="preset">${select(models)}<option value="custom">Other model…</option></select></label>
    <label>Permissions<select name="mode" ${modes.length === 1 ? 'disabled' : ''}>${select(modes, provider === 'claude' ? modes[0].label : undefined)}</select></label></div>
    <label data-custom>Model ID<input name="model" maxlength="${modelInputLength}" spellcheck="false" autocomplete="off"></label>
    <small data-mode-hint></small>`
  const fields = form.elements
  const picker = fields.preset
  picker.value = models.some((v) => v.value === model) ? model : 'custom'
  fields.model.value = model
  fields.mode.value = mode
  function update() {
    const custom = picker.value === 'custom'
    box.querySelector('[data-custom]').hidden = !custom
    fields.model.required = custom
    if (!custom) fields.model.value = picker.value
    box.querySelector('[data-mode-hint]').textContent =
      {
        manual: 'Claude asks before it edits files or runs commands.',
        settings: 'Uses the permission mode in your Claude Code settings.',
        plan: 'Plan before editing. Claude Code controls available tools.',
        'read-only': 'Codex starts with its read-only sandbox. Check any approval requests.',
      }[fields.mode.value] ??
      {
        claude: 'Claude Code checks routine actions itself and asks about risky ones.',
        copilot: 'Copilot controls approvals. Model availability depends on your plan.',
      }[provider] ??
      ''
  }
  picker.onchange = () => {
    fields.model.value = ''
    update()
    if (picker.value === 'custom') fields.model.focus()
  }
  fields.mode.onchange = update
  update()
}

export function editOptions({ session, sheet, modal, perform }) {
  const { provider, id, turn } = session
  const allowed = session.configurable && session.state === 'idle' && !session.staged
  sheet(
    'Model and permissions',
    `<div class="chat-setup">
    <b>${esc(session.name)} · ${esc(session.folderLabel)}</b>
    <form autocomplete="off"><div data-chat-options></div>
      <small data-information>${allowed ? 'Reconnect this thread in the same folder. Provider settings and hooks may run again. No message will be sent.' : 'You can change settings after a reply. Finish the current turn and clear staged files first.'}</small>
      ${session.newer ? `<small data-newer>${esc(modelName(session.newer.model))} is a newer version. Choose it above.</small>` : ''}
      <small role="status"></small><button class="primary" ${allowed ? '' : 'disabled'}>Apply and reconnect</button></form></div>`,
  )
  const form = modal.querySelector('.chat-setup form')
  renderOptions(form, provider, session.selectedModel, session.mode, session.models)
  const button = form.querySelector('button')
  const status = form.querySelector('[role=status]')
  form.onsubmit = async (e) => {
    e.preventDefault()
    if (!allowed || button.disabled || !form.isConnected) return
    const model = form.elements.model.value.trim()
    const mode = form.elements.mode.value
    if (conversationProblem({ provider, seat: session.seat, name: 'Agent', model, remember: false })) {
      status.textContent = 'Check the model ID for this provider.'
      return
    }
    button.disabled = true
    status.textContent = 'Reconnecting…'
    for (const field of form.elements) field.disabled = true
    try {
      await perform({ action: 'configure', id, turn, mode, model, trusted: true })
      if (form.isConnected && modal.open) modal.close()
    } catch (error) {
      status.textContent = error.message
    }
  }
}
