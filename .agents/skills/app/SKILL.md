---
name: lee-tr-cli
description: Work on the lee-tr-cli codebase — a TypeScript/Node.js CLI that translates clipboard text and syncs i18n locale files (JSON, ESM TS, CommonJS, YAML). Use when adding or changing commands (init, t, sync, add, check), helpers, config handling, locale file formats, translation/rollback logic, or when following this project's coding, naming, and style rules.
---

# lee-tr-cli — Project Skill

Practical guide to understanding and modifying **lee-tr-cli**, a Node.js + TypeScript CLI that
automates translation and synchronization of localization files. All paths are relative to the
repository root.

## When to use

Load this skill when the task involves:

- A CLI command: `init`, `t`, `sync`, `add`, `check`
- `src/command/*`, `src/bin/lee-tr.ts`, or `src/common/helper/*`
- Locale formats: `module` (`.ts`), `commonjs` (`.js`), `json`, `yaml` / `yml`
- Translation, token masking, batch/concurrency, backups, or rollback
- Configuration validation and path resolution
- Applying this repo's coding, naming, or formatting conventions

## Quick facts

| Item | Value |
| :--- | :--- |
| Runtime | Node.js `>= 20` |
| Language | TypeScript `^5.9.3`, target `ES2020`, module `CommonJS` |
| Build | `npm run build` (`tsc`), dev watch: `npm run watch` |
| Binary | `lee-tr` → `dist/bin/lee-tr.js` |
| Deps | `bing-translate-api`, `clipboardy` (ESM-only, dynamically imported), `yaml` |
| Prettier | 2 spaces, single quotes, semicolons, `trailingComma: es5`, `printWidth: 120` |
| Compiler | `strict: true`, `noEmitOnError: true`, `rootDir: src`, `outDir: dist` |

There is no test runner configured. Verify changes with `npm run build`.

## Architecture map

```text
src/
├── bin/lee-tr.ts                 # Entry: resolve config, validate, dispatch, lifecycle hooks
├── command/
│   ├── init.ts                   # Wizard: create config + starter locale files (no config needed)
│   ├── t.ts                      # Translate clipboard text into all locales
│   ├── sync.ts                   # Fill missing keys from default locale into targets
│   ├── sort.ts                   # Reorder target locale keys to match default locale
│   ├── add.ts                    # Translate full default locale into a new language
│   └── check.ts                  # Verify disk files vs config.json
└── common/
    ├── data/
    │   ├── constant.ts           # PREFIX, LIMIT_OF_TRANSLATE_KEYS=25, paths, PAGINATION
    │   ├── sample/               # defaultCommon.ts, defaultJson.json, defaultModule.ts, defaultYaml.yaml
    │   └── types/                # check.ts, config.ts (IConfig...), lang.ts (LANGUAGE_CODES)
    └── helper/
        ├── add.ts                # flattenObject, getValueByPath, setValue, chunkArray, unFlattenObject
        ├── command.ts            # getValueOfCommand (--key=value parsing)
        ├── common.ts             # objectKey, removeSpaceAndSpecialChar, isEnglish, deepMerge, cleanup
        ├── config.ts             # validateConfig
        ├── file.ts               # read/write/delete, formats, resolveConfigPath, backup paths
        ├── inject.ts             # getClipBoardy (dynamic import of ESM clipboardy)
        ├── logger.ts             # logger / loggerWarning / loggerError
        ├── sort.ts               # sortObjectByReference (recursive key reordering)
        └── translate.ts          # getTranslate, maskVariables, unmaskVariables, translateNestedObject
```

## Boot / dispatch flow

`src/bin/lee-tr.ts`:

1. `init` is handled **before** any config exists, then exits early.
2. Otherwise resolve config path (3-tier):
   1. `--filePath=...` flag
   2. `"lee-tr": { "configPath": "..." }` in `package.json`
   3. Default `lee-tr/config.json` (relative to `process.cwd()`)
3. `readJsonFile` → on failure log and `process.exit(1)`.
4. `setupLifecycleHooks` registers `SIGINT`, `SIGTERM` (cleanup + exit 0) and `uncaughtException` (exit 1).
5. `validateConfig` → `process.exit(1)` when invalid.
6. Dispatch via switch: `t`, `sort`, `add`, `check`, `sync`; unknown command → exit 1.
7. Log elapsed time with `process.hrtime`.

## Commands

### `lee-tr init`
Creates localization from scratch; does not require an existing config.
- Interactive prompts: format, directory (default `src/locales`), default language (`en`), target languages.
- Non-interactive: `--yes --type=module|json|commonjs|yaml|yml --localePath=... --defaultLocale=... --locales=km,ja --keyLength=25 --force`
- Also accepts style flags: `--keyQuote`, `--valueQuote`, `--indent`, `--trailingComma`, `--endOfLine`.
- Always writes `keyLength` (default `25`, from `constant.LIMIT_OF_TRANSLATE_KEYS`) to the generated config.
- Writes starter reference file, initializes targets with `{}`, writes `lee-tr/config.json`.

### `lee-tr t [key]`
Translate clipboard content into every target locale.
1. Key from arg (sanitized via `removeSpaceAndSpecialChar`) or generated from clipboard with `objectKey`.
   - Single-token segments preserve casing: `helloWorld` → `helloWorld` (not `helloworld`).
   - Space-separated words become camelCase: `hello world` → `helloWorld`.
   - Special characters are removed (`hello&asdj` → `helloasdj`); dots remain path separators.
2. Non-English keys are translated to English; enforce `config.keyLength` per dot segment (default `LIMIT_OF_TRANSLATE_KEYS = 25`).
3. Snapshot current locale files to `os.tmpdir()/lee-tr-<lang>.json`.
4. Translate with variable masking, build nested object with `textToNestedObject`.
5. Warn if key already exists (`hasKeyOrObject`), then `deepMerge` into each locale.
6. Write all files; on failure call `cleanup(config, 'ROLLBACK')`.

### `lee-tr sync [targetLocale]`
Fill only missing / empty keys from `defaultLocale` into targets.
- Flatten reference file, compare with `getValueByPath`, translate missing values.
- `--dry-run` prints missing keys and exits without writing.
- Existing translations are never overwritten; variables are masked/restored.
- Optional target locale limits the run to one language.

### `lee-tr sort [targetLocale]`
Reorder every target locale so keys follow the `defaultLocale` key order.
- Nested objects are sorted recursively; arrays are kept as-is.
- Keys only present in a target are appended at the end of their object (no data loss).
- The default locale file is left untouched.
- `--dry-run` previews which locales would change; optional target limits the run to one language.

### `lee-tr add <locale>`
Translate an entire existing reference locale into a brand-new language.
1. Validate locale against `LANGUAGE_CODES`; reject if the file or config entry already exists.
2. Read the reference locale from `locales[0].file` (the first entry — not necessarily `defaultLocale`).
3. Flatten source, batch with `constant.PAGINATION.LIMIT` / `CONCURRENT`.
4. `translateNestedObject(unFlattenObject([chunk]), locale)`, combine with `deepMerge`.
5. Write `<locale>.<ext>` and append the locale to `config.json`; if the config write fails,
   log the snippet to add manually.

### `lee-tr check`
Scan `localePath`, diff physical files against config entries, report missing configs and orphan files.

## Config schema

Path default: `lee-tr/config.json`.

```json
{
  "type": "module",
  "defaultLocale": "en",
  "locales": [
    { "lang": "en", "file": "en.ts" },
    { "lang": "km", "file": "km.ts" }
  ],
  "localePath": "src/locales",
  "keyLength": 25,
  "style": {
    "keyQuote": "none",
    "valueQuote": "single",
    "indent": 2,
    "trailingComma": "all",
    "endOfLine": "auto"
  }
}
```

- `type`: `module` → `.ts` (`export default`), `commonjs` → `.js` (`module.exports =`), `json` → `.json`, `yaml` → `.yaml`, `yml` → `.yml`.
- `keyLength` (optional): positive integer, max characters of each dot-separated key segment; defaults to `25` (`constant.LIMIT_OF_TRANSLATE_KEYS`).
- `style` (optional): `keyQuote` `single|double|none`, `valueQuote` `single|double`, `indent` `1–8`,
  `trailingComma` `none|es5|all`, `endOfLine` `lf|crlf|cr|auto`.
- JSON ignores `keyQuote` / `valueQuote` / `trailingComma`; `indent` and `endOfLine` still apply.

`IConfig` and related types live in `src/common/data/types/config.ts`; `LANGUAGE_CODES` in `src/common/data/types/lang.ts`.

## Helper catalog (do not duplicate these)

- **command.ts** — `getValueOfCommand('--flag')` parses `process.argv`.
- **logger.ts** — `logger` (`=====> `), `loggerWarning` (`⚠️ `), `loggerError` (`🛑 `). Never use raw `console.*` for CLI output.
- **translate.ts** — `maskVariables` / `unmaskVariables` protect `{var}`, `{{count}}`, HTML tags;
  `getTranslate({ text, from?, to? })`; `translateNestedObject(data, targetLocale, sourceLocale?)`.
- **config.ts** — `validateConfig(config)` checks `type`, `localePath`, optional `keyLength` (positive int),
  non-empty `locales`, supported `LANGUAGE_CODES`, file existence, extension/type match, and `style` values.
  JSON rejects non-`double` quotes or trailing commas with a warning.
- **inject.ts** — `getClipBoardy()` dynamic-imports ESM-only `clipboardy` under CommonJS.
- **file.ts** — `readJsonFile`, `readYamlFile`, `readTextFile`, `isFileExisting`, `isFileExistingSync`,
  `getSampleFile`, `writeFile(type, path, data, style?)`, `writeTempFile`, `deleteFile`,
  `resolveConfigPath`, `getBackupFilePath`, `getConfigFromPackageJson`, `getLocaleExtension`.
- **common.ts** — `objectKey(text, keyLength?)`, `removeSpaceAndSpecialChar(text, keyLength?)`
  (alias `removeSpaceAndSpacialChar`), `isEnglish`, `textToNestedObject`, `hasKeyOrObject`, `deepMerge`, `cleanup`,
  plus `wait(ms)` and `removeQuotesFromJsonKeys` (unused helpers).
  Key sanitization preserves single-token camelCase, camelizes spaces, strips special chars, keeps dots as segments,
  and applies `keyLength` per segment.
- **add.ts** — `flattenObject`, `getValueByPath`, `setValue`, `chunkArray`, `unFlattenObject`.
- **sort.ts** — `sortObjectByReference(target, reference)` recursively reorders keys to match a reference object,
  appending target-only keys at the end and leaving arrays untouched.

## Coding rules (enforced)

1. **Strict typing** — no `any` where avoidable; prefer explicit types, generics, `unknown` + narrowing,
   `Record<string, unknown>`, or `NestedRecord`. Exported functions in `command/` and `helper/` declare return types.
2. **No `await` on sync fs** — never `await fs.existsSync/readFileSync/writeFileSync/readdirSync/rmSync`.
   Use `fs.promises` for async helpers or explicit sync calls without `await`.
3. **Errors** — use `loggerError`; `process.exit(1)` for failures/validation, `process.exit(0)` only for graceful shutdown.
   Write grammatical, descriptive messages.
4. **Rollback** — snapshot to `os.tmpdir()/lee-tr-<lang>.json` before mutating multiple locale files;
   call `cleanup(config, reason)` on write failure or `SIGINT`/`SIGTERM`.
5. **Input validation** — sanitize keys with `removeSpaceAndSpecialChar`, enforce the 25-char limit,
   reject whitespace-only clipboard input. Validate config before `t` / `add` / `check` / `sync`.
6. **ESM/CommonJS interop** — ESM-only packages must use dynamic `import()` in `inject.ts`; never mix
   `require()` with `import` in `.ts` files.
7. **Rate limiting** — batch translation through `PAGINATION.LIMIT` (20) / `PAGINATION.CONCURRENT` (15).

## Naming conventions

- Files: `kebab-case` or `camelCase`; commands match sub-command (`t.ts`, `sort.ts`, `add.ts`, `check.ts`).
- Interfaces: `IPascalCase` (`IConfig`, `IGetTranslate`). Types: `TPascalCase` or `PascalCase`
  (`TConfigType`, `LanguageCode`, `FlatItem`). Const arrays/objects: `UPPER_SNAKE_CASE` (`LANGUAGE_CODES`).
- Functions/local vars: `camelCase`. Patterns: `start<Name>App`, `is<Condition>`/`has<Property>`,
  `get<Noun>`/`read<Noun>`, `write<Noun>`/`set<Noun>`, `<transform><Noun>`. Never PascalCase functions.
- Spelling: `existing` (not `exiting`), `special` (not `spacial`), `stages` (not `stags`),
  `went wrong` (not `wen wrong`), `already exists` (not `is already exist`).

## Style conventions

- 2-space indent, no tabs; single quotes; semicolons; ES5 trailing commas; spaces in `{ key: value }`; max 120 cols.
- Import groups separated by blank lines: Node core → third-party → types → data/constants → helpers → commands.
- Use optional chaining `?.` and nullish coalescing `??`; add JSDoc to exported helpers.
- Remove commented-out / zombie code before committing.
- Never introduce ad-hoc console formats; route all output through `logger.ts`.

## Known audit findings (already resolved — keep it that way)

- `add.ts` batching must map `pages` directly; do not re-slice with `limit * index`.
- Guard object checks with `text && typeof text === 'object'`, not `typeof text ? ...`.
- All async I/O uses `fs.promises`; sync variants are explicitly named `*Sync`.
- Config resolution/validation is centralized (`resolveConfigPath`, `validateConfig`), not duplicated in lifecycle hooks.
- Exit codes: `1` for failures, `0` for graceful termination.

## Working checklist

Before finishing any change:

1. Is the helper already in `src/common/helper/*`? Reuse it instead of duplicating.
2. Does the command still validate config via `validateConfig` and resolve paths via `resolveConfigPath`?
3. Are locale writes still rollback-safe and signal-safe?
4. Are tokens (`{var}`, `{{count}}`, HTML) masked before translation?
5. Does new code follow naming, import order, and Prettier rules above?
6. Does user-facing output use `logger*`, and are exit codes correct?
7. Run `npm run build` and confirm no TypeScript errors (`noEmitOnError` blocks emitting).

## Documentation references

- `docs/README.md` — documentation index and source map
- `docs/architecture-and-commands.md` — architecture, config resolution, command workflows, lifecycle
- `docs/coding-rules.md` — typing, async/sync I/O, error handling, validation, interop
- `docs/naming-conventions.md` — files, types, functions, variables, spelling
- `docs/coding-style.md` — Prettier, imports, idioms, output formatting
- `docs/reusable-functions.md` — full helper API catalog with signatures/examples
- `docs/code-audit-and-improvements.md` — historical defects and their resolutions
- `README.md` — user-facing usage, installation, and CLI cheat sheet
