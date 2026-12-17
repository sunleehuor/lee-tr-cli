# lee-tr-cli

<p align="center">
  <strong>Automate multi-language translations and locale synchronization in seconds.</strong><br>
  Built for modern web apps, CLI tools, mobile apps, and backend services. Supports <strong>TypeScript (ES Modules)</strong>, <strong>JSON</strong>, <strong>CommonJS</strong>, and <strong>YAML (.yaml / .yml)</strong>.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/lee-tr-cli"><img src="https://img.shields.io/npm/v/lee-tr-cli.svg?style=flat-square&color=blue" alt="npm version"></a>
  <a href="https://nodejs.org"><img src="https://img.shields.io/badge/node-%3E%3D20.0.0-brightgreen.svg?style=flat-square" alt="Node Version"></a>
  <a href="https://www.typescriptlang.org"><img src="https://img.shields.io/badge/typescript-%5E5.9.0-blue.svg?style=flat-square" alt="TypeScript"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green.svg?style=flat-square" alt="License"></a>
</p>

---

## ⚡ Highlights

- **One-Command Setup**: Initialize your project localization in seconds with `lee-tr init`.
- **Translate from Clipboard**: Copy any phrase and run `lee-tr t <key>` to automatically translate and append to all target languages.
- **Change Existing Values**: Run `lee-tr change <key>` with new clipboard text to update an existing key across all locales.
- **Delete Keys**: Run `lee-tr delete <key>` to remove a key from all locales (with `--dry-run` preview).
- **Smart Key Sync**: Run `lee-tr sync` to detect and translate only missing keys without overwriting existing translations.
- **Key Order Sorting**: Run `lee-tr sort` to reorder every target locale so its keys follow the default locale's structure.
- **Token Protection**: Preserves template interpolation variables like `{userName}`, `{{count}}`, and HTML tags without mangling.
- **Universal Format Support**: Seamlessly works with TypeScript `export default` in `.ts`, standard `.json`, CommonJS `module.exports` in `.js`, and modern **YAML** (`.yaml` / `.yml`).
- **Atomic Rollback**: Automatic snapshot backups prevent file corruption if network fails or process terminates.

---

## 📦 1. Installation

### Recommended: As a project devDependency
```bash
# Using npm
npm install -D lee-tr-cli

# Using pnpm
pnpm add -D lee-tr-cli

# Using yarn
yarn add -D lee-tr-cli
```

### Global Installation
```bash
npm install -g lee-tr-cli
```

> [!TIP]
> **Linux Users**: If you are using Linux (Wayland or X11) and want to use clipboard features with `lee-tr t`, ensure a clipboard provider is installed:
> ```bash
> sudo apt install wl-clipboard   # Wayland
> # OR
> sudo apt install xclip          # X11
> ```

---

## 🚀 2. Quick Start: From Zero to Integration

### Step 1: Initialize Localization
Run the interactive setup wizard in your project root:

```bash
npx lee-tr init
```

The wizard will prompt you:
1. **Format Type**: `module` (TypeScript `.ts`), `json`, `commonjs` (`.js`), or `yaml` (`.yaml` / `.yml`)
2. **Directory**: e.g., `src/locales`
3. **Primary Language**: e.g., `en`
4. **Target Languages**: e.g., `km, ja, fr`

*(Or initialize non-interactively using flags)*:
```bash
# TypeScript (.ts)
npx lee-tr init --yes --type=module --localePath=src/locales --defaultLocale=en --locales=km,ja

# YAML (.yaml)
npx lee-tr init --yes --type=yaml --localePath=locales --defaultLocale=en --locales=km,ja,fr
```

This generates:
```text
your-project/
├── src/
│   └── locales/
│       ├── en.ts      # Primary reference locale (starter keys included)
│       ├── km.ts      # Target locale
│       └── ja.ts      # Target locale
└── lee-tr/
    └── config.json    # CLI configuration
```

---

### Step 2: Integrate into Your Application Code

#### A. In TypeScript / React / Next.js / Vite Projects (`type: "module"`)
Import and consume your locale files directly:

```typescript
// src/i18n.ts
import en from './locales/en';
import km from './locales/km';

export const resources = {
  en: { translation: en },
  km: { translation: km },
} as const;
```

#### B. In JSON / i18next Projects (`type: "json"`)
```typescript
import en from './locales/en.json';
import km from './locales/km.json';
```

#### C. In YAML / Flutter / Ruby / next-intl Projects (`type: "yaml"` or `"yml"`)
```yaml
# locales/en.yaml
common:
  greeting: Hello
  welcome: Welcome to our application
user:
  profile:
    title: User Profile for {name}
    notifications: You have {{count}} unread messages
```
Parse easily using standard YAML loaders (`yaml`, `js-yaml`, Flutter `l10n.yaml`, or Ruby `I18n`).

---

### Step 3: Add Scripts to `package.json`

Add shortcuts to your `package.json` scripts for team collaboration:

```json
{
  "scripts": {
    "tr": "lee-tr t",
    "tr:sync": "lee-tr sync",
    "tr:dry": "lee-tr sync --dry-run",
    "tr:sort": "lee-tr sort",
    "tr:check": "lee-tr check"
  }
}
```

---

## 🛠️ 3. Daily Developer Workflows

### Workflow A: Add a Translation from Clipboard (`t`)
1. In your editor, highlight and copy a phrase to your clipboard:  
   *(e.g., `"Save and continue to payment"`)*
2. In your terminal, run:
   ```bash
   npx lee-tr t checkout.button.continue
   ```
3. `lee-tr` automatically:
   - Translates the clipboard text into all target languages (`km`, `ja`, etc.).
   - Converts `checkout.button.continue` into a nested object tree.
   - Preserves camelCase key segments (`helloWorld` stays `helloWorld`), removes special characters, and limits each dot segment to `keyLength` (default `25`).
   - Deep-merges and updates all locale files on disk simultaneously!

*(If you don't pass a key, `lee-tr t` automatically generates a clean camelCase key from your phrase!)*

---

### Workflow B: Sync Missing Keys Across All Locales (`sync`)
When you add new feature keys directly to your primary language file (`en.ts`):

```typescript
// src/locales/en.ts
export default {
  dashboard: {
    welcome: "Welcome back, {userName}!",
    unread: "You have {{count}} unread notifications."
  }
}
```

Simply run:
```bash
# Preview what needs translating without saving
npx lee-tr sync --dry-run

# Translate and synchronize missing keys across all target files
npx lee-tr sync
```

- Target files (`km.ts`, `ja.ts`) will receive the newly translated keys automatically.
- Existing translations are preserved and never overwritten.
- Template variables (`{userName}`, `{{count}}`) remain untouched.

To sync only a specific language:
```bash
npx lee-tr sync km
```

---

### Workflow C: Expand to a New Market (`add`)
Need to support Spanish (`es`)?
```bash
npx lee-tr add es
```
`lee-tr` translates all keys from your default locale, writes `src/locales/es.ts`, and registers `es` in `lee-tr/config.json`.

---

### Workflow D: CI/CD Quality Checks (`check`)
Add a safety check in GitHub Actions or pre-commit hooks:
```bash
npx lee-tr check
```
Verifies that all physical files in `src/locales/` match the registered locales in `config.json`.

---

### Workflow E: Sort Keys to Match the Default Locale (`sort`)
Keep every locale file in the same key order as your primary language:

```bash
# Preview which locales would be reordered
npx lee-tr sort --dry-run

# Reorder every target locale to match the default locale (en)
npx lee-tr sort

# Reorder only one target locale
npx lee-tr sort km
```

- Uses the `defaultLocale` (e.g. `en`) as the source of truth for key order.
- Sorts nested objects recursively; arrays are treated as values and never reordered.
- Keys that exist only in a target locale are kept and appended at the end, so no data is lost.
- The default locale file itself is left untouched.

---

### Workflow F: Change an Existing Translation (`change`)
Copy the new phrase to your clipboard, then pass the existing key on the command (the key is never read from the clipboard):

```bash
npx lee-tr change checkout.button.continue
```

- The key is required and sanitized the same way as `t` (non-English keys are translated to English).
- The clipboard text is translated into every locale where the key already exists; missing locales are skipped with a warning.
- Fails with no writes if the key does not exist in any configured locale.

---

### Workflow G: Delete a Translation (`delete`)
Pass the key to remove across all configured locales (including the default locale):

```bash
# Preview which locales would lose the key
npx lee-tr delete checkout.button.continue --dry-run

# Delete from every locale
npx lee-tr delete checkout.button.continue

# Delete from a single locale only
npx lee-tr delete checkout.button.continue km
```

- The key is required and sanitized the same way as `t` (non-English keys are translated to English).
- Empty parent objects left behind after deletion are pruned automatically.
- Fails with no writes if the key does not exist in any targeted locale.

---

## ⚙️ 4. Configuration Reference

The configuration file is stored at `lee-tr/config.json`:

```json
{
  "type": "module",
  "defaultLocale": "en",
  "locales": [
    { "lang": "en", "file": "en.ts" },
    { "lang": "km", "file": "km.ts" },
    { "lang": "ja", "file": "ja.ts" }
  ],
  "localePath": "src/locales",
  "keyLength": 25,
  "provider": "bing-translate",
  "style": {
    "keyQuote": "none",
    "valueQuote": "single",
    "indent": 2,
    "trailingComma": "all",
    "endOfLine": "auto"
  }
}
```

### Configuration Fields

| Field | Type | Description | Allowed Values |
| :--- | :--- | :--- | :--- |
| `type` | `string` | File format generated on disk. | `"module"` (`.ts`), `"json"` (`.json`), `"commonjs"` (`.js`), `"yaml"` (`.yaml`), `"yml"` (`.yml`) |
| `defaultLocale` | `string` | Source language code used for sync and clipboard translation. | Any valid code (e.g. `"en"`, `"fr"`, `"ja"`) |
| `locales` | `Array` | List of configured languages. Each item has `{ "lang": "...", "file": "..." }`. | Non-empty array |
| `localePath` | `string` | Directory path relative to project root where translation files live. | e.g. `"src/locales"`, `"locales"` |
| `keyLength` | `number` | *(Optional)* Maximum character length of each dot-separated key segment. Defaults to `25`. | Positive integer |
| `provider` | `string` | *(Optional)* Translation provider used by `t`, `sync`, and `add`. Defaults to `"bing-translate"`. Can be overridden per command with `--provider=...`. With `"google"`, Chinese must use `"zh"` — `"zh-Hans"` / `"zh-Hant"` are not supported as separate targets. | `"bing-translate"`, `"google"` |
| `style` | `object` | *(Optional)* Output formatting style for keys, values, indentation, commas, and line endings. | `{ keyQuote?, valueQuote?, indent?, trailingComma?, endOfLine? }` |

### Style Options (`style`)

| Option | Type | Default | Allowed Values | Description |
| :--- | :--- | :--- | :--- | :--- |
| `keyQuote` | `string` | `"double"` | `"single"`, `"double"`, `"none"` | Quote wrapper for object keys (`"none"` outputs unquoted keys like `greeting:` in TS/JS/YAML; invalid JS identifiers automatically fall back to quotes). |
| `valueQuote` | `string` | `"double"` | `"single"`, `"double"` | Quote wrapper for string values (`'Hello'` vs `"Hello"`). |
| `indent` | `number` | `2` | `1` – `8` | Number of spaces per indentation level. |
| `trailingComma` | `string` | `"none"` | `"none"`, `"es5"`, `"all"` | Prettier-style trailing commas in multi-line JS/TS objects and arrays (`module` / `commonjs`). |
| `endOfLine` | `string` | `"lf"` | `"lf"`, `"crlf"`, `"cr"`, `"auto"` | Line ending style (`"auto"` preserves the existing file's line ending, defaulting to LF for new files). |

> [!NOTE]
> For `"type": "json"`, the JSON specification strictly requires double quotes and no trailing commas, so `keyQuote`, `valueQuote`, and `trailingComma` overrides are ignored while `indent` and `endOfLine` are respected.

> [!IMPORTANT]
> **Google provider and Chinese (`zh`)**: Google Translate has a single Chinese target, `zh`. `zh-Hans` (Simplified) and `zh-Hant` (Traditional) are Bing-only codes and are **not** supported as separate languages with `--provider=google`.
>
> - With `--provider=google`, register Chinese once as `{ "lang": "zh", "file": "zh.ts" }` — never add both `zh-Hans` and `zh-Hant`.
> - To keep both Chinese variants, use the default `"bing-translate"` provider.
> - The output file name always follows `locales[].file`, so a Google `zh` locale can still be written to a file named e.g. `zh-Hans.ts`.

### Custom Config Location
You can point to a custom configuration file in two ways:
1. **Via CLI flag**: `npx lee-tr sync --filePath=./custom-config.json`
2. **Via `package.json`**:
   ```json
   {
     "lee-tr": {
       "configPath": "./custom-config.json"
     }
   }
   ```

---

## 📋 5. CLI Commands Cheat Sheet

| Command | Description | Common Flags |
| :--- | :--- | :--- |
| `lee-tr init` | Setup wizard to create config and initial locale files | `--yes`, `--type=...`, `--locales=...`, `--keyLength=...`, `--keyQuote=...`, `--valueQuote=...`, `--indent=...`, `--trailingComma=...`, `--endOfLine=...`, `--force` |
| `lee-tr t [key]` | Translate clipboard content into all locales | `--provider=bing-translate\|google`, `--filePath=...` |
| `lee-tr change <key>` | Replace an existing key's value with translated clipboard content | `--provider=bing-translate\|google`, `--filePath=...` |
| `lee-tr delete <key> [target]` | Delete a key from all locales or one target locale | `--dry-run`, `--provider=bing-translate\|google`, `--filePath=...` |
| `lee-tr sync [target]` | Compare and sync missing keys from default locale | `--dry-run`, `--provider=bing-translate\|google`, `--filePath=...` |
| `lee-tr sort [target]` | Reorder target locale keys to match the default locale order | `--dry-run`, `--filePath=...` |
| `lee-tr add <locale>` | Translate full default locale into a brand-new language | `--provider=bing-translate\|google`, `--filePath=...` |
| `lee-tr check` | Verify consistency between files on disk and config | `--filePath=...` |

> [!TIP]
> Using `--provider=google`? Use the single code `zh` for Chinese. `zh-Hans` and `zh-Hant` only work with the default `bing-translate` provider.

---

## 📚 6. Documentation & Architecture

For in-depth developer guides, architectural diagrams, and API references, see our [`docs/`](./docs/README.md) directory:

- [**Coding Rules**](./docs/coding-rules.md): Coding guidelines, TypeScript strictness, async/sync rules.
- [**Naming Conventions**](./docs/naming-conventions.md): File, function, and variable standards.
- [**Coding Style & Formatting**](./docs/coding-style.md): Prettier config, import organization.
- [**Reusable Functions Catalog**](./docs/reusable-functions.md): Full reference of all internal helper methods.
- [**Architecture & Commands**](./docs/architecture-and-commands.md): CLI workflows and lifecycle safety.
- [**Code Audit & Quality Findings**](./docs/code-audit-and-improvements.md): Audit findings, bug resolutions, and quality reports.

---

## 🤝 Contributing & Issues

Found a bug or have a feature request? Please open an issue on GitHub:  
👉 **https://github.com/sunleehuor/lee-tr-cli**

Licensed under the [MIT License](LICENSE).
