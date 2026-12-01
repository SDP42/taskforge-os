# Mutually exclusive options: `conflicts_with`

Commands often offer alternative modes — `--json` *or* `--csv`, `--quiet` *or* `--verbose` — and today every
author hand-writes the check. Let an option declare which other parameters it cannot be combined with.

## Requirements

- `click.Option` (and therefore `@click.option`) accepts a new keyword argument
  `conflicts_with: Sequence[str] | str | None = None` — **parameter names** (the Python names, e.g. `"as_csv"`,
  not `"--csv"`). A single string means one name. Store it on the option as a **tuple** attribute
  `conflicts_with` (empty tuple when not given).
- When this option **and** any listed parameter were both given **on the command line**, invocation fails with a
  usage error (exit status 2) whose message is exactly:
  `Option '<this option's first flag>' cannot be used together with '<other parameter's first flag>'.`
- Only values given on the command line count: defaults and values from environment variables never conflict.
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

`cli --csv --json` → `Error: Option '--json' cannot be used together with '--csv'.` (exit status 2), while
`cli --json` with `APP_FORMAT=yaml` in the environment runs normally.

## Constraints

Do not change how options are parsed otherwise; all existing tests must keep passing.
