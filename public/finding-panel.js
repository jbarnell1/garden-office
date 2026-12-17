import { esc } from './studio-ui.js'

export function findingPanel({ modal, sheet, study, next }) {
  const { label, sources, source, observation, question, test, stop, recurring } = study
  const first = sources[0]
  sheet(
    'Iris · Why this project?',
    `<section id="resident-fit" class="chat-setup" data-finding="${esc(first.tag)}">
    <small>${esc(source)} ${esc(first.tag)} · ${esc(label)}</small>
    <p data-fit-evidence>${esc(observation ?? 'I couldn’t match this topic to visible project activity. This is an idea to check.')}</p>
    <div data-fit-idea><strong>${esc(question)}</strong>
    <p>${esc(test)}</p>
    <p>${esc(stop)}</p></div>
    <details data-fit-sources>
      <summary>${recurring === 1 ? 'Check the source' : 'Topic found in ' + recurring + ' saved releases'}</summary>
      <p>Keyword matches can be misleading. Check the notes before drawing a conclusion.</p>
      <small>I compared this with connected worktrees and up to seven days of visible ${esc(source)} signals. These can be incomplete.</small>
      ${sources
        .map(
          (
            r,
            i,
          ) => `<label>${i ? 'Related' : 'Selected'} · ${esc(r.tag)} · ${esc(new Date(r.published).toLocaleDateString())}
        <textarea rows="2" readonly spellcheck="false">${esc(r.url)}</textarea></label>`,
        )
        .join('')}
    </details>
    <small>Drafts include the suggested test and public sources. Your activity stays here.</small>
    <button data-fit-question class="primary">Draft a question</button>
    <button data-fit-plan class="secondary">Draft a proposal</button>
  </section>`,
  )
  const root = modal.querySelector('#resident-fit')
  root.querySelector('[data-fit-question]').onclick = () => next('ask', root)
  root.querySelector('[data-fit-plan]').onclick = () => next('plan', root)
  modal.scrollTop = 0
  root.querySelector('summary').focus({ preventScroll: true })
}
