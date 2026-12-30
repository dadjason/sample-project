# Sample Project

A React web app (`ui/`) backed by a C# ASP.NET Core API (`api/`). A To-Do app.

## Environment Setup

Prerequisites: Windows with [winget](https://learn.microsoft.com/en-us/windows/package-manager/winget/) (App Installer).

### 1. Install the .NET SDK and NVM

Install the latest LTS .NET SDK and NVM for Windows. Do **not** install Node.js directly with winget — NVM manages Node versions.

```powershell
winget install --id Microsoft.DotNet.SDK.10 -e --accept-source-agreements --accept-package-agreements
winget install --id AuthorSoftware.NVMWindows -e --accept-source-agreements --accept-package-agreements
```

Restart the terminal so `nvm` is on the `PATH`.

> If Node.js was previously installed directly with winget, remove it first to avoid a `PATH` conflict:
>
> ```powershell
> winget uninstall --id OpenJS.NodeJS.LTS -e
> ```

### 2. Install and activate the latest LTS Node.js

```powershell
nvm install lts
nvm use lts
node --version
npm --version
```

`lts` currently resolves to Node.js 26 LTS. If tooling issues arise, fall back to Node 24 LTS:

```powershell
nvm install 24
nvm use 24
```

### 3. Scaffold the React + Vite UI

Run from the repo root:

```powershell
cd sample-project
npm create vite@latest ui -- --template react-compiler-ts --no-eslint --devtools
cd ui
npm install
npm run dev
```

The `react-compiler-ts` template scaffolds TypeScript + React with React Compiler already enabled. Verify in React DevTools: compiled components show a "Memo ✨" badge.

The scaffold uses Oxlint for linting. Add oxfmt for formatting (create-vite has no flag for it):

```powershell
npm install -D oxfmt
```

Then add these scripts to `ui/package.json`:

```json
"lint": "oxlint",
"fmt": "oxfmt",
"fmt:check": "oxfmt --check"
```

### 4. Install the Oxc VS Code extension

Install the [Oxc extension](https://marketplace.visualstudio.com/items?itemName=oxc.oxc-vscode) (`oxc.oxc-vscode`) for Oxlint diagnostics and oxfmt formatting in VS Code. It is recommended for the workspace via `.vscode/extensions.json`, and `.vscode/settings.json` sets it as the default formatter with format on save.

```powershell
code --install-extension oxc.oxc-vscode
```

### 5. Install the GitHub CLI (optional, for pushing to GitHub)

The `gh` CLI creates repositories and pushes from the terminal, using your GitHub account. Being logged into GitHub in a browser does not give git push access — `gh` handles authentication separately.

```powershell
winget install --id GitHub.cli -e --accept-source-agreements --accept-package-agreements
```

Restart the terminal so `gh` is on the `PATH`, then authenticate once:

```powershell
gh auth login
```

Choose GitHub.com, HTTPS, and log in via the browser. To create a public repository from this repo and push the current branch, run from the repo root:

```powershell
cd sample-project
gh repo create sample-project --public --source . --push
```

### 6. Install the C# and Tailwind VS Code extensions

```powershell
code --install-extension ms-dotnettools.csdevkit
code --install-extension bradlc.vscode-tailwindcss
```

C# Dev Kit provides C# IntelliSense, project management, and debugging (it installs the base C# extension automatically). The Tailwind CSS extension provides class autocomplete and hover docs; formatting stays with Oxc.

## Running the App

### API (C#)

From the repo root:

```powershell
dotnet run --project api\SampleProject.Api
```

The API listens on `http://localhost:5118` (see `api/SampleProject.Api/Properties/launchSettings.json`). OpenAPI docs are available at `http://localhost:5118/openapi/v1.json`.

For development, use watch mode so the API rebuilds and restarts automatically when code changes:

```powershell
dotnet watch --project api\SampleProject.Api
```

> `dotnet run` only builds once at startup, so edits made while it is running are not picked up until you restart it.

### Tests

```powershell
dotnet test api\SampleProject.Api.Tests
```

## Todo API

In-memory only — data resets on restart. Sample data is seeded at startup. Todos are top-level items with optional sub-todos (depth capped at 2: a child cannot have children). Completing a parent completes all its children; completing the last open child completes the parent. Deleting a parent deletes its children. `isOverdue` is computed server-side: incomplete and deadline before today.

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/api/todos` | List top-level todos, children nested |
| `GET` | `/api/todos/{id}` | Get one todo |
| `POST` | `/api/todos` | Create a top-level todo |
| `POST` | `/api/todos/{id}/children` | Add a sub-todo (404 if `{id}` is missing or is itself a child) |
| `PUT` | `/api/todos/{id}` | Update task, deadline, and details |
| `PATCH` | `/api/todos/{id}/completed` | Set `isCompleted` (cascades as described above) |
| `DELETE` | `/api/todos/{id}` | Delete a todo (and its children) |

Request bodies use `task` (required, max 500 chars), `deadline` (`yyyy-MM-dd`), and optional `details`. Invalid requests return `400` with a validation problem; unknown ids return `404`.

### UI (React)

```powershell
cd ui
npm run dev
```

The UI (Redux Toolkit, Tailwind CSS) covers the full Todo API: overview list with nested sub-todos, add/edit/delete, drill-in details, mark complete, and overdue highlighting. It runs on `http://localhost:5173` and requires the API running on `http://localhost:5118`.

## Structure

```text
sample-project/
├── ui/    # Single React app (features: todo)
└── api/
    ├── SampleProject.Api/        # ASP.NET Core minimal API
    │   └── Features/Todo/        # Todo entity, in-memory store, endpoints, DTOs, seed data
    └── SampleProject.Api.Tests/  # xUnit tests for the Todo store
```
