> **Relay task, leg 2.** A previous agent crashed into click's existing tests; Code Blue removed the damaging change and kept the rest. Its unfinished work is already in the repository: the latest commit, tagged `relay-baton`, touches `src/click/core.py`.
> 4 of the 12 hidden checks for this feature already pass and must keep passing; 8 do not pass yet. Read the previous work, keep what is right, and finish the feature below.

# Custom separator for multi-value environment variables

An option that takes several values (`multiple=True` or `nargs > 1`) can read them from an environment
variable, but click always splits that value with the parameter type's own rule: on whitespace for most
types, on `os.pathsep` for paths. Values that contain spaces (`APP_TAGS="dark red,light blue"`) cannot be
passed. Let an option choose the separator.

## Requirements

- `click.Option` (and therefore `@click.option`) accepts a new keyword argument
  `envvar_separator: str | None = None`, stored as the attribute `envvar_separator`.
- When it is set, a value read from an environment variable (the option's `envvar`, or the automatic
  `auto_envvar_prefix` name) is split with `str.split(envvar_separator)` **instead of** the type's own
  splitting. When it is `None`, behaviour is exactly as before.
- Each item is **stripped of surrounding whitespace**, and items that are empty after stripping are **dropped** (`" red , ,green ,,"` → `["red", "green"]`).
- The items are then processed as before: `multiple=True` with `nargs > 1` batches them into tuples of
  `nargs`, and the type converts each item.
- Values given on the command line are never split.
- Invalid configurations fail when the option is created:
  - an empty string: `ValueError` with the message `'envvar_separator' cannot be an empty string.`
  - an option that takes a single value (a flag, a counter, or `nargs == 1` without `multiple`):
    `TypeError` with the message
    `'envvar_separator' is only valid for options that take several values ('multiple' or 'nargs' > 1).`
- When set, `Option.to_info_dict()` includes `"envvar_separator"`. When not set, the dictionary is exactly as
  before (no new key).

## Example

```python
@click.command()
@click.option("--tag", "tags", multiple=True, envvar="APP_TAGS", envvar_separator=",")
def cli(tags): ...
```

`APP_TAGS="dark red,light blue" cli` → `tags == ("dark red", "light blue")`.

## Constraints

Do not change how values from the command line, defaults or `default_map` are handled; all existing tests
must keep passing.
