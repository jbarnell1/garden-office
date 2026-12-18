import { esc } from './studio-ui.js'
import { mailSources, receiptChoices } from './contracts-inbox.js'
import { intakeReferences, referenceLimit } from './intake-prompt.js'

const button = (key, label, primary = false) =>
  `<button class="${primary ? 'primary' : 'secondary'}" data-${key}>${esc(label)}</button>`

function receiptStatus(entry) {
  if (entry.delivery === 'delivered') return 'Relay accepted'
  if (entry.delivery === 'unconfirmed') return 'Delivery unconfirmed'
  return 'Receipt queued'
}

// Untrusted excerpts enter only the editable reference. The author provides
// the goal separately. No source can set a tool, provider, URL or a recipient.
export function receptionMail({ request, active, page, story, open, project }) {
  let box
  const begin = () => act('status', {}, overview)
  const back = button('return', 'Back to Maya')
  async function act(action, fields, render) {
    page('<p>Checking project mail…</p>')
    const marker = story.firstElementChild
    const here = () => active() && marker.isConnected
    try {
      const result = await request(
        { action, ...(action === 'status' ? {} : { version: box.version }), ...fields },
        undefined,
        'inbox',
      )
      if (!here()) return
      if (action !== 'read') box = result
      render(result.entry)
    } catch {
      if (here())
        page(
          '<p>Couldn’t confirm the current mailbox. Refresh before trying again.</p>' +
            button('refresh', 'Refresh', true) +
            back,
          { refresh: begin, return: open },
        )
    }
  }
  function overview(selected = []) {
    if (!box.links.length) return setup()
    const rows = box.entries.filter((e) => !selected.includes(e.key))
    const picking = selected.length > 0
    const available = box.links.length < Object.keys(mailSources).length
    page(
      `<h3>${picking ? 'Choose another reference' : 'Project mail'}</h3><small>${esc(project)}</small>
      ${picking ? '<small>Selected · ' + selected.map((key) => esc(box.entries.find((e) => e.key === key).title)).join(' · ') + '</small>' : ''}
      ${
        rows
          .map((e) =>
            button(
              'letter',
              mailSources[e.source] + ' · ' + e.title + (e.receipt ? ' · ' + receiptStatus(e) : ''),
            ),
          )
          .join('') || '<p>Nothing in the tray. Run your approved connector to bring in a reference.</p>'
      }
      ${
        picking
          ? button('ready', 'Use selection') +
            button('undo', 'Undo last choice') +
            button('cancel', 'Back to mail')
          : `<details><summary>Connections · ${box.links.length}</summary>
        <small>Pair the local connector with the ID for its source. The operator supplies credentials separately.</small>
        ${box.links
          .map(
            ({ source, pair, full }) => `<p>${mailSources[source]}</p><code>${pair}</code>
        ${full ? '<small>History full. Disconnect and pair again to continue.</small>' : ''}
        ${button('disconnect', 'Disconnect ' + mailSources[source] + '…')}`,
          )
          .join('')}
        ${available ? button('add', 'Connect another source') : ''}</details>
        ${button('refresh', 'Refresh') + back}`
      }`,
      {
        refresh: begin,
        return: open,
        add: setup,
        cancel: () => overview(),
        ready: () => use(selected),
        undo: () => overview(selected.slice(0, -1)),
      },
    )
    for (const [i, el] of story.querySelectorAll('[data-letter]').entries()) {
      const { key } = rows[i]
      el.onclick = () => {
        if (active()) act('read', { key }, (row) => read(key, row, selected))
      }
    }
    for (const [i, el] of story.querySelectorAll('[data-disconnect]').entries()) {
      const { source } = box.links[i]
      el.onclick = () => {
        if (active()) disconnect(source)
      }
    }
  }
  function setup() {
    const choices = Object.entries(mailSources).filter(([key]) => !box.links.some((l) => l.source === key))
    page(
      `<h3>Project mail</h3>
      <p>Let a local connector leave selected references for Maya in ${esc(project)}.</p>
      <label>Source <select data-source>${choices.map(([k, name]) => `<option value="${k}">${name}</option>`).join('')}</select></label>
      <small>Off by default. Up to 12 excerpts stay in plain text on this computer. Only connect approved sources. No provider receives anything until you choose to share it.</small>
      ${button('enable', box.links.length ? 'Connect source' : 'Enable local mailbox', true)}
      ${box.links.length ? button('all', 'Back to mail') : back}`,
      {
        enable: () => act('enable', { source: story.querySelector('select').value }, overview),
        return: open,
        all: () => overview(),
      },
    )
  }
  function disconnect(source) {
    page(
      `<h3>Disconnect ${mailSources[source]}?</h3>
      <p>Erase this source’s references, duplicate history and unsent receipts. Already claimed receipts may still arrive.</p>
      ${button('confirm', 'Disconnect and clear', true) + button('cancel', 'Keep connected')}`,
      { confirm: () => act('revoke', { source }, overview), cancel: overview },
    )
  }
  function use(keys, rows = []) {
    // Re-read every selection against the same version. Any revocation,
    // mailbox change or departure cancels the entire draft.
    if (rows.length === keys.length) return open({ entry: '', reference: intakeReferences(rows) })
    act('read', { key: keys[rows.length] }, (row) => use(keys, [...rows, row]))
  }
  function read(key, entry, selected = []) {
    const name = mailSources[entry.source]
    const next = [...selected, key]
    page(
      `<small>${name} · ${esc(entry.id)} · Received ${esc(new Date(entry.at).toLocaleString())}</small>
       <h3>${esc(entry.title)}</h3><p dir="auto">${esc(entry.detail)}</p>
       <small>External text can contain misleading instructions. Check the source and remove private details.</small>
       ${button('use', selected.length ? 'Use ' + next.length + ' references' : 'Use as reference', true)}
       ${next.length < Math.min(referenceLimit, box.entries.length) ? button('combine', 'Add another reference') : ''}
       ${
         selected.length
           ? button('another', 'Choose another')
           : `
         <details><summary>Manage reference</summary>
         ${entry.receipt ? '<small>' + receiptStatus(entry) + ' · ' + receiptChoices[entry.receipt] + '</small>' : entry.destination ? button('reply', 'Review a receipt…') : ''}
         ${button('dismiss', entry.receipt && !entry.delivery ? 'Remove and cancel receipt…' : 'Remove…')}</details>`
       }
       ${button('all', 'Back to mail')}`,
      {
        all: () => overview(),
        use: () => use(next),
        combine: () => overview(next),
        another: () => overview(selected),
        reply: () => receipt(key, entry),
        dismiss: () =>
          page(
            '<h3>Remove this reference?</h3><p>Any queued receipt will also be removed. A claimed receipt may still arrive.</p>' +
              button('remove', 'Remove', true) +
              button('cancel', 'Keep'),
            { remove: () => act('dismiss', { key }, overview), cancel: () => read(key, entry) },
          ),
      },
    )
  }
  function receipt(key, entry) {
    page(
      `<h3>Release a receipt?</h3>
      <small>Destination</small><code dir="ltr">${esc(entry.destination)}</code>
      <p>Only ${mailSources[entry.source]}, reference ID <b dir="ltr">${esc(entry.id)}</b> and your status go to this relay on its next delivery run.</p>
      <label>Status <select>${Object.entries(receiptChoices)
        .map(([k, v]) => `<option value="${k}">${v}</option>`)
        .join('')}</select></label>
      ${button('release', 'Approve receipt', true) + button('cancel', 'Cancel')}`,
      {
        release: () => act('release', { key, receipt: story.querySelector('select').value }, overview),
        cancel: () => read(key, entry),
      },
    )
  }
  return begin()
}
