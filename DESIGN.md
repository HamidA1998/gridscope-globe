---
name: GridScope Globe
description: A high-depth 3D geospatial operations console for public electricity, satellite, weather, and lawful public camera intelligence.
colors:
  background: "#080D12"
  backgroundAlt: "#0D151B"
  surface: "#121A20"
  surfaceRaised: "#18232B"
  text: "#EDF6F8"
  textMuted: "#9DB2BA"
  border: "#263943"
  primary: "#45D7FF"
  primarySoft: "#103E4B"
  energy: "#FFB94A"
  success: "#5AF29D"
  warning: "#FFD166"
  danger: "#FF6B6B"
  satellite: "#9A7BFF"
  impact: "#FF6B6B"
  orbit: "#9A7BFF"
  terrain: "#5AF29D"
typography:
  family: "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
  mono: "JetBrains Mono, SFMono-Regular, Consolas, Liberation Mono, monospace"
  scale:
    title: "24px"
    section: "15px"
    body: "13px"
    label: "11px"
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button:
    backgroundColor: "{colors.surfaceRaised}"
    textColor: "{colors.text}"
    rounded: "{rounded.md}"
    padding: "0 {spacing.md}"
    height: "38px"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.lg}"
    padding: "{spacing.lg}"
  statusDot:
    backgroundColor: "{colors.success}"
    rounded: "999px"
    size: "9px"
---

## Overview

GridScope should feel like a professional geospatial command surface: calm, technical, and powerful. The first screen is the product itself: a high-depth 3D globe with data controls, source status, satellite feed previews, live weather forecast, public impact layers, orbital relay traces, dense open/procedural city fabric, and inspection panels. It should never become a marketing page or a decorative mockup.

## Colors

Use a dark neutral base with multiple semantic accents. Cyan is navigation, weather, and spatial targeting; amber is electricity demand; purple is satellite imagery and orbital paths; green is online/public source status and terrain/model health; and red is unavailable, restricted, or high-severity impact.

Avoid a one-note blue dashboard. Panels should sit over the globe with enough transparency to preserve spatial context while keeping text contrast high.

## Typography

Use compact, readable system UI typography. Titles are controlled, not heroic. Labels and data values should feel like instrumentation: uppercase labels, tabular numbers, and generous line height for scanability.

## Layout

The globe is the dominant full-bleed canvas. Controls are arranged as an icon rail on the left, source/weather/satellite-feed inspectors on the right, and a bottom data/timeline band. Panels must not nest inside other panels. Keep fixed tool targets at least 44px where practical. Search, zoom, detail mode, layer toggles, and timeline controls must remain operable on narrow in-app browser widths, not only wide desktop.

## Elevation & Depth

Depth comes from high-resolution Earth textures, night-light overlays, atmosphere, cloud drift, terrain relief, dense extruded city-block proxies, street traces, building light points, impact scars, orbital relay beams, transparent panels, subtle borders, bloom on data elements, and directional globe lighting. Avoid heavy shadows, decorative glow blobs, and floating card stacks. Hotspots, callouts, impact rings, building lights, and orbit lines may glow because they encode data.

## Shapes

Use 4-8px radii. Buttons and panels stay crisp and operational. Spherical markers, source dots, and map pins may be circular because they encode state or geography.

## Components

Primary components are the 3D globe canvas, icon rail, source rows, 3D model telemetry, public impact zone rows, orbital relay rows, live weather forecast card, hourly forecast strip, seven-day forecast rows, satellite feed preview, layer toggles, timeline scrubber, city load list, map callouts, zoom stack, and public-camera drawer. Every control needs selected, hover, focus, and disabled states.

## Do's and Don'ts

Do show legal/public-source state clearly. Do give each layer a distinct color and icon. Do use 3D labels only for short names, numbers, and statuses; detailed explanation belongs in panels. Do connect to public NASA/NOAA/Open-Meteo source endpoints where practical. Do make the app useful even when live APIs are offline by showing cached/demo status. Do describe the high-detail city layer as open/procedural or public-signal-driven unless actual licensed building geometry is connected.

Don't imply access to private CCTV, protected satellites, paid orbital tasking, continuous global video, or Google-owned systems. Don't bury the globe inside a decorative frame. Don't use vague copy such as "AI powered" unless a real workflow exists.
