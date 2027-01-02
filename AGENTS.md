# Shared site version

The public version belongs to the entire Chunhe Zhang portfolio. This includes the front page, Calendar, the ETF explorer, SQL-Practice, Python-Practice, SQL-Concepts, Database-Data-Modeling and future linked projects.

## When to record a release

For each user-requested AI update that ships a site change, add one entry to the end of `Personal-Website/releases.json`. Include all affected areas. Group commits, retries and simultaneous changes to several repositories for the same request under a single stable ID. Use the highest applicable level.

- **major** for a fundamental redesign, breaking change or platform migration
- **minor** for a new feature, a new site or a substantial set of learning materials
- **patch** for a fix, a small design or navigation change, or a targeted functional correction

Do not bump the version for normal usage, running or saving code, progress, tasks, calendar entries, inline edits, wording-only polish, release bookkeeping, investigations or deployment retries. Do not include user data or chat details in public notes.

## How to record it

From the latest Personal-Website tree, run the following with real values for the change.

```sh
node tools/release.mjs --ai <level> <unique-kebab-id> "Area,Area" "Short English title" "What visitors can do now."
node tools/release.mjs --check
```

Use the area names Portfolio, Projects, Calendar, SQL Live Coding, Python Live Coding or Concept. New areas are discovered from the log. The tool generates the next version and Toronto date. Include the updated ledger in the same release as the feature. With a repository editor, apply the same append-only schema at the latest head. If the head changes, re-read and recompute the number. Preserve all previous entries. Do not modify this log through the site editor or a database trigger.

Confirm the front page tag, `?changelog` and the changed pages all show the new entry. Include the shared version instructions when adding a new linked project. The shared account module mounts the fixed lower-left version tag on all pages. Keep the bottom-left corner clear of navigation, controls and scrollable panels. If a project has no account module, load `/Personal-Website/release.js?v=3` with defer once per page. Keep each project independently deployed. If publishing is outside the requested scope, prepare the record with the code and report what remains unpublished.
