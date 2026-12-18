# Garden Office · Milestone review

17 December 2026 · [Product plan](../PLAN.md) · [Working-day trial](EVERYDAY.md)

**Historical assessment before the December 18 implementation.** See the [updated evidence and outstanding field checks](WORKDAY.md) and [December 18 studio comparison](STUDIOS-17.md).

**At the time of this review, milestones 14.1–16 remained open against the original proposal.** The first implementation of the plan condensed several commitments. This review restores the broader acceptance criteria. Ratings are design judgments out of ten, based on inspecting behavior and evidence. A passing automated check establishes only what it exercises.

## The working day

| Milestone | Rating now | What works | Remaining acceptance test |
| --- | ---: | --- | --- |
| 14.1 · Existing conversations | 7.5 | The **+** picker searches known desks and Recent links by provider across linked folders. It can browse eligible Claude Code history for the selected folder on request. Resume checks the folder and application. One service guards against duplicate writers across projects. | Prove restart and interrupted transfer with real externally started sessions. Establish what each provider actually supports for live attachment, transcript restoration and reliable ownership. Separate processes can still compete. The picker has no equivalent general external history browser for Codex or Copilot. |
| 14.2 · Conversation and reading | 8 | Desk focus, model and permission controls, editable answers, multi-step questions, Markdown, scrollable tables, source views and an offline diagram subset. Tables and diagrams can open the same conversation wider and keep keyboard focus. | Test a sustained review of a real long plan, file changes and diagrams. Improve code highlighting, file previews and inline review. Reduce header actions where possible. Complex Mermaid and UML remain source text. |
| 14.3 · Maya | 7 | Reception prioritizes decisions and can take an intake request. A reviewed proposal can become an assignment. The Maya shortcut works from a project. | Demonstrate a real ticket with test failures, a related announcement and colleague context, each with permission and provenance. Let the user adjust a proposal conversationally before one final review. Verify that declining starts no work. A fictional briefing proves no live integration. |
| 14.4 · Returning to the office | 7 | Local evidence, absence handling, short rounds, standups and routes back to particular desks exist. A waiting request takes priority. | Tie more verified events to places. Demonstrate a worker waiting at reception, an evidenced joint review and a completed result at the planning table. Check that acknowledgement survives restart and an old scene cannot replay a resolved request. |
| 14.5 · Voice | 6 | Hold to dictate into the active composer with a supported local adapter. Review before sending. Local reply playback, a per-desk voice choice, requested spoken updates, speaking cues, sound ducking and Escape are present. | Verify the private Mac build and microphone permission. The shortcut is scoped to the composer. Prove room-wide addressing, persistent voice choices across restart, interruption by speech and a continuous optional spoken briefing. No microphone or live speech was used in this review. |
| 15 · A living company | 6.5 | Named profiles, explicit useful/rework/duplicate feedback, recommendations, reviewed preference changes and an opt-in Iris release watch. History can inform planning. | Demonstrate stable responsibilities, prior work and dormant specialists across projects. Evaluate linked-repo changes, accepted findings, defects caught, handoff quality and coordination costs with inspectable evidence. Iris currently checks selected tool releases. An approved research feed, investigation and measured proposal remain open. |
| 16 · Architectural expansion | 6 | Width-sensitive wings, regional exteriors, garden bays, whole-building views, corner gardens and the HQ conservatory share navigation. | Produce usable, connected rooms shaped by the work. The rectangular interior still determines capacity. Exercise cottage and multi-repository plans with walkable wings, internal courtyard, accessible routes, vertical space, working lifts and coherent building views. HQ still lacks the proposed suspended circulation. |

### What was checked

- [Workspace tests](../test/workspace-conversations.test.mjs) exercise a real local service with simulated adapters, linked directories, restart, two offices, competing confirmations and return to the same provider identity. They do not attach to an already-running external client.
- [Picker walkthrough](../scripts/check-resume.mjs) checks that searching a different folder returns to a draft without launching again or fetching more external history. [Conversation walkthrough](../scripts/check-conversations.mjs) covers pending decisions, expansion and return, attachments, interruption, handoffs and reconnect using fictional work.
- [Reply rendering](../scripts/check-replies.mjs) covers supported table and diagram syntax and inert content. [Question adapters](../lib/conversation-claude-prompts.mjs) accept Claude multiple selections. [Codex input](../lib/conversation-codex-requests.mjs) supports its own question contract. [Copilot](../lib/conversation-copilot.mjs) exposes permission decisions. A confirmation button in one provider does not establish equivalent question behavior in every provider.
- [Local speech checks](../test/local-speech.test.mjs), [return evidence](../public/return-story.js), [Maya](../public/maya-local.js), [People](../public/contracts-practice.js) and [release watch instructions](GUIDE.md) document the separate parts. A full live shift is still outstanding.

### Next release gate

1. Start two disposable projects and link a service checkout. Rehearse the equivalent of Orca, three builders, a reviewer and a side conversation. Record the native provider, folder, appearance and conversation continuity without collecting private transcripts.
2. Leave a draft and a question open. Switch buildings, interrupt one provider, provoke a conflicting checkout, then return. Verify the original prompt and draft. Never infer a grant from a stale confirmation.
3. Give Maya a ticket and two authorized sources. Review her assumptions and accept only the independent tasks. Rejoin the work for one decision and return to the original conversation after a handoff.
4. Restart, reconnect and compare the resulting history and changes against the original provider. Log interventions, duplicate actions, lost work, and every time the user needed another app. Report each provider separately.
5. Run the same workflow during a real shift with user-approved access. Only claim the full-day milestone after that trial. Keep managed Mac voice and private connectors separate from the public demo.

## Comparing the studios

Each row uses the same fictional floor plan and afternoon light. The first row shows Cascadia, SoCal and New England. The second shows Kyoto, Venice and Cape Town.

![Same six studios at room scale](screenshots/studies.webp)

![The six buildings with matched floor counts](screenshots/studies-house.webp)

| Studio | Character | Judgment |
| --- | ---: | --- |
| Cascadia | 9 | Timber, distant forest, cedar fire deck and living roof carry through both views. The standard floor shape limits the pavilion. |
| SoCal | 8.5 | Citrus, arcades, terracotta and a tiled fountain make the arrival clear. More genuinely open space would strengthen it. |
| New England | 9 | Dormers, shingles, harbor views and the reading balcony form a recognizable library. A usable loft is missing. |
| Kyoto | 9 | Curved eaves, lattice, seasonal foliage, koi and tea garden read together. The middle of the work floor still resembles the other regions. |
| Venice | 8 | Striped posts, gondola, rooftop and café are distinct. The main arches still resemble SoCal. Bring the canal and its reflected light closer to the building. |
| Cape Town | 8 | Gable, mountain, tidal pool, daybed and proteas give it a strong silhouette. Sash windows and interior circulation still echo New England. |

### Close views

![Three upper terraces with tea room, café and shaded daybed](screenshots/upper-terraces.webp)

The upper terraces remain scenery. Each studio now has its own coffee equipment and a planning-table miniature. The machines below follow the same order as the building comparison.

![Six sets of café equipment](screenshots/cafes.webp)

### Motion and appearance

![The penguin and gull at rest, stretching, balancing and preening](screenshots/shore-study.webp)

The [shore rig](../public/shore-motion.js) handles blinks, looking, wing extension, balance, a toe tuck and preening. The [koi](../public/courtyard-life.js) use curved paths, a twelve-segment spine and paired fin movement. [Motion tests](../test/courtyard.test.mjs) sample the foot anchors, spine length and repeatability. These are timed performances. People and Marmalade have more developed locomotion and interactions. Next add a short contact-tested waddle, a gull landing with wing folding, and a fish approach and retreat that responds to the pond edge.

![Four additional wearable appearances](screenshots/wardrobe-portraits.webp)

Ten appearances and seven wardrobe selections produce 70 combinations on one shared character rig. The four additions have different hair, accessories, colors and silhouettes. They share a face construction, proportions and movement vocabulary. Broader age, face and body variation should come with checks for chair contact, walking, clothing, hand reach, portraits and lift clearance. Keep the person independent of location, provider and job.
