# AGENTS.md

Guidance for AI agents working in this repo. `README.md` covers human setup; this file covers conventions and decisions that are not obvious from the code.

## What this is

A To-Do app: React web app in `ui/`, C# ASP.NET Core API in `api/`. Todos are stored **in memory only** — no database. Data resets on restart; sample data is seeded at startup.

## Stack (do not change without asking)

- **.NET 10 LTS** (SDK via winget: `Microsoft.DotNet.SDK.10`). Solution file is `api/SampleProject.slnx` (the .NET 10 XML format, not `.sln`).
- **Node.js LTS via NVM for Windows** (`AuthorSoftware.NVMWindows`). Never install Node directly with winget — it conflicts with NVM. `nvm install lts` / `nvm use lts`.
- **React 19 + TypeScript + Vite 8**, template `react-compiler-ts` (React Compiler enabled via `@rolldown/plugin-babel` + `reactCompilerPreset()` in `ui/vite.config.ts`).
- **Tailwind CSS v4** (`@tailwindcss/vite`, `@import "tailwindcss"` in `ui/src/index.css`).
- **Oxlint + oxfmt** for lint/format. No ESLint. Config: `ui/.oxlintrc.json`, `ui/.oxfmtrc.json` (printWidth 140, tabWidth 4, spaces, `sortImports` and `sortTailwindcss` on — everything else is oxfmt defaults; keep the config minimal).
- **xUnit** for API tests (`api/SampleProject.Api.Tests/`): store unit tests plus `WebApplicationFactory` HTTP tests for endpoints/overdue.
- **Vitest + Testing Library** for UI tests (`npm test` in `ui/`), colocated as `*.test.ts(x)` next to the source; `ui/src/test/setup.ts` only loads jest-dom matchers.
- Redux Toolkit is installed for the UI (`ui/src/app/store.ts`, `ui/src/features/todo/todoSlice.ts`). Thunks refetch the full list after every mutation because the server cascades completion and orders by `CreatedAt`/`Id`.

## Layout

```text
ui/src/                          # App.tsx, main.tsx, index.css, app/ (Redux store), features/todo/ (TodoList, TodoDetail, TodoForm, findTodo, todoSlice, todoApi), test/ (Vitest setup); tests colocated as *.test.ts(x) next to the source
api/SampleProject.Api/
  Program.cs                     # DI, CORS, validation, endpoint mapping, seeding
  Features/Todo/                 # Todo.cs, TodoStore.cs, TodoEndpoints.cs, TodoDtos.cs, TodoSeedData.cs
api/SampleProject.Api.Tests/     # xUnit tests, mirroring Features/ layout
```

New API features go in their own `Features/<Name>/` folder, following the Todo pattern.

## API conventions

- **Minimal APIs**, not controllers: `MapGroup` + `MapGet`/`MapPost`/`MapPut`/`MapPatch`/`MapDelete` in a static `*Endpoints` class, registered from `Program.cs`.
- **In-memory store**: a singleton `TodoStore` guarded by a single lock; all reads return detached snapshot copies so callers cannot mutate store state. Keep parent/child cascades atomic inside the lock.
- **Clock injection**: `Func<DateOnly>` (today) is a DI singleton in `Program.cs`, used by seed data. `Func<DateTimeOffset>` (now) is an optional `TodoStore` constructor parameter defaulting to `DateTimeOffset.UtcNow`; tests pass a fixed clock. Do not call `DateTime.UtcNow` / `DateOnly.FromDateTime` directly in feature code — the real clock lives in the composition root / constructor default.
- **Validation**: `builder.Services.AddValidation()` + DataAnnotations on request records; invalid requests return `400` ProblemDetails automatically. Unknown ids return `404`.
- **CORS**: default policy allows only `http://localhost:5173` (Vite dev server), any header/method.
- **Ports**: API `http://localhost:5118` (see `Properties/launchSettings.json`), UI `http://localhost:5173`.

## Todo domain rules (enforced in `TodoStore`)

- Depth capped at **2**: top-level todos may have children; a child cannot have children. Adding a child to a missing id or to a child returns `null` → `404`.
- Completing a parent completes all its children. Completing a child completes its parent once every sibling is completed. Uncompleting reverses both directions (parent flip only — never cascade back down to siblings).
- Deleting a parent deletes its children.
- `isOverdue` is computed server-side in the response DTO: incomplete and deadline before today. Never trust a client-supplied overdue flag.
- `PUT` updates task/deadline/details only; completion changes only via `PATCH /{id}/completed`.
- Seed data deadlines are relative to today so the overdue case is visible immediately.

## Testing conventions

- Tests follow the **AAA (Arrange / Act / Assert)** pattern, but only the `// Act` and `// Assert` sections are marked with comments. The Arrange section is left unmarked: setup is assumed to be obvious from the test name and the code above the first `// Act`, and an `// Arrange` comment adds lines without much benefit. A test with two sequential acts gets two `// Act` / `// Assert` pairs.
- Applies to both xUnit (C#) and Vitest (UI) tests.
- Prefer short yet descriptive names for the value under test (`todo`, `ordered`) over generic ones like `result`.

## Code style

- Use `async`/`await` whenever possible; avoid `.then()`/`.catch()` chains for consistency.

## Commands

```powershell
# API (watch mode rebuilds/restarts on save; plain `dotnet run` builds once)
dotnet watch --project api\SampleProject.Api
dotnet test api\SampleProject.Api.Tests
dotnet test api\SampleProject.Api.Tests --collect:"XPlat Code Coverage" --settings api\SampleProject.Api.Tests\coverlet.runsettings  # coverlet, Cobertura XML in TestResults/; runsettings excludes obj/ source-generator output

# UI
cd ui
npm run dev
npm run lint
npm run lint:fix
npm run format
npm run format:check
npm test
npm run test:coverage  # Vitest v8 coverage; HTML report in ui/coverage/
npm run build
```

## Workflow

- **Get approval on the commit message before committing.** Stage first, show the proposed message, wait for approval.
- Run the smallest relevant validation after changes: `dotnet build`/`dotnet test` for API changes, `npm run lint` + `npm run format:check` + `npm run build` for UI changes.
- Keep changes surgical; do not fix unrelated pre-existing issues.
