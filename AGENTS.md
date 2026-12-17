# Working on Garden Office

Start with [PLAN.md](PLAN.md) for product direction, build order and the test for each milestone. [PLAN-AHEAD.md](PLAN-AHEAD.md) is a design notebook. Use [the guide](docs/GUIDE.md) and the implementation to check what works today.

- For downstream desktop work, read [the Electron build brief](docs/ELECTRON-BUILD.md) on each approved import. Preserve its path. Update the contract revision when build, permission or signing requirements change. Keep organization-specific implementation, secrets and receipts private.
- Follow the user's current request. For open-ended product work, start at the first unfinished milestone and build a complete interaction in the office.
- Keep ordinary agent conversations inside Garden Office. Preserve provider permissions. Separate a character's appearance from the verified project, session and turn.
- Keep the public demo fictional and keep real messages and credentials out of fixtures, screenshots and logs.
- Report what was tested with simulations and what was verified with a live provider. Update the plan's status and the user guide when a capability ships.


## Engineering practices

- Keep one modular application. Give each module one reason to change. Compose controllers at the studio and server entry points. Keep domain rules independent of the DOM, Electron, Git and provider processes.
- Share pure contracts for limits, identities and event shapes. Validate again at every trust boundary. Add type checks incrementally where messages cross modules.
- Distinguish a person, a visible seat, a conversation, an assignment, a run and a provider turn. Only current verified identifiers can authorize work. A reviewer, resident or animation never grants permissions.
- Use provider-native capabilities first. Keep handoffs small. A single agent is the default for tightly coupled work. Require explicit scope and enforce limits before dispatch. Record uncertain outcomes without replaying side effects.
- Keep private data minimal. Isolate storage behind tested interfaces, check physical project identity on recovery and test partial writes, stale state and restart. Keep credentials and transcript retention with providers by default.
- Exercise changed boundaries with isolated fixtures, architecture and performance checks and relevant browser walkthroughs. Evaluate actual results separately from the agent’s claims. Keep real provider usage within explicit approvals.
- Document architectural choices and tradeoffs in [the architecture guide](docs/ARCHITECTURE.md). Update the plan before changing product scope or authority. Preserve progressive disclosure, keyboard access and reduced motion.
