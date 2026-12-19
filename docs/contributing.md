# Contributing to Cadence

## Process

1. **Jira first.** Every change has a Jira ticket. Use the key in all names below.
2. **Branch from `develop`.** Name the branch `feature-STEPW-<n>`.
3. **Commit.** Use the format `STEPW-<n> #comment <summary>`, and end the message
   with the trailer `Co-Authored-By: <name> <email>` for any AI or human co-author.
4. **Test.** Run locally before pushing:
   - `./gradlew :app:testDebugUnitTest`
   - `./gradlew :app:lintDebug :app:assembleDebug`
   (On Windows, use `gradlew.bat`.)
5. **Pull request into `develop`.** Title `STEPW-<n>: <summary>`. Describe what
   changed, how it was tested, and link the Jira ticket.
6. **CI must be green** on Ubuntu, Windows and macOS before merge.
7. **Jira after merge.** Comment with the summary and PR link, then move the
   ticket to Done.

Protected branches (`develop`, `qa`, `staging`, `release`, `master`) change only
through pull requests. Promotion runs `develop` -> `qa` -> `staging` ->
`release` -> `master`, one PR per step, merged with a merge commit.

## Quality rules

- **Tests are required** for every behaviour and every bug fix. A bug fix
  includes a regression test that fails before the fix.
- **Keep docs in step.** A user-visible change updates `CHANGELOG.md` under
  `## Unreleased` and `docs/user-guide.md`.
- **Process changes** update this file.
- Review your own diff before committing: no debug code, no secrets, no unused
  code.

## Secrets

Never commit keystores, `keystore.properties`, tokens or `.env` files. The
`.gitignore` covers the common cases; check `git status` before every commit.

## Branches

- `develop`: integration branch for all feature work.
- `qa`, `staging`, `release`, `master`: promotion stages, updated only by PR.
- `feature-STEPW-<n>`: one per Jira ticket. Delete after it merges.

## Cross-platform layer (`web/`)

Cadence is moving to one codebase for Android and iOS (epic STEPW-69). Until the
new app matches the Android app, both live in this repository.

- The Kotlin app in `app/` is still the shipped app. Do not change its behaviour
  as part of the move.
- `web/src/domain` is plain TypeScript with no platform imports. A formula change
  in Kotlin must be made in both places, with the same test in both.
- Device features (sensors, permissions, files) are reached only through the
  contracts in `web/src/platform`. Screens never import Capacitor plugins directly.
- The UI is React 19 built with Vite. Colours, spacing, radii and motion come only from
  `web/design/tokens.json`: edit it, run `npm run tokens`, commit the generated
  `web/src/styles/tokens.css`. A test fails if that file is stale, if a text colour pair
  drops under 4.5:1 contrast, or if `app.css` has a hard-coded colour. New chart colours must
  pass the dataviz `validate_palette.js` in light and dark.
- Checks: `cd web && npm install && npm run typecheck && npm test` (node:test for logic,
  vitest for the React screens) and `npm run build && npm run e2e` for the browser test. CI
  runs them as the `Web layer (Node 22)` job, plus the Android, iOS and desktop shell jobs.
