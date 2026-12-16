# Security

Use the viewer locally and keep the random launch URL private. Review the observer commands before installing them. They run as your account in the host process environment, so install them only from a trusted local checkout. Disconnect the hooks before moving or deleting the checkout.

**[Desk conversations](docs/CONVERSATIONS.md)** are available when you explicitly open a local project. Anyone with the private launch address can potentially read open conversations, respond to pending permissions, start provider processes, incur charges and change files with your existing account access. Never forward the port. Only review and trust known project folders, executables, configuration and hooks. Do not use a shared browser session. Close conversations and stop the local server when finished. See [data flow](docs/DATA-FLOW.md) for retention and provider behavior.

[Claude invitations](docs/INVITE.md) are off by default. Enabling them allows a person with access to this private viewer to start paid work and send messages under your CLI's existing policy. Keep the launch address private, review the executable and checkout in the preview, and check approvals in the host. Turning the feature off forgets ownership and does not stop running agents.

If you discover a vulnerability, use GitHub's private reporting feature if enabled. Otherwise open an issue requesting a private contact channel without posting exploit details, project identifiers, launch URLs, credentials or real event payloads.
