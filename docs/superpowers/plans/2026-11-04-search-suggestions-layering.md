# Search Suggestions Layering Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep search suggestions visible above the full workbench without changing the existing popup behavior.

**Architecture:** Raise the `.shell-hero` stacking context above its later `.shell-workbench` sibling. Keep the suggestion panel's positioning and local z-index intact; the top bar remains higher.

**Tech Stack:** CSS, Chrome extension new-tab page, manual browser validation.

---

## File map

- Modify `tab/src/css/hero.css`: set an explicit positive stacking level on the positioned `.shell-hero` parent.
- Do not modify `tab/src/css/search.css`: its absolute positioning, visibility rules, and `z-index: 120` remain unchanged.
- No automated test files: this repository has no test framework or build system. Validate the visual stacking in the extension and run Git whitespace checks.

### Task 1: Raise the search area above the workbench

**Files:**
- Modify: `tab/src/css/hero.css`

- [ ] **Step 1: Reproduce the current layering issue**

Load the unpacked extension in Chrome, open a new tab, focus the search field, and type a keyword that displays suggestions. Confirm that the suggestion panel is painted below the collection/workbench content. If suggestions require network access, use a keyword that produces results while the extension service worker is active.

- [ ] **Step 2: Raise the Hero stacking context**

In the existing `.shell-hero` rule, keep its current `position: relative` and set `z-index: 100`. This places the Hero above the sidebar header (`z-index: 99`) while keeping it below the top bar (`z-index: 500`):

```css
.shell-hero {
  min-height: var(--hero-h, 7.75rem);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.65rem;
  padding: 1.15rem 1.25rem 0.6rem;
  position: relative;
  z-index: 100;
}
```

Do not change the suggestion panel's existing `z-index: 120` or the top bar's higher layer.

- [ ] **Step 3: Verify suggestions overlay the full workbench**

Reload the extension, open a new tab, and display search suggestions while collections, widgets, and the right sidebar are visible. Confirm the panel appears above all of them and remains clickable for selecting a suggestion.

- [ ] **Step 4: Check narrow viewport and top bar behavior**

Use Chrome DevTools responsive mode at a viewport below 900px and repeat the suggestion check while scrolling. Confirm the panel remains above workbench content, and verify the top bar and its dropdown remain above the search area.

- [ ] **Step 5: Check the patch for whitespace errors**

Run:

```text
git diff --check
```

Expected: no output and exit code 0.

## Self-review

- **Spec coverage:** The single CSS change raises the whole Hero above the workbench; existing popup position, appearance, and interaction are preserved. Desktop, narrow viewport, and top-bar stacking are covered by manual checks.
- **Placeholder scan:** No TODOs, TBDs, or unspecified implementation details.
- **Type consistency:** Not applicable; this change is CSS-only.
