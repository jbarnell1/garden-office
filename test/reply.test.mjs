import test from 'node:test'
import assert from 'node:assert/strict'
import { replyTokens } from '../public/reply-markup.js'
import { diagramModel } from '../public/reply-diagrams.js'
import { graphLayout } from '../public/reply-drawing.js'

test('Markdown uses structured tokens, retaining raw untrusted HTML, link, image and task source', () => {
  const source = [
    '# Tasks', '', '- [x] done', '- [ ] open', '',
    'Name | Count', '--- | ---:', '**Desk** | 2', '',
    '![icon](https://elsewhere.invalid/icon) [run](javascript:run())', '',
    '<script>run()</script>',
  ].join('\n')
  const tokens = replyTokens(source)
  assert.equal(tokens[0].type, 'heading')
  assert.deepEqual(tokens.find(t => t.type === 'list').items.map(t => t.checked), [true, false])
  const table = tokens.find(t => t.type === 'table')
  assert.equal(table.rows[0][0].tokens[0].type, 'strong')
  assert.equal(table.rows[0][1].align, 'right')
  assert.equal(tokens.at(-1).raw, '<script>run()</script>')
  assert.deepEqual(tokens.find(t => t.type === 'paragraph').tokens.map(t => t.type), ['image', 'text', 'link'])
})

test('long lines, deeply nested blocks, sparse tables and exhausted message budgets fall back to text', () => {
  for (const text of [
    'a'.repeat(2049), 'a\n'.repeat(351), '> '.repeat(14) + 'a', 'x|'.repeat(35),
    'a|b|c|d\n-|-|-|-\n' + 'x\n'.repeat(140), ('a'.repeat(256) + '\n').repeat(65),
  ]) assert.equal(replyTokens(text), undefined)
  const budget = { remaining: 2 }
  assert.ok(replyTokens('plain', budget))
  assert.equal(replyTokens('more', budget), undefined)
})

test('Mermaid and PlantUML sequence aliases, calls, returns and loops preserve direction and order', () => {
  const sequence = diagramModel('Mermaid', [
    'sequenceDiagram', 'autonumber', 'participant A as Maya', 'actor B as Theo',
    'A->>B: Status?', 'B->>B: Check', 'B-->>A: Done',
  ].join('\r\n'))
  assert.equal(sequence.numbered, true)
  assert.deepEqual(sequence.nodes.map(n => n.label), ['Maya', 'Theo'])
  assert.deepEqual(sequence.steps.map(s => [s.from, s.to]), [['A', 'B'], ['B', 'B'], ['B', 'A']])
  const plant = diagramModel('puml', '@startuml\nparticipant "Front desk" as A\nA <- B: Ready\n@enduml')
  assert.equal(plant.nodes[0].label, 'Front desk')
  assert.deepEqual(plant.steps[0], { from: 'B', to: 'A', arrow: '<-', label: 'Ready' })
})

test('class members, relation types and multiplicity survive layout', () => {
  const source = 'class Task {\n+name\n+run()\n}\nclass Agent\nAgent : +id\nAgent "1" *-- "*" Task : owns'
  for (const model of [
    diagramModel('mermaid', 'classDiagram\n' + source),
    diagramModel('plantuml', '@startuml\n' + source + '\n@enduml'),
  ]) {
    const layout = graphLayout(model)
    assert.deepEqual(layout.items.get('Task').members, ['+name', '+run()'])
    assert.deepEqual(layout.items.get('Agent').members, ['+id'])
    assert.equal(layout.lines[0].arrow, '*--')
    assert.equal(layout.lines[0].label, '1 · owns · *')
    assert.ok(layout.lines[0].start[1] < layout.lines[0].end[1])
  }
})

test('branch labels and reversed flow layouts use the intended endpoints', () => {
  const model = diagramModel('mmd', 'flowchart RL\nA[Ask] --> B{Ready?}\nB -->|Yes| C(Done)\nB -->|No| D')
  const { items, lines } = graphLayout(model)
  assert.equal(items.get('C').shape, 'round')
  assert.equal(items.get('B').shape, 'decision')
  assert.equal(lines[1].label, 'Yes')
  assert.ok(lines.every(line => line.start[0] > line.end[0]))
})

test('unsupported syntax and unsafe or unreadable previews fall back to the complete source', () => {
  for (const source of [
    'graph TD\nA --> B\nclick A "https://elsewhere.invalid/"',
    '%%{init: {}}%%\nsequenceDiagram\nA->>B: Hi',
    'classDiagram\nclass Broken {\n+id',
    'graph LR\nA -->', 'sequenceDiagram\nA--xB: Lost',
    'flowchart LR\n' + Array.from({ length: 11 }, (_, i) => 'A' + i).join('-->'),
    'sequenceDiagram\n' + 'A->>B: yes\n'.repeat(29), 'graph LR\n' + 'X'.repeat(4096),
  ]) assert.equal(diagramModel('mermaid', source), undefined)
  assert.equal(diagramModel('uml', '@startuml\n!include remote\nA -> B: hello\n@enduml'), undefined)
  assert.equal(diagramModel('js', 'flowchart LR\nA --> B'), undefined)
  for (const source of ['A --> B --> A', 'A --> B --> C\nA --> C', 'A[' + 'X'.repeat(64) + ']'])
    assert.equal(graphLayout(diagramModel('mermaid', 'graph TD\n' + source)), undefined)
})
