# Search Suggestions Layering Design

## Context

The search suggestion panel is absolutely positioned below the search field and currently has `z-index: 120`. Its parent `.shell-hero` has an entrance animation with a transform, creating a stacking context. The collection area and the rest of the workbench are later siblings, so the suggestion panel's local z-index cannot place it above the workbench.

## Goal

Keep visible search suggestions above the entire workbench, including collections, widgets, and the right sidebar, without changing their placement or interaction.

## Design

Give `.shell-hero` an explicit positioning context and a positive stacking level above the workbench. Keep the existing suggestion panel styling and local `z-index` unchanged. The top bar remains above both through its existing higher stacking level.

This is a CSS-only change in `tab/src/css/hero.css`. No DOM, JavaScript, or data-flow changes are needed.

## Alternatives considered

1. **Raise `.shell-hero` above the workbench (chosen):** fixes the parent stacking context at the layout boundary and preserves the existing popup implementation.
2. Lower the workbench: affects unrelated content and complicates layering with other overlays.
3. Move the suggestion panel to a top-level portal: requires structural and positioning changes disproportionate to this issue.

## Validation

- Confirm the visible suggestion panel paints above collections, widgets, and the right sidebar.
- Confirm the top bar and its dropdowns remain above the search area.
- Check desktop and narrow viewport layouts, including scrolling and suggestion selection.
