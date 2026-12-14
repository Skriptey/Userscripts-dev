# Security & update automation (2026-12-14)

- `dependabot.yml`: npm + github-actions, one entry per branch (main/alpha/beta/release-candidate), weekly Monday, 7-day cooldown, no npm majors, grouped. Config only counts on `main`.
- Security updates are a Settings switch (sandbox gets 403 on that API) and only target `main`; `dependabot-security-backport.yml` cherry-picks `security`-labelled merged PRs to the other branches.
- `dependabot-auto-merge.yml` (GITHUB_TOKEN, workflow_run on "Lint & validate"): merges Dependabot npm PRs when all checks pass; skips `github-actions`-labelled PRs (token can't merge workflow-file changes); dispatches publish.yml + pages.yml after merges into main because token merges don't trigger push workflows.
- All actions in all workflows are pinned to commit SHAs (Dependabot maintains them). Backport is push-triggered (Go2My.Link pattern), and auto-merge dispatches it for security-labelled merges.
- Both helper workflows are stripped from the public mirror by publish.yml.
- Manual owner steps: docs/SECURITY-SETUP.md. CodeQL needs the public repo (private = no GHAS).
