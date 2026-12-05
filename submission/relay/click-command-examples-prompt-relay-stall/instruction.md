> **Relay task, leg 2.** A previous agent finished 2 of 5 parts of this change and then ran out of time. Its unfinished work is already in the repository: the latest commit, tagged `relay-baton`, touches `src/click/core.py`.
> 2 of the 10 hidden checks for this feature already pass and must keep passing; 8 do not pass yet. Read the previous work, keep what is right, and finish the feature below.

# An "Examples" section in command help

Users learn CLIs from examples, but click help pages have nowhere structured to put them — authors cram them
into the epilog by hand. Let commands declare usage examples that click renders consistently.

## Requirements

- `click.Command` (and so `@click.command`, `@group.command`, `click.Group`) accepts a keyword argument
  `examples` — a sequence whose items are either a **string** (a command line *without* the program name) or a
  **`(description, command line)` tuple**. Store it as a list attribute `examples` (empty list by default).
- When a command has examples, its help page shows an **`Examples:`** section **after the options and before
  the epilog**, written through the help formatter (`formatter.section(...)`), so it is indented like the other
  sections:
  - a string example is one line: `$ ` followed by the full command path (`ctx.command_path`), a space, and the example;
  - a tuple example is the description on one line, then the command line (same format) indented one
    further level.
- Example lines are **never re-wrapped**, however long they are.
- With no examples there is no section and help is byte-for-byte unchanged.
- When a command has examples, `Command.to_info_dict()` includes `"examples"` (strings as-is, tuples as two-item
  lists); without examples the dictionary is unchanged.

## Example

```python
@cli.command(examples=["--env staging", ("Roll back the last release:", "--rollback --env prod")])
```

For a program named `tool`, `tool deploy --help` contains:

```
Examples:
  $ tool deploy --env staging
  Roll back the last release:
    $ tool deploy --rollback --env prod
```

## Constraints

Add the rendering as its own `Command.format_examples(ctx, formatter)` method, called from `format_help`, so
subclasses can customise it. All existing tests must keep passing.
