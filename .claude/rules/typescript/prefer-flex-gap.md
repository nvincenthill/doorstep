# Prefer Flex Gap Over Margin for Spacing

Use a parent container with `flex`/`grid` and `gap-*` to space siblings. Do not add margin utilities to individual children to push them apart.

## Forbidden
```tsx
<div className="mr-4">Filter</div>
<div className="mr-4">Sort</div>
<div>Export</div>

<div style={{ marginRight: 8 }}>Prev</div>
<div style={{ marginLeft: 8 }}>Next</div>
```

## Required
```tsx
<div className="flex gap-4">
  <div>Filter</div>
  <div>Sort</div>
  <div>Export</div>
</div>

<div className="flex gap-2">
  <div>Prev</div>
  <div>Next</div>
</div>
```

## Why
- Spacing is a layout concern that belongs on the container, not the child
- `gap` works correctly with wrapping, direction changes, and responsive variants without per-child overrides
- Removes the need for "last child no margin" hacks

## When margin is appropriate
- Spacing between a component and its surrounding layout context (e.g. `mt-8` on a section)
- Internal padding within a component (`p-*`, `px-*`, `py-*`)
- One-off offsets that are genuinely not sibling spacing
