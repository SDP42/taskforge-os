# Add a `ByteSize` parameter type

CLI authors keep re-implementing "parse a human-friendly size" for options such as `--max-upload 10MB` or
`--cache 1.5GiB`. Add a built-in parameter type so they can write `type=click.ByteSize()`.

## Requirements

Add a new public class `click.ByteSize` (defined in `src/click/types.py` and exported from `click`) that is a
`ParamType` converting a value to an **`int` number of bytes**.

**Accepted input** (a string; surrounding whitespace is ignored):

- A non-negative number — an integer (`512`), a decimal (`2.3`) or a leading-dot decimal (`.5`) — optionally
  followed by spaces and a unit. A bare number, or the unit `B`, is a number of bytes.
- Decimal-looking units `K`/`KB`, `M`/`MB`, `G`/`GB`, `T`/`TB` are **powers of 1024, following the JEDEC convention many storage tools use (`1KB` = 1,024 bytes)**.
- IEC units `KiB`, `MiB`, `GiB`, `TiB` are always powers of 1024.
- Units are case-insensitive (`10kb` == `10KB`).
- Fractional results are **rounded down** to a whole byte, computed exactly (for example `2.3KB` must be
  `2355` bytes, not a floating-point approximation).
- If the value is already an `int`, it is returned unchanged (still subject to the bounds below). A `bool` is
  **not** a size: `True` is treated like any other malformed value (`True is not a valid size.`).

**Errors** — use the parameter type's normal failure mechanism (`self.fail(...)`, i.e. `click.BadParameter`),
with exactly these messages:

- Anything that does not match the format above (`"ten"`, `"-1KB"`, `"1..5MB"`, `"KB"`, `""`, `"1 2MB"`):
  `'<value>' is not a valid size.` (the value is shown with `repr`).
- A well-formed number with an unrecognised unit (`"5XB"`): `'XB' is not a known size unit.`

**Bounds** — `ByteSize(min=None, max=None)` accepts optional inclusive limits in bytes:

- below `min`: `<size> bytes is smaller than the minimum of <min> bytes.`
- above `max`: `<size> bytes is larger than the maximum of <max> bytes.`

**Introspection**

- `name` is `"byte size"`.
- `to_info_dict()` returns the base information plus `min` and `max`, e.g.
  `{"param_type": "ByteSize", "name": "byte size", "min": 1, "max": 5}`.

## Example

```python
@click.command()
@click.option("--limit", type=click.ByteSize(max=1024**3))
def cli(limit):
    click.echo(limit)
```

`cli --limit 1KiB` prints `1024`; `cli --limit huge` exits with status 2 and
`Error: Invalid value for '--limit': 'huge' is not a valid size.`

## Constraints

- Do not change the behaviour of any existing parameter type; all existing tests must keep passing.
- Do not add third-party dependencies.
