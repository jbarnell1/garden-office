# Rehearse a reviewed change

[Hosted office proposal](SELF-REVIEW.md) · [Public example](https://jbarnell1.github.io/garden-office/#inside)

Turn a reviewed change into a three-desk walkthrough. Intake asks the question, planning describes one approach and review gives the result. The final step can open a feature or simply end the visit. The speakers, activity and example projects remain fictional.

This command works offline with Git and Node 20+. It builds a separate static site beside your story. The public Pages workflow has no input for a private story.

## Try it locally

Use a clean, trusted checkout of the reviewed commit. Work in a private directory outside that checkout for the story and the result. Run these commands from the checkout. Replace the example path with an existing private location.

```sh
node scripts/review-demo.mjs template
```

Save the printed JSON as UTF-8 in `../review/story.json`. The template includes your full Git revision. Edit the three lines and choose a final action.

| Field | What belongs here |
| --- | --- |
| `question` | What was hard to do? |
| `approach` | What did the team try? |
| `result` | What can someone verify in this build? |
| `try` | `worktrees`, `landscape`, `shortcuts`, `portrait`, `records`, `window` or `none` |

Use up to 110 characters of plain text per line. Leave out identities, confidential details, chat excerpts, credentials, links and file paths. Simple punctuation is supported. Review the actual captions yourself. Even plain text can disclose sensitive information.

```sh
node scripts/review-demo.mjs inspect ../review/story.json
```

Check the parsed captions, action, revision and commit date. Inspect computes SHA-256 over a sorted list of build paths and content hashes, including the generated story. Record that digest separately. After review, pass the exact digest to the build.

```sh
node scripts/review-demo.mjs build ../review/story.json REVIEWED_SHA256
```

Serve only the new `office-replay-…` directory on loopback with your usual static server. Append `#inside` to its URL. Open the three desks, verify the date and abbreviated revision, then try the feature. Keep the output private. Discard incomplete directories if the write fails.

## Several changes in one site

Use `node scripts/review-demo.mjs template shelf` to create a version 2 index. Save it as UTF-8 outside the repository. Each entry in `stories` contains the five caption, action and revision fields from the original template plus a short `title` and a unique `id`. Choose 1–32 lowercase letters, digits or dashes for each ID, starting with a letter. Keep titles to 56 characters. The version field belongs to the whole index.

1. List up to 32 stories in reading order. Each revision must be a full lowercase commit ID in the history of the checked-out build. Fetch the approved history first if the clone is shallow.
2. Set `"follows": "coasts"` on a later story to add a link to it from the story with ID `coasts`. To add a third update, follow the second. Keep earlier entries unchanged to retain their digests.
3. Run the same `inspect` and `build` commands on this index. The output includes the first story and a `more` list, each with its own SHA-256 over the normalized story fields including the commit date. Review these and the overall build digest. The build command expects the **top-level** digest.
4. Serve one directory. Open `#inside` for the first story or `#inside=coasts` for a particular entry. Use the title above each speaker to browse the index. Select `none` for an ending that simply returns to the room.

Stories share the **current build’s** artwork and controls. An old revision records the source of a statement. It does not load historical code. The single-story version 1 format still requires the exact checked-out revision.

## What this proves

A changed revision, caption, final action or generated file needs a fresh review. Use the same toolchain and checkout settings for both commands. Line endings can change a digest. The preview shows the reviewed revision without linking an internal identifier to the public repository. The ordinary Pages build retains its public story and link.

A digest verifies matching bytes. Anyone who can run inspect can calculate it. A real release requires an independent reviewer, a protected record of the accepted digest and separate controls for publication and site access. Run from an isolated trusted checkout, inspect the built files and test access before publishing anywhere. No provider credentials, chat input, delivery job, network listener or upload is included.
