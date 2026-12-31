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

### 3. Install dependencies

From the repo root:

```powershell
dotnet restore api\SampleProject.slnx
cd ui
npm install
```

### 4. Install the recommended VS Code extensions (optional)

```powershell
code --install-extension oxc.oxc-vscode
code --install-extension ms-dotnettools.csdevkit
code --install-extension bradlc.vscode-tailwindcss
```

The [Oxc extension](https://marketplace.visualstudio.com/items?itemName=oxc.oxc-vscode) provides Oxlint diagnostics and oxfmt formatting (recommended for the workspace via `.vscode/extensions.json`; `.vscode/settings.json` sets it as the default formatter with format on save). C# Dev Kit provides C# IntelliSense, project management, and debugging (it installs the base C# extension automatically). The Tailwind CSS extension provides class autocomplete and hover docs; formatting stays with Oxc.

## Running the App

Start the API and the UI in two separate terminals.

### 1. API (C#)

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

### 2. UI (React)

```powershell
cd ui
npm run dev
```

The UI (Redux Toolkit, Tailwind CSS) covers the full Todo API: overview list with nested sub-todos, add/edit/delete, drill-in details, mark complete, and overdue highlighting. It runs on `http://localhost:5173` and requires the API running on `http://localhost:5118`.

## AI Assistant

The "Ask AI" card below the add form lets you manage todos by chatting with a small language model that runs entirely in your browser — no server, no API key, and nothing you type leaves the machine.

### First use

1. Click **Download model** to fetch IBM Granite 4.0 Nano (1B, `q4` quantization, ~1.8 GB) through [transformers.js](https://huggingface.co/docs/transformers.js). The files are cached in the browser, so this only happens once.
2. On later visits, click **Load model** instead. Pick a device — **GPU** (WebGPU), **CPU** (WASM), or **Auto** (fastest supported) — then type a prompt and press Enter or Submit.

The trash can next to "Ask AI" deletes the downloaded model (with confirmation) so you can start over.

### What it can do

The model calls tools that dispatch the same Redux thunks as the UI, so it can list, add, add sub-todos, edit, complete/uncomplete, and delete todos. It also has `get_current_date` and `calculate_date` tools for relative due dates ("tomorrow", "in 7 days"). Tool calls appear as their own small bubbles between responses, and the model verifies that a change actually landed before confirming it.

### A word of caution

This is a demonstration, not a finished feature. The model is a 1B-parameter model running locally, so it is not very smart and does not always work: it can misread a request, pick the wrong todo, or claim something happened when it did not. Treat it as a proof of concept for what can be done with an in-browser model — verify anything important in the list above it.

## Tests

### API (C#)

```powershell
dotnet test api\SampleProject.Api.Tests
```

### UI (React)

```powershell
cd ui
npm test
```

With coverage (text summary in the terminal, HTML report in `ui/coverage/`):

```powershell
cd ui
npm run test:coverage
```

### API coverage (C#)

`coverlet.collector` is already referenced in the test project. Collect coverage with:

```powershell
dotnet test api\SampleProject.Api.Tests --collect:"XPlat Code Coverage" --settings api\SampleProject.Api.Tests\coverlet.runsettings
```

The `--settings` file excludes `**/obj/**/*.cs` (source-generator output such as the validation/OpenAPI helpers) from coverage. This writes a Cobertura XML report under `api/SampleProject.Api.Tests/TestResults/<guid>/coverage.cobertura.xml` (coverlet emits XML only — no HTML). To view it as HTML, install [ReportGenerator](https://github.com/danielperkins/ReportGenerator) once and convert the XML:

```powershell
dotnet tool install -g dotnet-reportgenerator-globaltool
reportgenerator -reports:"api\SampleProject.Api.Tests\TestResults\<guid>\coverage.cobertura.xml" -targetdir:"api\SampleProject.Api.Tests\CoverageReport" -reporttypes:Html
```

Then open `api/SampleProject.Api.Tests/CoverageReport/index.html` in a browser. Both `TestResults/` and `CoverageReport/` are gitignored.

## Build, Lint, and Format

### API (C#)

```powershell
dotnet build api\SampleProject.slnx
```

### UI (React)

```powershell
cd ui
npm run lint
npm run format:check
npm run build
```

Run `npm run lint:fix` to auto-fix lint issues and `npm run format` to fix formatting.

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

Request bodies use `task` (required, max 500 chars), `deadline` (`yyyy-MM-dd`), and optional `details` (max 2000 chars). Invalid requests return `400` with a validation problem; unknown ids return `404`.

## Structure

```text
sample-project/
├── ui/    # Single React app (features: todo); tests colocated as *.test.ts(x) next to the source
└── api/
    ├── SampleProject.Api/        # ASP.NET Core minimal API
    │   └── Features/Todo/        # Todo entity, in-memory store, endpoints, DTOs, seed data
    └── SampleProject.Api.Tests/  # xUnit tests for the Todo store and endpoints
```

See [DECISIONS.md](./DECISIONS.md) for the history of how the project was set up and why certain choices were made.

## Appendix: Security Hardening Notes

The app is designed to run locally on `localhost` with in-memory data and no authentication. The following are hardening steps to apply if the app is ever exposed beyond a single local machine, or if it is adapted for production use:

- **Content Security Policy and security headers** — `ui/index.html` sets no CSP or other hardening headers. Add a `Content-Security-Policy` meta tag, e.g. `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'` (Tailwind v4 injects inline styles, so `'unsafe-inline'` is needed for styles only).
- **Authentication and authorization** — every API endpoint is unauthenticated and the store has no user concept. Add authentication (e.g. ASP.NET Core Identity or JWT bearer) and per-user todo ownership before exposing the API beyond loopback.
- **HTTPS** — the API and UI communicate over plain HTTP on `localhost`. Terminate TLS (HTTPS dev certificate or a reverse proxy) and set `Strict-Transport-Security` if the app is network-exposed.
- **CORS** — the policy allows any header and method for the single `http://localhost:5173` origin, with no credentials. If authentication with cookies is added, switch to explicit header/method lists and `AllowCredentials`.
- **`AllowedHosts`** — `api/SampleProject.Api/appsettings.json` uses the framework default `"*"`. Restrict it to `localhost` (or the deployment's hostnames) for a single-host deployment.
- **Rate limiting** — the unauthenticated CRUD endpoints have no throttling. Add `AddRateLimiter()` with a fixed-window policy in `api/SampleProject.Api/Program.cs` if the API becomes reachable beyond localhost.
