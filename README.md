# Column Sections

Column Sections is a custom Home Assistant dashboard view with independently arranged, responsive columns. Each column stacks its sections vertically, with separate arrangements for desktop, tablet and mobile.

## Features

- Up to four desktop columns, two tablet columns and one mobile column.
- Independent section placement and ordering for each responsive profile.
- Drag-and-drop layout editing and keyboard-accessible movement controls.
- Native Home Assistant section editing, section creation, headers and footers.
- Full-width footer sections.

## Installation

Requires Home Assistant 2026.11.3 or newer.

### Marketplace

1. Open **Settings → Marketplace** and choose **Custom repositories** from the menu.
2. Add `https://github.com/dmptrluke/lovelace-column-sections` with the Dashboard category.
3. Install Column Sections and reload the dashboard.

The Marketplace registers the JavaScript module for dashboards that manage resources in storage mode. For YAML-managed resources, use the resource URL provided by the installer.

### Manual installation

1. Download `column-sections.js` from the [latest release](https://github.com/dmptrluke/lovelace-column-sections/releases/latest).
2. Copy it to `www/column-sections.js` in your Home Assistant configuration directory.
3. In **Settings → Dashboards → Resources**, add `/local/column-sections.js?v=0.8.0` as a JavaScript module.
4. Reload Home Assistant in your browser.

For YAML-managed resources, add the module to the existing resource list:

```yaml
lovelace:
  resources:
    - url: /local/column-sections.js?v=0.8.0
      type: module
```

When updating a manually installed copy, replace the file and change its URL version. Keep one resource registration for Column Sections.

## Usage

To convert an existing Sections view, edit the view's YAML configuration and change its type from `sections` to `custom:column-sections`. Existing sections and their cards are retained.

A new view can use the following configuration:

```yaml
type: custom:column-sections
title: Home
path: home
max_columns: 3
sections:
  - type: grid
    cards:
      - type: heading
        heading: Living room
  - type: grid
    cards:
      - type: heading
        heading: Kitchen
```

Open **Column layout** in dashboard edit mode to arrange sections, set column counts, and switch between desktop, tablet and mobile arrangements. Each arrangement is saved independently. Move sections directly on the dashboard to edit its active arrangement. Use Home Assistant's usual controls to edit cards, badges, and sections.

## Configuration

The layout editor manages placement automatically. YAML is also supported:

```yaml
max_columns: 3
column_layout:
  profiles:
    desktop:
      columns: 3
    tablet:
      columns: 2
    mobile:
      columns: 1
sections:
  - type: grid
    column_layout:
      desktop: 1
      desktop_order: 0
      tablet: 2
      tablet_order: 0
      mobile: 1
      mobile_order: 1
    cards:
      - type: heading
        heading: Living room
  - type: grid
    column_layout:
      region: footer
    cards:
      - type: markdown
        content: Full-width footer
```

- `max_columns` supplies the initial column count, with profile-specific counts taking precedence.
- Desktop supports 1–4 columns, tablet 1–2, and mobile 1. Profiles follow available dashboard content width.
- Section assignments use one-based column numbers and zero-based order values within each column. Sections without valid assignments are distributed by their index in the configuration.
- A section with `column_layout.region: footer` spans the view below the columns. The native view header and footer also remain available.
- Each regular section occupies a single column. Multi-column section spans are outside the layout model.

To return to native Sections, change the view type back to `sections`. Home Assistant uses its normal section ordering.

## Compatibility

Live-tested on Home Assistant 2026.11.3, on desktop and mobile, including native section creation, card editing, responsive placement, persistence and Swipe Navigation 1.16.3.

Column Sections uses Home Assistant frontend components and private interfaces for native editing and section creation. Section content remains available if native editor components fail to load. The view reports unavailable features; reloading retries native integration. Layout saves require complete section content and a valid dashboard context.

Report issues with the installed Column Sections version, Home Assistant version, browser or app, reproduction steps and any relevant browser console messages.

## Development

Node.js 22.13 or later in the 22.x series, or Node.js 24 or later.

```sh
npm ci
npm run check
```

| Command                | Purpose                                            |
| ---------------------- | -------------------------------------------------- |
| `npm run format`       | Format source and project files with Prettier      |
| `npm run format:check` | Check formatting                                   |
| `npm run lint`         | Check source and tests with ESLint                 |
| `npm run typecheck`    | Check source and tests with TypeScript             |
| `npm test`             | Run the regression suite                           |
| `npm run test:watch`   | Run tests in watch mode                            |
| `npm run build`        | Build `dist/column-sections.js`                    |
| `npm run check`        | Run formatting, lint, type checks, tests and build |

### Source

| Module                         | Responsibility                                         |
| ------------------------------ | ------------------------------------------------------ |
| `index.ts`                     | Custom element registration                            |
| `column-sections.ts`           | View lifecycle, section placement and editor mounting  |
| `layout.ts`, `types.ts`        | Layout configuration, ordering and responsive profiles |
| `layout-editor.ts`             | Responsive layout dialog                               |
| `connected-sort.ts`            | Drag-and-drop transactions                             |
| `ha-adapter.ts`, `ha-types.ts` | Home Assistant frontend integration and contracts      |
| `native-components.ts`         | Native component loading and compatibility checks      |
| `dom.ts`, `styles.ts`          | DOM utilities and view template                        |

The runtime bundle is generated by esbuild. Vitest covers layout operations, native sortable transactions and configuration persistence. GitHub Actions runs the project checks on pushes to main and pull requests.

### Releases

A version tag matching `package.json` runs the complete checks and builds the release bundle. The release workflow creates a draft GitHub release with the compiled module attached. Review the notes and publish the draft when ready. Published releases provide the downloadable module used by the Marketplace.
