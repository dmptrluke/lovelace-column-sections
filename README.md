# Column Sections <!-- ha-marketplace:exclude-start -->[![Build status](https://img.shields.io/github/actions/workflow/status/dmptrluke/lovelace-column-sections/check.yml?branch=main)](https://github.com/dmptrluke/lovelace-column-sections/actions/workflows/check.yml)<!-- ha-marketplace:exclude-end -->

Column Sections is a custom Home Assistant dashboard view with independently arranged, responsive columns. Each column stacks its sections vertically, with separate arrangements for desktop, tablet and mobile.

![Column Sections dashboard](screenshots/dashboard.webp)

## Features

- Up to four desktop columns, two tablet columns and one mobile column.
- Independent section placement and ordering for each responsive profile.
- Drag-and-drop and arrow controls for arranging sections.
- Native Home Assistant section editing, section creation, headers and footers.
- Full-width footer sections.

Requires Home Assistant 2026.11.3 or newer.

<!-- ha-marketplace:exclude-start -->

## Installation

### Marketplace

[![Open in Home Assistant Marketplace](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=dmptrluke&repository=lovelace-column-sections&category=plugin)

1. Open **Settings → Marketplace**.
2. Search for **Column Sections** and install it.
3. Reload your dashboard.

### Manual installation

1. Download `column-sections.js` from the [latest release](https://github.com/dmptrluke/lovelace-column-sections/releases/latest).
2. Copy it to `www/column-sections.js` in your Home Assistant configuration directory.
3. In **Settings → Dashboards → Resources**, add `/local/column-sections.js?v=0.8.1` as a JavaScript module.
4. Reload Home Assistant in your browser.

For YAML-managed resources, add the module to the existing resource list:

```yaml
lovelace:
  resources:
    - url: /local/column-sections.js?v=0.8.1
      type: module
```

When updating a manually installed copy, replace the file and change its URL version.

<!-- ha-marketplace:exclude-end -->

## Usage

The Marketplace registers the JavaScript module for dashboards that manage resources in storage mode. For YAML-managed resources, use the resource URL provided by the installer.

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

Open **Column layout** in dashboard edit mode to arrange sections and configure the number of columns for each responsive profile.

![Column layout editor](screenshots/column-layout.webp)

You can also move sections directly on the dashboard to edit the active profile. Cards, badges and sections are edited using Home Assistant's native controls.

![Dashboard editing](screenshots/edit-mode.webp)

## Configuration

Column placement and ordering are managed through the layout editor, but can also be configured directly in YAML.

Each regular section occupies a single column, regardless of its native section width setting.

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

- `column_layout.profiles` sets the column count for each profile. `max_columns` supplies the initial default when converting a Sections view.
- `column_layout.section_gap` sets the vertical spacing between sections in pixels (default: 24).
- Column numbers start at 1, and order values start at 0.
- Sections without explicit placement are distributed across columns according to their position in the configuration.
- Set `column_layout.region` to `footer` to place a section below the columns, spanning the full width of the view.

## Compatibility

Column Sections uses Home Assistant's native frontend components for section and card editing. Changes to the Home Assistant frontend may affect editing functionality. Set persistent column counts through Column layout or `column_layout.profiles`, as Home Assistant's visual view settings can remove `max_columns`.

Tested on Home Assistant 2026.11.3 and 2026.12.0 using desktop and mobile browsers.

<!-- ha-marketplace:exclude-start -->

## Development

See [DEVELOPMENT.md](DEVELOPMENT.md) for build instructions, testing and releases.

## License

MIT. See [LICENSE](LICENSE).

<!-- ha-marketplace:exclude-end -->
