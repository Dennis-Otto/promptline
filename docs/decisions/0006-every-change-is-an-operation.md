# Every change of a document is an operation

- Status: accepted
- Date: 2026-11-30

## Context

A change comes from a tool by hand, from the agent of the chat or from another client. Each has to be undone the same way, and an agent's change should be shown before it is taken when the user wants that.

## Options

1. Each tool changes the document directly, and undo keeps copies of the whole document.
2. Every change is an operation, a value that says what changes, which the document applies and can invert.

## Decision

Option 2. The document changes only by operations, such as adding a shape, moving an object, setting a property or changing a layer, each with its inverse and its author. A step of the user or a call of a tool is one transaction of operations, which undo and redo take as one. The proposal mode applies the operations of an agent to a copy, shows the copy before and after, and applies them to the document only when the user takes them.

## Consequences

Undo, redo, the proposal mode and the history of who changed what come from one mechanism, and each operation is tested with its inverse, also by property tests. A new kind of change needs a new operation first; a tool can't shortcut it.
