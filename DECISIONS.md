# Decisions

Historical record of how the project was set up and why certain choices were made. Current setup, run, and test instructions live in [README.md](./README.md).

## 2026-12-30 — Scaffolded the UI with create-vite `react-compiler-ts`

**Context:** The UI needed React + TypeScript + Vite with React Compiler enabled, and a linter/formatter.

**Decision:** Scaffolded with:

```powershell
npm create vite@latest ui -- --template react-compiler-ts --no-eslint --devtools
```

The template enables React Compiler via `@rolldown/plugin-babel` + `reactCompilerPreset()` and uses Oxlint for linting (no ESLint). oxfmt was added manually since create-vite has no flag for it:

```powershell
npm install -D oxfmt
```

with `lint`, `lint:fix`, `format`, and `format:check` scripts added to `ui/package.json`.

**Consequences:** The scaffold is committed, so this is history only — new contributors do not re-run it. The durable facts are: React Compiler is enabled, and Oxlint + oxfmt are the lint/format tools.

## 2026-12-30 — Publish to GitHub with the `gh` CLI

**Context:** The repo needed to be published as a public GitHub repository. Being logged into GitHub in a browser does not give git push access — git needs its own credentials.

**Decision:** Install the GitHub CLI with winget, authenticate once, then create the public repo and push. The `gh repo create` command must be run from the repo root — `--source .` means "the current directory", so running it from anywhere else would create the repo from the wrong directory (or fail):

```powershell
winget install --id GitHub.cli -e --accept-source-agreements --accept-package-agreements
gh auth login
# From the repo root (the directory containing README.md and api/ and ui/):
gh repo create sample-project --public --source . --push
```

`gh auth login` uses GitHub.com, HTTPS, and browser login.

**Consequences:** `gh repo create` creates the empty public repository, adds it as the `origin` remote, and pushes the current branch. Local commits, files, and history are untouched. After that, plain `git push` works for future commits.
