# Honour the `NO_COLOR` convention

[no-color.org](https://no-color.org) asks command-line programs to stop emitting ANSI colour when the
`NO_COLOR` environment variable is set. click programs currently ignore it, so users who set it still get
coloured output from `click.echo` / `click.secho`.

## Requirements

- When `NO_COLOR` is set to a **non-empty** value (any value, including `0`), click strips ANSI styles from
  what `click.echo` and `click.secho` write, even on a terminal. An unset or empty `NO_COLOR` changes nothing.
- Explicit choices still win. Whether output is coloured is decided in this order (first match wins):
  1. an explicit `color=` argument (`echo(..., color=True)`), 2. the context's `color` setting (`context_settings={'color': ...}`) when it is not `None`, 3. `NO_COLOR`, 4. click's existing automatic behaviour.
- `FORCE_COLOR` and other colour variables are **not** part of this change: they must have no effect.
- The environment is read each time output is written (not cached at import time).
- `click.style` itself is unchanged: it still returns the styled string; only the output functions decide
  whether to strip it.
- The decision belongs in click's colour-default resolution (`click.globals.resolve_color_default`), which
  `echo`, `echo_via_pager`, `progressbar` and `prompt` already share.

## Example

```console
$ NO_COLOR=1 mytool status     # styled output from click.secho(...) is printed without colour
```

## Constraints

Do not change any other output behaviour; all existing tests must keep passing.
