# Blackwater Bay — Simple Git + LLM Project Update Workflow

## Purpose

This document defines the simple Git workflow to use when working on Blackwater Bay with an LLM that provides updated project archives.

The goal is to make it easy to:

- preserve a known-good version of the game;
- apply a complete LLM-provided project update without manually merging files;
- run the project's automated tests;
- inspect what changed;
- commit a milestone once it has been tested;
- roll back to a previous known-good milestone when necessary.

This is intentionally a **simple whole-project replacement workflow**. Do not make the user manually merge individual source files unless a specific conflict requires human review.

## 1. Project location

The current local project path used by the developer/user is:

```text
~/Projects/BlackWater Bay Enhanced V2
```

Future sessions must not assume that exact absolute path is unchanged. Use the path supplied by the user for the active machine.

## 2. Important Git rule

The `.git` directory belongs to the user's local working copy and must be preserved.

When applying an LLM-provided project archive:

```text
KEEP:
.git/

REPLACE/UPDATE:
all normal project files outside .git/
```

Never delete the project directory and recreate it from the archive unless the user explicitly intends to rebuild the Git repository.

Do not copy an archive's `.git` directory over the user's `.git` directory.

## 3. One-time Git setup

Git and Node are installed once. The repository is initialized once.

From the project directory:

```bash
git init -b main
```

Configure Git identity once if needed:

```bash
git config --global user.name "Your Name"
git config --global user.email "your-email@example.com"
```

Create a simple `.gitignore` if one does not already exist:

```text
node_modules/
navigation-test-results.txt
navigation-test-results.json
.DS_Store
Thumbs.db
*.swp
*.swo
*.tar.gz
```

## 4. Create the baseline commit

Before applying the first new milestone archive:

```bash
git add .
git commit -m "Baseline before milestone work"
```

This commit is the safety point for the current working version.

Do not skip the baseline commit just because the game already appears to work. Git needs a known commit to return to.

## 5. Branch before a milestone

Create one branch for the milestone you are about to test.

Example:

```bash
git switch -c navigation-milestone-2
```

For later work, use the milestone name that matches the project documentation, for example:

```text
navigation-milestone-3
navigation-milestone-4
navigation-milestone-5
```

Do not create a new branch for every tiny test unless there is a reason to do so. A milestone branch is the normal unit of work.

## 6. Applying an LLM-provided project archive

### Preferred approach

Treat the LLM-provided `.tar.gz` as a **complete project snapshot**.

Do not manually identify and copy individual modified files.

The simple process is:

1. Download the archive.
2. Extract it.
3. Open the extracted project folder.
4. Select all files/folders inside that project folder.
5. Copy them.
6. Open the existing Git working directory.
7. Paste and choose **Replace All** when the file manager asks.
8. Leave `.git` alone.

The important distinction is that the contents of the project are replaced, but the existing repository metadata remains in place.

### If using the terminal instead

A simple safe copy is:

```bash
rsync -av --exclude='.git/' "EXTRACTED_PROJECT/" "YOUR_PROJECT/"
```

The trailing `/` on the source means "copy the contents of this project directory".

Do not use `--delete` during the normal LLM-update workflow. Keeping extra local files temporarily is safer than deleting something automatically.

## 7. Check what changed

After copying the updated project over the working tree:

```bash
git status
```

Then:

```bash
git diff --stat
```

To see which files were added, modified, or deleted:

```bash
git diff --name-status
```

To inspect the actual text changes:

```bash
git diff
```

For a large HTML file, inspect a specific file instead:

```bash
git diff -- Blackwater_Bay.html
```

Do not commit immediately. First run the automated tests and manually test the game.

## 8. Run the project's automated navigation tests

From the project directory:

```bash
node tests/navigation_test_suite.js
```

For repeated testing:

```bash
node tests/navigation_test_suite.js --repeat 25
```

For a larger stress run:

```bash
node tests/navigation_test_suite.js --repeat 100
```

The navigation test suite is part of the project and should be used as a regression check after navigation-related changes.

## 9. Run the visual Navigation Lab

Start a local web server from the project directory:

```bash
python3 -m http.server 8000
```

Open:

```text
http://localhost:8000/tests/navigation_lab.html
```

Use the available scenarios to inspect route shape and steering behavior.

Stop the server with:

```text
Ctrl+C
```

## 10. Manual game testing

After automated tests pass, start the normal game and test the feature changed by the milestone.

For navigation milestones, at minimum test:

- open-water movement;
- ships approaching islands;
- ships routing around islands;
- narrow passages;
- dock destinations;
- the AI state relevant to the milestone;
- the fishing cycle when a fishing milestone is being tested.

Do not assume that a route-planning test passing means the full game behavior is correct. The test suite and the actual game serve different purposes.

## 11. Commit a completed milestone

When the new build has passed automated tests and the user has manually tested it:

```bash
git add .
git status
```

Review the staged changes. Then commit:

```bash
git commit -m "Complete navigation milestone 2"
```

Use the actual milestone name for later commits.

## 12. Rollback

If a milestone causes a problem, do not panic and do not manually reconstruct the previous project.

See the commits:

```bash
git log --oneline --decorate --all
```

Switch to a known-good branch when needed:

```bash
git switch navigation-milestone-2
```

Or return to the baseline branch:

```bash
git switch main
```

If a future branch has not yet been committed, Git can also restore changes from the last commit, but prefer preserving a known-good commit before beginning a milestone.

## 13. Recommended milestone workflow for future LLM sessions

Every new milestone should follow this sequence:

```text
KNOWN-GOOD PROJECT
      ↓
Git commit
      ↓
Create milestone branch
      ↓
LLM provides complete updated archive
      ↓
Extract archive
      ↓
Copy project contents over existing project
      ↓
KEEP .git untouched
      ↓
git status / git diff
      ↓
Run automated tests
      ↓
User manually tests game
      ↓
Fix any discovered problems
      ↓
Run automated tests again
      ↓
Commit completed milestone
```

## 14. LLM instructions for future sessions

A future LLM working on Blackwater Bay should follow these rules:

1. Treat the user's existing Git repository as the persistent working repository.
2. Do not instruct the user to delete the repository just to apply an updated archive.
3. Prefer complete project archives when many files or mechanics are changing.
4. Preserve the user's `.git` directory and local Git history.
5. Do not silently overwrite the user's Git metadata.
6. Before declaring a milestone complete, provide the exact tests the user should run.
7. When a milestone changes project files, identify the milestone clearly in the archive/file name.
8. Keep milestone status synchronized with `docs/mechanics/NAVIGATION_MILESTONES.md` when navigation work is involved.
9. Do not assume that a prior automated test passing proves the full game works; manual gameplay verification is still required.
10. If a test exposes a regression, fix the regression before moving to the next milestone.

## 15. What the user actually needs to remember

The day-to-day process should be simple:

```bash
git status
```

Download the new archive and replace the project files with the archive contents, **without replacing `.git`**.

Then:

```bash
node tests/navigation_test_suite.js
```

Test the game.

When satisfied:

```bash
git add .
git commit -m "Complete <milestone name>"
```

That is the normal Blackwater Bay workflow.

## 16. Do not overcomplicate the process

The user does not need to manually merge source files for normal milestone updates.

The user does not need to use advanced Git commands for normal milestone work.

The preferred workflow is:

**download → extract → copy/replace project contents → test → commit**.

Advanced merge/rebase/cherry-pick workflows should only be introduced when a real conflict or collaboration requirement makes them necessary.
