import { fields, trialNote } from './contracts-trial.js'

export function trialControls(trial) {
  const note = trialNote(trial)
  return `<details data-fit-trial>
    <summary>${note ? 'Your results · ' + note : 'Record an experiment you ran'}</summary>
    <small>Use the same cases and pass criteria for both approaches. Your figures stay with this finding until you clear it, disable topics or it expires. Nothing runs.</small>
    <form>${fields
      .map(
        ([key, label, max]) =>
          `<label>${label}<input required name="${key}" type="number" min="${key === 'cases' ? 1 : 0}" max="${max}" step="1" value="${note ? trial[key] : ''}"></label>`,
      )
      .join('')}
      <button type="submit" class="secondary">Save local results</button>
      ${note ? '<button type="button" class="secondary" data-clear-trial>Clear results</button>' : ''}
    </form>
  </details>`
}
