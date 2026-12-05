> **Relay task, leg 2.** A previous agent crashed into click's existing tests; Code Blue removed the damaging change and kept the rest. Its unfinished work is already in the repository: the latest commit, tagged `relay-baton`, touches `src/click/core.py`.
> 6 of the 13 hidden checks for this feature already pass and must keep passing; 7 do not pass yet. Read the previous work, keep what is right, and finish the feature below.

# Mutually exclusive options: `conflicts_with`

Commands often offer alternative modes — `--json` *or* `--csv`, `--quiet` *or* `--verbose` — and today every
author hand-writes the check. Let an option declare which other parameters it cannot be combined with.

## Requirements

- `click.Option` (and therefore `@click.option`) accepts a new keyword argument
  `conflicts_with: Sequence[str] | str | None = None` — **parameter names** (the Python names, e.g. `"as_csv"`,
  not `"--csv"`). A single string means one name. Store it on the option as a **tuple** attribute
  `conflicts_with` (empty tuple when not given).
- When this option **and** any listed parameter were both given, invocation fails with a usage error (exit
  status 2) whose message is exactly:
  `Option '<this option's first flag>' cannot be used together with '<other parameter's first declared name>'.`
  (for an option its first flag such as `--csv`, for an argument its name such as `path`). The error always
  names the option that declares `conflicts_with`, whatever order the user typed them in.
- Values given **on the command line** and values read from **environment variables** (an option's `envvar`, or the automatic `auto_envvar_prefix` name) both count as given; an empty environment variable does not. Defaults never count.
- If several listed parameters were given, report the first one in `conflicts_with` order.
- Names in `conflicts_with` that are not parameters of the command are ignored.
- Each option alone keeps working exactly as before.
- When `conflicts_with` is set, `Option.to_info_dict()` includes `"conflicts_with"` as a list. When it is not set,
  the dictionary is exactly as before (no new key), so existing documentation tools keep working.

## Example

```python
@click.command()
@click.option("--json", "as_json", is_flag=True, conflicts_with=["as_csv", "fmt"])
@click.option("--csv", "as_csv", is_flag=True)
@click.option("--format", "fmt", default="text", envvar="APP_FORMAT")
def cli(as_json, as_csv, fmt): ...
```

`cli --csv --json` → `Error: Option '--json' cannot be used together with '--csv'.` (exit status 2).
`cli --json` with `APP_FORMAT=yaml` in the environment also fails, naming `'--format'`.

## Constraints

Do not change how options are parsed otherwise; all existing tests must keep passing.
