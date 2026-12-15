# WatchParty — Design System (Broadcast Monitor Aesthetic)

Mode: **Operate** (professional real-time broadcast utility modeled after hardware video monitors, OBS Studio, and Radix/shadcn monochrome precision — zero AI slop).

## Anti-Slop Commitments (Enforced via `pbakaus/impeccable`)
- **Zero purple/violet gradients, zero cyan-on-dark neon, zero glowing halos, zero radial background clouds.**
- **Zero Unicode emojis or glyph characters standing in for icons.** Every icon comes exclusively from `@tabler/icons-react` (consistent 1.75px stroke) or our single crisp geometric WatchParty SVG mark.
- **Zero nested cards.** Flat dark surfaces separated cleanly by 1px hairline dividers (`#24272D`), deliberate spacing rhythm, and Radix UI primitives (`Tabs`, `Dialog`, `Popover`, `Select`, `Switch`, `Tooltip`, `Separator`, `ScrollArea`).
- **Zero decorative pulsing dots** (`animate-pulse` banned; use a solid broadcast tally red indicator `#E5484D` solely when signal is genuinely live).
- **Zero micro-text under 11px** for interactive or functional UI labels. Minimum 12px for standard controls and metadata; 14px for body/form controls; 18px–24px for headings and primary latency readouts.
- **Zero marketing buzzwords, zero eyebrow kickers above headings, zero gradient text.**

## Color Palette
| Token | Hex | Role |
|---|---|---|
| `--wp-bg` | `#0B0C0E` | Primary matte charcoal canvas |
| `--wp-surface` | `#121417` | Top bar, inspector panel, popup body |
| `--wp-surface-elevated` | `#191C21` | Interactive buttons, inputs, popovers, active tabs |
| `--wp-surface-hover` | `#22262D` | Hover state for controls |
| `--wp-border` | `#262A32` | Structural 1px hairline dividers and borders |
| `--wp-border-strong` | `#363C47` | Focused inputs and active control borders |
| `--wp-text` | `#F1F3F5` | Primary high-contrast foreground text |
| `--wp-text-secondary` | `#A2AAB6` | Secondary labels and metadata (>=4.5:1 on `#121417`) |
| `--wp-text-muted` | `#7D8590` | Captions and inactive tab labels |
| `--wp-accent` | `#E5484D` | Broadcast tally red — strictly for LIVE signal, live sync CTA, and active signal trace |
| `--wp-accent-hover` | `#DC3B42` | Hover state for primary live action |
| `--wp-ok` | `#2EA043` | Healthy low-latency / 200 OK / active worker status |
| `--wp-warn` | `#D29922` | Elevated latency / stall warning / POST indicator |
| `--wp-white` | `#FFFFFF` | High-contrast active text & video overlay icons |

## Typography
Self-hosted via `@fontsource/ibm-plex-sans` and `@fontsource/ibm-plex-mono` (full Turkish `ğ ü ş ı ö ç Ğ Ü Ş İ Ö Ç` support, strict MV3 CSP compliant).
- **UI Sans:** `'IBM Plex Sans', sans-serif` (weights 400, 500, 600, 700)
- **Data / Telemetry / URLs / Headers:** `'IBM Plex Mono', monospace` with `font-variant-numeric: tabular-nums`

### Type Ramp
- `24px` / `1.2` / `600`: Primary live-edge latency readout (`tabular-nums`)
- `16px` / `1.35` / `600`: Modal & section page titles
- `14px` / `1.45` / `500`: Active broadcast title, primary actions, form inputs
- `13px` / `1.45` / `400`: Panel body copy, menu items, table values
- `12px` / `1.4` / `500`: Toolbar buttons, tabs, badges, footer links (floor: 11px for dense mono table tags only)

## Radii & Elevation
- Structural containers / panels: `0px` (edge-to-edge split panes divided by `1px solid #262A32`)
- Controls, buttons, inputs, tabs: `6px`
- Popovers, dialogs, toast notifications: `8px`
- Elevation: single mechanism per element — either a `1px solid #262A32` border (panels/controls) OR a neutral dark shadow `0 8px 24px rgba(0, 0, 0, 0.45)` (floating popovers/dialogs). Never combine wide colored glow shadows with borders.

## Third-Party UI Libraries
- **Video Player Chrome:** `media-chrome` (`media-chrome/react`) wrapping `<video slot="media">` with matte studio dark variables (`--media-control-background`, `--media-primary-color`, `--media-range-track-color`).
- **Accessible UI Primitives:** Radix UI (`@radix-ui/react-*`) wrapped cleanly in shadcn/ui-style components (`src/components/ui/*`) using `cva` + `tailwind-merge`.
- **Telemetry Oscilloscope:** `uplot` canvas time-series chart tracking live-edge latency (seconds) and forward buffer (seconds) in real time.
- **Notifications:** `sonner` dark toaster positioned bottom-right.
- **Icons:** `@tabler/icons-react` exclusively (`stroke={1.75}`).
