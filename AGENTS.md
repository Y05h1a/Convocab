<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Release identity

All Convocab release commits must use `Y05h1a <196123124+Y05h1a@users.noreply.github.com>` for both author and committer. Never rely on the global Git identity in a new clone or release checkout.

Create isolated releases with `node scripts/create-release-checkout.mjs tmp/release-name [ref]`. Before committing or pushing, run `node scripts/create-release-checkout.mjs --verify <checkout-path>` and verify the actual commit author and committer with `git show -s --format=fuller HEAD`. Stop if either identity differs; do not push an incorrectly attributed commit. Keep unrelated working changes out of the release.

