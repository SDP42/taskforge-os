> **Relay task, leg 2.** A previous agent finished 3 of 7 parts of this change and then ran out of time. Its unfinished work is already in the repository: the latest commit, tagged `relay-baton`, touches `src/click/core.py`.
> 5 of the 16 hidden checks for this feature already pass and must keep passing; 11 do not pass yet. Read the previous work, keep what is right, and finish the feature below.

# Command aliases

Large command-line tools give their most used subcommands short names — `git co`, `kubectl get po`. In click
today an author has to subclass `Group` and override `get_command` to get that. Add first-class aliases.

## Requirements

- `click.Command` (and therefore `@click.command`, `@group.command` and `click.Group`) accepts a new keyword
  argument `aliases: Sequence[str] | str | None = None`. A single string means one alias. Store it on the
  command as a **tuple** attribute `aliases` (an empty tuple when not given).
- A `Group` resolves a subcommand name that is not registered by looking it up among the aliases of its
  commands (`Group.get_command` returns that command). This works in chained groups too.
- Alias matching **ignores case**: `tool DEP` and `tool D` run `deploy` too. Clash detection uses the same rule, so an alias `D` clashes with an existing alias `d`. Command **names** stay case-sensitive (`tool DEPLOY` is still an unknown command).
- After resolution the command behaves as if it had been called by its **registered name**:
  `ctx.invoked_subcommand` and the sub-context's `info_name` are the registered name, so `tool d --help`
  prints `Usage: tool deploy [OPTIONS]`.
- In the group's help, the "Commands" section lists each command once, with its aliases after the name:
  `deploy (d, dep)` (comma-separated, in declaration order). Commands without aliases look exactly as
  before. Aliases are not listed as separate commands, and `Group.list_commands` is unchanged.
- `Group.add_command` (used by `@group.command`) rejects ambiguous registrations with `ValueError`, leaving
  the group unchanged:
  - an alias equal to the name or an alias of another command in the group:
    `Alias '<alias>' of command '<name>' is already used by command '<other name>'.`
  - a command name equal to an alias of another command:
    `Command name '<name>' is already an alias of command '<other name>'.`
  Registering a command under a name that is already registered still replaces that command (and its
  aliases), as before.
- When aliases are set, `Command.to_info_dict()` includes `"aliases"` as a list. When they are not, the
  dictionary is exactly as before (no new key).

## Example

```python
@click.group()
def tool(): ...

@tool.command(aliases=["d", "dep"])
def deploy():
    """Deploy the application."""
```

`tool d` and `tool dep` run `deploy`; `tool --help` shows `deploy (d, dep)  Deploy the application.`

## Constraints

Do not change how commands are resolved otherwise; all existing tests must keep passing.
