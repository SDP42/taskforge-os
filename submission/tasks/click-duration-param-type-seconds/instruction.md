# Add a `Duration` parameter type

Options such as `--timeout 1h30m` or `--retry-after 45s` are common, but every CLI parses them differently.
Add a built-in parameter type so authors can write `type=click.Duration()` and receive a `datetime.timedelta`.

## Requirements

Add a public class `click.Duration` (defined in `src/click/types.py`, exported from `click`) — a `ParamType`
whose converted value is a **`datetime.timedelta`**.

**Accepted input** (case-insensitive; surrounding whitespace ignored):

- One or more `<number><unit>` parts, optionally separated by spaces: `45s`, `1h30m`, `1h 30m`,
  `2 days 3 hours`, `1.5h`, `.5m`. Numbers are non-negative integers or decimals.
- Units: seconds (`s`, `sec`, `secs`, `second`, `seconds`), minutes (`m`, `min`, `mins`, `minute`, `minutes`), hours (`h`, `hr`, `hrs`, `hour`, `hours`), days (`d`, `day`, `days`) and weeks (`w`, `week`, `weeks`). **No other units are accepted.**
- A **bare number with no unit is a number of seconds** (`"90"` → 90 seconds).
- Each unit may appear **at most once**, counting aliases together (`1h 2hours` is an error).
- A value that is already a `timedelta` is returned unchanged (still subject to the bounds).
- Use exact decimal arithmetic for fractional parts (`1.5h` is exactly 90 minutes).

**Errors** — via the type's normal failure mechanism (`click.BadParameter`), with exactly these messages:

- malformed value or unknown unit (`"soon"`, `"-5m"`, `"1h-30m"`, `""`, `"h"`, `"5 parsecs"`):
  `'<value>' is not a valid duration.`
- repeated unit: `'<value>' uses the unit '<unit as written>' more than once.` — for `"1h 2hours"` the
  message names `'hours'` (the second, repeated occurrence).

**Bounds** — `Duration(min=None, max=None)` takes optional inclusive `timedelta` limits. Messages use
`str(timedelta)`:

- `<value> is shorter than the minimum of <min>.` (e.g. `0:00:05 is shorter than the minimum of 0:00:10.`)
- `<value> is longer than the maximum of <max>.`

**Introspection**: `name` is `"duration"`; `to_info_dict()` adds `min` and `max` to the base information.

## Example

```python
@click.command()
@click.option("--timeout", type=click.Duration(), default="30s")
def cli(timeout):
    click.echo(int(timeout.total_seconds()))
```

`cli` prints `30`, `cli --timeout 2m` prints `120`, and `cli --timeout later` exits with status 2 and
`Error: Invalid value for '--timeout': 'later' is not a valid duration.`

## Constraints

Existing parameter types and all existing tests must keep working. No new dependencies.
