"""Feature blueprints for pallets/click.

A blueprint is a reusable feature GENERATOR, not a hand-written task: given the analysed repository and a seeded
variant, it produces (1) the source edits of a reference implementation, anchored on the repository's real code,
(2) the hidden feature tests, and (3) the instruction.md an AI coding system sees — all from the same parameters, so
the brief, the reference and the tests always agree. Variants change the rules (units, bases, defaults, cut-offs), not
just wording. Each blueprint also declares the public symbols it introduces, which the pipeline greps for in upstream
`main` to prove the feature does not already exist.

Families (each touches a different part of click and a different kind of behaviour):
  new-param-type (ByteSize, Duration) · changed-error-behaviour (Choice suggestions) · option-interaction (conflicts)
  · help-output (Examples section) · interactive-input (prompt attempt limit) · command-dispatch (command aliases)
  · environment-behaviour (NO_COLOR) · configuration-sources (envvar separator) · shell-completion (deprecated items)
  · exit-status (opt-in exit status for Ctrl+C)
"""
from __future__ import annotations

import random
import textwrap
from dataclasses import dataclass, field
from pathlib import Path

from .edits import AnchorError, class_exists, insert_after, insert_before, insert_method_before, replace_in_region, replace_once


@dataclass
class Feature:
    slug: str
    family: str
    title: str
    summary: str
    files: dict[str, str]                 # path → full new content (reference implementation)
    instruction: str
    test_name: str                        # tests/<name>.py
    test_source: str
    behaviours: list[str]
    api: list[str]
    params: dict = field(default_factory=dict)
    difficulty: str = "medium"


def _read(repo: Path, rel: str) -> str:
    return (repo / rel).read_text()


def _dedent(s: str) -> str:
    return textwrap.dedent(s).lstrip("\n")


# =====================================================================================================================
class ByteSize:
    slug, family = "bytesize-param-type", "new-param-type"
    symbols = [r"class ByteSize\b", r"\bByteSize\b"]

    def variants(self):
        return [{"base": 1000, "label": "decimal (SI)"}, {"base": 1024, "label": "binary (JEDEC)"}]

    def build(self, repo: Path, p: dict) -> Feature:
        base = p["base"]
        types_py, init_py = _read(repo, "src/click/types.py"), _read(repo, "src/click/__init__.py")
        if class_exists(types_py, "ByteSize"):
            raise AnchorError("ByteSize already exists")
        code = _dedent(r'''
            _BYTE_UNITS = {
                "": 1,
                "b": 1,
                "k": __B__,
                "kb": __B__,
                "m": __B__**2,
                "mb": __B__**2,
                "g": __B__**3,
                "gb": __B__**3,
                "t": __B__**4,
                "tb": __B__**4,
                "kib": 1024,
                "mib": 1024**2,
                "gib": 1024**3,
                "tib": 1024**4,
            }


            class ByteSize(ParamType[int]):
                """Parse a human-readable size such as ``"512"``, ``"10KB"``, ``"1.5MiB"``
                or ``"2 g"`` into a whole number of bytes.

                ``K``/``KB``, ``M``/``MB``, ``G``/``GB`` and ``T``/``TB`` are powers of
                __B__. ``KiB``, ``MiB``, ``GiB`` and ``TiB`` are always powers of 1024.
                Units are case-insensitive and may be separated from the number by
                spaces. A bare number, or the unit ``B``, is a byte count. Fractional
                results are rounded down to a whole byte.

                :param min: Smallest accepted size in bytes, inclusive.
                :param max: Largest accepted size in bytes, inclusive.

                .. versionadded:: 8.6
                """

                name = "byte size"

                def __init__(self, min: int | None = None, max: int | None = None) -> None:
                    self.min = min
                    self.max = max

                def to_info_dict(self) -> dict[str, t.Any]:
                    info_dict: dict[str, t.Any] = dict(super().to_info_dict())
                    info_dict.update(min=self.min, max=self.max)
                    return info_dict

                def convert(
                    self, value: t.Any, param: Parameter | None, ctx: Context | None
                ) -> int:
                    if isinstance(value, int) and not isinstance(value, bool):
                        size = value
                    else:
                        import re
                        from decimal import Decimal

                        match = re.fullmatch(
                            r"\s*(\d+(?:\.\d+)?|\.\d+)\s*([A-Za-z]*)\s*", str(value)
                        )

                        if match is None:
                            self.fail(
                                _("{value!r} is not a valid size.").format(value=value),
                                param,
                                ctx,
                            )

                        number, unit = match.groups()
                        factor = _BYTE_UNITS.get(unit.lower())

                        if factor is None:
                            self.fail(
                                _("{unit!r} is not a known size unit.").format(unit=unit),
                                param,
                                ctx,
                            )

                        size = int(Decimal(number) * factor)

                    if self.min is not None and size < self.min:
                        self.fail(
                            _("{size} bytes is smaller than the minimum of {min} bytes.").format(
                                size=size, min=self.min
                            ),
                            param,
                            ctx,
                        )

                    if self.max is not None and size > self.max:
                        self.fail(
                            _("{size} bytes is larger than the maximum of {max} bytes.").format(
                                size=size, max=self.max
                            ),
                            param,
                            ctx,
                        )

                    return size

                def __repr__(self) -> str:
                    return "BYTESIZE"


        ''').replace("__B__", str(base))
        types_new = insert_before(types_py, "class FileInfoDict(ParamTypeInfoDict):", code, "types.py")
        init_new = insert_after(init_py, "from .types import BOOL as BOOL\n", "from .types import ByteSize as ByteSize\n", "__init__.py")
        tests = _dedent(r'''
            from decimal import Decimal
            import re

            import pytest

            import click
            from click.testing import CliRunner

            B = __B__


            @pytest.mark.parametrize(
                ("raw", "expected"),
                [
                    ("512", 512),
                    ("0", 0),
                    ("12B", 12),
                    ("10KB", 10 * B),
                    ("10kb", 10 * B),
                    ("10 K", 10 * B),
                    (" 2 g ", 2 * B**3),
                    ("3TB", 3 * B**4),
                    ("1.5MiB", 1572864),
                    ("1TiB", 1024**4),
                    ("2.3KB", int(Decimal("2.3") * B)),
                    (".5GiB", 512 * 1024**2),
                ],
            )
            def test_parses_sizes(raw, expected):
                assert click.ByteSize().convert(raw, None, None) == expected


            def test_ints_pass_through():
                assert click.ByteSize().convert(4096, None, None) == 4096


            def test_bools_are_not_sizes():
                with pytest.raises(click.BadParameter, match=re.escape("True is not a valid size.")):
                    click.ByteSize().convert(True, None, None)


            @pytest.mark.parametrize("raw", ["ten", "-1KB", "1..5MB", "KB", "", "1 2MB"])
            def test_rejects_malformed_sizes(raw):
                with pytest.raises(click.BadParameter, match=re.escape(f"{raw!r} is not a valid size.")):
                    click.ByteSize().convert(raw, None, None)


            def test_rejects_unknown_units():
                with pytest.raises(click.BadParameter, match=re.escape("'XB' is not a known size unit.")):
                    click.ByteSize().convert("5XB", None, None)


            def test_bounds_are_inclusive():
                size = click.ByteSize(min=10, max=B)
                assert size.convert("1KB", None, None) == B
                assert size.convert("10", None, None) == 10
                with pytest.raises(click.BadParameter, match=re.escape(f"{2 * B} bytes is larger than the maximum of {B} bytes.")):
                    size.convert("2KB", None, None)
                with pytest.raises(click.BadParameter, match=re.escape("9 bytes is smaller than the minimum of 10 bytes.")):
                    size.convert("9", None, None)


            def test_command_line_integration():
                @click.command()
                @click.option("--limit", type=click.ByteSize(max=1024**3))
                def cli(limit):
                    click.echo(repr(limit))

                ok = CliRunner().invoke(cli, ["--limit", "1KiB"])
                assert ok.exit_code == 0 and ok.output.strip() == "1024"
                bad = CliRunner().invoke(cli, ["--limit", "huge"])
                assert bad.exit_code == 2
                assert "Invalid value for '--limit': 'huge' is not a valid size." in bad.output


            def test_info_dict_and_export():
                assert click.ByteSize(min=1, max=5).to_info_dict() == {
                    "param_type": "ByteSize", "name": "byte size", "min": 1, "max": 5,
                }
                from click import ByteSize
                from click.types import ByteSize as Same
                assert ByteSize is Same
        ''').replace("__B__", str(base))
        unit_rule = ("powers of 1000 (`1KB` = 1,000 bytes)" if base == 1000 else
                     "powers of 1024, following the JEDEC convention many storage tools use (`1KB` = 1,024 bytes)")
        instruction = _dedent(f'''
            # Add a `ByteSize` parameter type

            CLI authors keep re-implementing "parse a human-friendly size" for options such as `--max-upload 10MB` or
            `--cache 1.5GiB`. Add a built-in parameter type so they can write `type=click.ByteSize()`.

            ## Requirements

            Add a new public class `click.ByteSize` (defined in `src/click/types.py` and exported from `click`) that is a
            `ParamType` converting a value to an **`int` number of bytes**.

            **Accepted input** (a string; surrounding whitespace is ignored):

            - A non-negative number — an integer (`512`), a decimal (`2.3`) or a leading-dot decimal (`.5`) — optionally
              followed by spaces and a unit. A bare number, or the unit `B`, is a number of bytes.
            - Decimal-looking units `K`/`KB`, `M`/`MB`, `G`/`GB`, `T`/`TB` are **{unit_rule}**.
            - IEC units `KiB`, `MiB`, `GiB`, `TiB` are always powers of 1024.
            - Units are case-insensitive (`10kb` == `10KB`).
            - Fractional results are **rounded down** to a whole byte, computed exactly (for example `2.3KB` must be
              `{int(2.3 * base) if base == 1000 else 2355}` bytes, not a floating-point approximation).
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
              `{{"param_type": "ByteSize", "name": "byte size", "min": 1, "max": 5}}`.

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
        ''')
        return Feature(self.slug + f"-{base}", self.family, f"ByteSize parameter type ({p['label']} units)",
                       "New ParamType that parses human-readable sizes into bytes", {"src/click/types.py": types_new, "src/click/__init__.py": init_new},
                       instruction, f"test_tf_bytesize_{base}", tests,
                       ["unit parsing", f"KB = {base} bytes", "exact decimal rounding", "inclusive bounds", "public export"],
                       ["click.ByteSize(min=None, max=None)"], p, "medium")


# =====================================================================================================================
class Duration:
    slug, family = "duration-param-type", "new-param-type"
    symbols = [r"class Duration\b", r"\bDuration\("]

    def variants(self):
        return [{"bare": "seconds", "weeks": True}, {"bare": "minutes", "weeks": False}]

    def build(self, repo: Path, p: dict) -> Feature:
        types_py, init_py = _read(repo, "src/click/types.py"), _read(repo, "src/click/__init__.py")
        if class_exists(types_py, "Duration"):
            raise AnchorError("Duration already exists")
        bare = 1 if p["bare"] == "seconds" else 60
        weeks = '    "w": ("w", 604800),\n    "week": ("w", 604800),\n    "weeks": ("w", 604800),\n' if p["weeks"] else ""
        code = _dedent(r'''
            _DURATION_UNITS = {
                "s": ("s", 1),
                "sec": ("s", 1),
                "secs": ("s", 1),
                "second": ("s", 1),
                "seconds": ("s", 1),
                "m": ("m", 60),
                "min": ("m", 60),
                "mins": ("m", 60),
                "minute": ("m", 60),
                "minutes": ("m", 60),
                "h": ("h", 3600),
                "hr": ("h", 3600),
                "hrs": ("h", 3600),
                "hour": ("h", 3600),
                "hours": ("h", 3600),
                "d": ("d", 86400),
                "day": ("d", 86400),
                "days": ("d", 86400),
            __WEEKS__}


            class Duration(ParamType[timedelta]):
                """Parse a duration such as ``"90s"``, ``"1h30m"``, ``"1h 30m"`` or ``"1.5h"``
                into a :class:`datetime.timedelta`.

                A value is one or more ``<number><unit>`` parts, optionally separated
                by spaces. Each unit may be used at most once. A bare number is a
                number of __BARE__.

                :param min: Shortest accepted duration, inclusive.
                :param max: Longest accepted duration, inclusive.

                .. versionadded:: 8.6
                """

                name = "duration"

                def __init__(
                    self, min: timedelta | None = None, max: timedelta | None = None
                ) -> None:
                    self.min = min
                    self.max = max

                def to_info_dict(self) -> dict[str, t.Any]:
                    info_dict: dict[str, t.Any] = dict(super().to_info_dict())
                    info_dict.update(min=self.min, max=self.max)
                    return info_dict

                def convert(
                    self, value: t.Any, param: Parameter | None, ctx: Context | None
                ) -> timedelta:
                    if isinstance(value, timedelta):
                        result = value
                    else:
                        import re
                        from decimal import Decimal

                        text = str(value).strip().lower()
                        number = r"(?:\d+(?:\.\d+)?|\.\d+)"

                        if re.fullmatch(number, text):
                            seconds = Decimal(text) * __BARE_FACTOR__
                        elif re.fullmatch(rf"(?:{number}\s*[a-z]+\s*)+", text):
                            seconds = Decimal(0)
                            seen: set[str] = set()

                            for amount, unit in re.findall(rf"({number})\s*([a-z]+)", text):
                                known = _DURATION_UNITS.get(unit)

                                if known is None:
                                    self.fail(
                                        _("{value!r} is not a valid duration.").format(value=value),
                                        param,
                                        ctx,
                                    )

                                if known[0] in seen:
                                    self.fail(
                                        _(
                                            "{value!r} uses the unit {unit!r} more than once."
                                        ).format(value=value, unit=unit),
                                        param,
                                        ctx,
                                    )

                                seen.add(known[0])
                                seconds += Decimal(amount) * known[1]
                        else:
                            self.fail(
                                _("{value!r} is not a valid duration.").format(value=value),
                                param,
                                ctx,
                            )

                        result = timedelta(seconds=float(seconds))

                    if self.min is not None and result < self.min:
                        self.fail(
                            _("{value} is shorter than the minimum of {min}.").format(
                                value=result, min=self.min
                            ),
                            param,
                            ctx,
                        )

                    if self.max is not None and result > self.max:
                        self.fail(
                            _("{value} is longer than the maximum of {max}.").format(
                                value=result, max=self.max
                            ),
                            param,
                            ctx,
                        )

                    return result

                def __repr__(self) -> str:
                    return "DURATION"


        ''').replace("__WEEKS__", weeks).replace("__BARE__", p["bare"]).replace("__BARE_FACTOR__", str(bare))
        types_new = replace_once(types_py, "from datetime import datetime\n", "from datetime import datetime\nfrom datetime import timedelta\n", "types.py")
        types_new = insert_before(types_new, "class FileInfoDict(ParamTypeInfoDict):", code, "types.py")
        init_new = insert_after(init_py, "from .types import DateTime as DateTime\n", "from .types import Duration as Duration\n", "__init__.py")
        bare_case = '("90", timedelta(seconds=90))' if bare == 1 else '("90", timedelta(minutes=90))'
        week_case = ('    ("2w 1d", timedelta(days=15)),\n' if p["weeks"] else '')
        week_reject = '' if p["weeks"] else '"1w", '
        tests = _dedent(r'''
            from datetime import timedelta
            import re

            import pytest

            import click
            from click.testing import CliRunner


            @pytest.mark.parametrize(
                ("raw", "expected"),
                [
                    __BARE_CASE__,
                    ("45s", timedelta(seconds=45)),
                    ("1h30m", timedelta(hours=1, minutes=30)),
                    ("1h 30m", timedelta(hours=1, minutes=30)),
                    ("1.5h", timedelta(minutes=90)),
                    ("2 days 3 hours", timedelta(days=2, hours=3)),
                    ("10MIN", timedelta(minutes=10)),
                    ("0s", timedelta(0)),
                    (".5m", timedelta(seconds=30)),
            __WEEK_CASE__    ],
            )
            def test_parses_durations(raw, expected):
                assert click.Duration().convert(raw, None, None) == expected


            def test_timedelta_passes_through():
                assert click.Duration().convert(timedelta(hours=2), None, None) == timedelta(hours=2)


            @pytest.mark.parametrize("raw", ["soon", "-5m", "1h-30m", "", "h", __WEEK_REJECT__"5 parsecs"])
            def test_rejects_invalid_values(raw):
                with pytest.raises(click.BadParameter, match=re.escape(f"{raw!r} is not a valid duration.")):
                    click.Duration().convert(raw, None, None)


            def test_rejects_repeated_units():
                with pytest.raises(click.BadParameter, match=re.escape("'1h 2hours' uses the unit 'hours' more than once.")):
                    click.Duration().convert("1h 2hours", None, None)


            def test_bounds_are_inclusive():
                d = click.Duration(min=timedelta(seconds=10), max=timedelta(hours=1))
                assert d.convert("1h", None, None) == timedelta(hours=1)
                assert d.convert("10s", None, None) == timedelta(seconds=10)
                with pytest.raises(click.BadParameter, match=re.escape("1:00:01 is longer than the maximum of 1:00:00.")):
                    d.convert("1h1s", None, None)
                with pytest.raises(click.BadParameter, match=re.escape("0:00:05 is shorter than the minimum of 0:00:10.")):
                    d.convert("5s", None, None)


            def test_command_line_integration():
                @click.command()
                @click.option("--timeout", type=click.Duration(), default="30s")
                def cli(timeout):
                    click.echo(int(timeout.total_seconds()))

                assert CliRunner().invoke(cli, []).output.strip() == "30"
                assert CliRunner().invoke(cli, ["--timeout", "2m"]).output.strip() == "120"
                bad = CliRunner().invoke(cli, ["--timeout", "later"])
                assert bad.exit_code == 2
                assert "Invalid value for '--timeout': 'later' is not a valid duration." in bad.output


            def test_info_dict_and_export():
                info = click.Duration(max=timedelta(minutes=5)).to_info_dict()
                assert info == {"param_type": "Duration", "name": "duration", "min": None, "max": timedelta(minutes=5)}
                from click import Duration
                assert Duration is click.types.Duration
        ''').replace("__BARE_CASE__", bare_case).replace("__WEEK_CASE__", week_case).replace("__WEEK_REJECT__", week_reject)
        units = "seconds (`s`, `sec`, `secs`, `second`, `seconds`), minutes (`m`, `min`, `mins`, `minute`, `minutes`), hours (`h`, `hr`, `hrs`, `hour`, `hours`), days (`d`, `day`, `days`)"
        if p["weeks"]:
            units += " and weeks (`w`, `week`, `weeks`)"
        instruction = _dedent(f'''
            # Add a `Duration` parameter type

            Options such as `--timeout 1h30m` or `--retry-after 45s` are common, but every CLI parses them differently.
            Add a built-in parameter type so authors can write `type=click.Duration()` and receive a `datetime.timedelta`.

            ## Requirements

            Add a public class `click.Duration` (defined in `src/click/types.py`, exported from `click`) — a `ParamType`
            whose converted value is a **`datetime.timedelta`**.

            **Accepted input** (case-insensitive; surrounding whitespace ignored):

            - One or more `<number><unit>` parts, optionally separated by spaces: `45s`, `1h30m`, `1h 30m`,
              `2 days 3 hours`, `1.5h`, `.5m`. Numbers are non-negative integers or decimals.
            - Units: {units}. **No other units are accepted.**
            - A **bare number with no unit is a number of {p["bare"]}** (`"90"` → {"90 seconds" if bare == 1 else "90 minutes"}).
            - Each unit may appear **at most once**, counting aliases together (`1h 2hours` is an error).
            - A value that is already a `timedelta` is returned unchanged (still subject to the bounds).
            - Use exact decimal arithmetic for fractional parts (`1.5h` is exactly 90 minutes).

            **Errors** — via the type's normal failure mechanism (`click.BadParameter`), with exactly these messages:

            - malformed value or unknown unit (`"soon"`, `"-5m"`, `"1h-30m"`, `""`, `"h"`, `"5 parsecs"`{', `"1w"`' if not p["weeks"] else ''}):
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
        ''')
        return Feature(self.slug + f"-{p['bare']}", self.family, f"Duration parameter type (bare numbers are {p['bare']})",
                       "New ParamType that parses compound durations into timedelta", {"src/click/types.py": types_new, "src/click/__init__.py": init_new},
                       instruction, f"test_tf_duration_{p['bare']}", tests,
                       ["compound unit parsing", f"bare number = {p['bare']}", "unit aliases", "repeated-unit rule", "timedelta bounds"],
                       ["click.Duration(min=None, max=None)"], p, "medium")


# =====================================================================================================================
class ChoiceSuggestions:
    slug, family = "choice-suggestions", "changed-error-behaviour"
    symbols = [r"suggest: bool", r"self\.suggest\b"]

    def variants(self):
        return [{"cutoff": 0.6}, {"cutoff": 0.75}]

    def build(self, repo: Path, p: dict) -> Feature:
        types_py = _read(repo, "src/click/types.py")
        new = replace_once(types_py,
                           "    def __init__(\n        self, choices: cabc.Iterable[_ValueT_co], case_sensitive: bool = True\n    ) -> None:\n        self.choices = tuple(choices)\n        self.case_sensitive = case_sensitive\n",
                           "    def __init__(\n        self,\n        choices: cabc.Iterable[_ValueT_co],\n        case_sensitive: bool = True,\n        suggest: bool = False,\n    ) -> None:\n        self.choices = tuple(choices)\n        self.case_sensitive = case_sensitive\n        self.suggest = suggest\n", "Choice.__init__")
        new = replace_once(new,
                           '''        return ngettext(
            "{value!r} is not {choice}.",
            "{value!r} is not one of {choices}.",
            len(self.choices),
        ).format(value=value, choice=choices_str, choices=choices_str)
''',
                           '''        message = ngettext(
            "{value!r} is not {choice}.",
            "{value!r} is not one of {choices}.",
            len(self.choices),
        ).format(value=value, choice=choices_str, choices=choices_str)

        if self.suggest:
            from difflib import get_close_matches

            mapping = self._normalized_mapping(ctx=ctx)
            normalized_to_original = {norm: orig for orig, norm in mapping.items()}
            matches = get_close_matches(
                self.normalize_choice(choice=value, ctx=ctx),
                list(normalized_to_original),
                cutoff=__CUTOFF__,
            )

            if matches:
                message += " " + _("Did you mean {possibility!r}?").format(
                    possibility=mapping[normalized_to_original[matches[0]]]
                )

        return message
'''.replace("__CUTOFF__", str(p["cutoff"])), "Choice.get_invalid_choice_message")
        tests = _dedent(r'''
            import pytest

            import click
            from click.testing import CliRunner


            def _fail(choice, value):
                with pytest.raises(click.BadParameter) as exc:
                    choice.convert(value, None, None)
                return exc.value.message


            def test_suggests_the_closest_choice():
                choice = click.Choice(["apple", "banana", "cherry"], suggest=True)
                assert _fail(choice, "bananna") == "'bananna' is not one of 'apple', 'banana', 'cherry'. Did you mean 'banana'?"


            def test_no_suggestion_when_nothing_is_close():
                choice = click.Choice(["apple", "banana", "cherry"], suggest=True)
                assert _fail(choice, "zzz") == "'zzz' is not one of 'apple', 'banana', 'cherry'."


            def test_suggestions_can_be_turned_off():
                choice = click.Choice(["apple", "banana"], suggest=False)
                assert choice.suggest is False
                assert _fail(choice, "bananna") == "'bananna' is not one of 'apple', 'banana'."
                assert click.Choice(["apple"]).suggest is False


            def test_case_insensitive_choices_suggest_the_original_spelling():
                choice = click.Choice(["Staging", "Production"], case_sensitive=False, suggest=True)
                assert _fail(choice, "STAGNG").endswith("Did you mean 'staging'?")
                assert choice.convert("STAGING", None, None) == "Staging"


            def test_cutoff_is___CUTOFF__():
                choice = click.Choice(["deploy"], suggest=True)
                assert _fail(choice, "__NEAR__").endswith("Did you mean 'deploy'?")
                assert "Did you mean" not in _fail(choice, "__FAR__")


            def test_command_line_integration():
                @click.command()
                @click.option("--env", type=click.Choice(["dev", "staging", "prod"], suggest=True))
                def cli(env):
                    click.echo(env)

                result = CliRunner().invoke(cli, ["--env", "stagin"])
                assert result.exit_code == 2
                assert "Invalid value for '--env': 'stagin' is not one of 'dev', 'staging', 'prod'. Did you mean 'staging'?" in result.output
                assert CliRunner().invoke(cli, ["--env", "prod"]).output.strip() == "prod"


            def test_picks_the_best_of_several_close_choices():
                choice = click.Choice(["start", "stop", "status", "restart"], suggest=True)
                assert _fail(choice, "statsu").endswith("Did you mean 'status'?")
                assert _fail(choice, "restat").endswith("Did you mean 'restart'?")


            def test_case_sensitive_choice_suggests_the_correct_case():
                choice = click.Choice(["Staging", "Production"], suggest=True)
                assert _fail(choice, "staging").endswith("Did you mean 'Staging'?")


            def test_single_choice_keeps_the_singular_message():
                choice = click.Choice(["deploy"], suggest=True)
                assert _fail(choice, "deploi") == "'deploi' is not 'deploy'. Did you mean 'deploy'?"


            def test_argument_integration():
                @click.command()
                @click.argument("color", type=click.Choice(["red", "green", "blue"], suggest=True))
                def cli(color):
                    click.echo(color)

                result = CliRunner().invoke(cli, ["gren"])
                assert result.exit_code == 2
                assert "Error: Invalid value for '{red|green|blue}': 'gren' is not one of 'red', 'green', 'blue'. Did you mean 'green'?" in result.output


            def test_prompt_integration_reasks_with_the_suggestion():
                @click.command()
                @click.option("--env", prompt=True, type=click.Choice(["dev", "staging", "prod"], suggest=True))
                def cli(env):
                    click.echo(f"env={env}")

                result = CliRunner().invoke(cli, input="stagin\nstaging\n")
                assert result.exit_code == 0
                assert "Error: 'stagin' is not one of 'dev', 'staging', 'prod'. Did you mean 'staging'?" in result.output
                assert "env=staging" in result.output
        ''')
        # pick probes that sit on the right side of the cut-off for this variant
        from difflib import SequenceMatcher
        # difflib.get_close_matches scores SequenceMatcher(None, candidate, word) — same argument order here
        # The probes sit as close to THIS variant's cut-off as possible on each side, so the tests pin the cut-off itself:
        # another variant's reference (a different cut-off) must fail them. (Found by the sweep's cross-variant check:
        # with the first matching word instead of the closest, the 0.75 reference passed every 0.6 test.)
        pool = ["deplyo", "deplo", "dploy", "depoly", "depl", "delay", "depot", "dplx", "dep", "xyzzy"]
        score = {w: SequenceMatcher(None, "deploy", w).ratio() for w in pool}
        near = min((w for w in pool if score[w] >= p["cutoff"]), key=lambda w: (score[w], w))
        far = max((w for w in pool if score[w] < p["cutoff"]), key=lambda w: (score[w], w))
        tests = tests.replace("__CUTOFF__", str(p["cutoff"]).replace(".", "_")).replace("__NEAR__", near).replace("__FAR__", far)
        instruction = _dedent(f'''
            # "Did you mean …?" for invalid `Choice` values

            When a user mistypes a choice (`--env stagin`) click lists every valid value, which is hard to scan when
            there are many. Click already suggests close matches for unknown *option names* and *commands*; add the same
            help for invalid **choice values**, as an opt-in.

            ## Requirements

            - `click.Choice` gains a keyword argument `suggest: bool = False`, stored as the attribute `suggest`.
            - When `suggest` is true and a value is not a valid choice, the existing error message is followed by a space
              and `Did you mean '<choice>'?` naming the single closest valid choice (the best match
              `difflib.get_close_matches` returns with **`cutoff={p["cutoff"]}`**), comparing *normalized* values (the same
              normalisation `Choice` already uses, so case-insensitive choices compare case-insensitively).
            - The suggestion is part of the message built by `get_invalid_choice_message`, so it appears wherever click
              reports the invalid value: options, arguments and prompts alike.
            - The suggestion shows the choice the way the existing error message shows choices (the normalized form —
              for a case-insensitive choice `Staging`, the suggestion is `'staging'`).
            - If no choice is close enough, the message is exactly the current one, with nothing appended.
            - With `suggest=False` (the default) behaviour and messages are completely unchanged.

            ## Examples

            ```python
            click.Choice(["apple", "banana", "cherry"], suggest=True).convert("bananna", None, None)
            # BadParameter: 'bananna' is not one of 'apple', 'banana', 'cherry'. Did you mean 'banana'?
            ```

            On the command line, `--env stagin` for `Choice(["dev", "staging", "prod"], suggest=True)` exits with status 2
            and `Error: Invalid value for '--env': 'stagin' is not one of 'dev', 'staging', 'prod'. Did you mean 'staging'?`

            ## Constraints

            Keep `get_invalid_choice_message` as the place the message is built (subclasses override it). All existing
            tests must keep passing.
        ''')
        return Feature(self.slug + f"-{str(p['cutoff']).replace('.', '')}", self.family, f"Suggest close matches for invalid Choice values (cutoff {p['cutoff']})",
                       "Opt-in 'Did you mean …?' for invalid choice values", {"src/click/types.py": new}, instruction,
                       f"test_tf_choice_suggest", tests,
                       ["error-message change", "fuzzy matching with a cut-off", "normalisation-aware", "opt-in flag keeps old behaviour"],
                       ["click.Choice(..., suggest=False)"], p, "easy")


# =====================================================================================================================
class OptionConflicts:
    slug, family = "option-conflicts", "option-interaction"
    symbols = [r"conflicts_with"]

    def variants(self):
        # The rule changes, not the wording: does a value taken from an environment variable count as "given"?
        return [{"word": "together with", "env": False}, {"word": "together with", "env": True}]

    def build(self, repo: Path, p: dict) -> Feature:
        core = _read(repo, "src/click/core.py")
        new = replace_once(core, "        show_envvar: bool = False,\n        deprecated: bool | str = False,\n        **attrs: t.Any,\n    ) -> None:\n",
                           "        show_envvar: bool = False,\n        deprecated: bool | str = False,\n        conflicts_with: cabc.Sequence[str] | str | None = None,\n        **attrs: t.Any,\n    ) -> None:\n", "Option.__init__ signature")
        new = insert_after(new, "        self.show_envvar = show_envvar\n",
                           "\n        if isinstance(conflicts_with, str):\n            conflicts_with = (conflicts_with,)\n\n"
                           "        #: Names of parameters that cannot be given on the command line together\n"
                           "        #: with this option.\n        self.conflicts_with: tuple[str, ...] = tuple(conflicts_with or ())\n", "Option.__init__ body")
        new = replace_once(new, "            count=self.count,\n            hidden=self.hidden,\n        )\n        return info_dict\n",
                           "            count=self.count,\n            hidden=self.hidden,\n        )\n        if self.conflicts_with:\n            info_dict[\"conflicts_with\"] = list(self.conflicts_with)\n        return info_dict\n", "Option.to_info_dict")
        method = '''    def handle_parse_result(
        self, ctx: Context, opts: cabc.Mapping[str, t.Any], args: list[str]
    ) -> tuple[t.Any, list[str]]:
        if self.conflicts_with and __SELF_GIVEN__:
            for other in self.conflicts_with:
                other_param = next(
                    (p for p in ctx.command.params if p.name == other), None
                )
                if __OTHER_GIVEN__:
                    other_label = other_param.opts[0] if other_param else other
                    raise UsageError(
                        _(
                            "Option {name!r} cannot be used __WORD__ {other!r}."
                        ).format(name=self.opts[0], other=other_label),
                        ctx=ctx,
                    )

        return super().handle_parse_result(ctx, opts, args)
'''.replace("__WORD__", p["word"])
        if p["env"]:
            method = method.replace("__SELF_GIVEN__", "(\n            self.name in opts or self.resolve_envvar_value(ctx) is not None\n        )").replace(
                "__OTHER_GIVEN__", "other in opts or (\n                    other_param is not None\n                    and other_param.resolve_envvar_value(ctx) is not None\n                )")
        else:
            method = method.replace("__SELF_GIVEN__", "self.name in opts").replace("__OTHER_GIVEN__", "other in opts")
        new = insert_method_before(new, "Option", "to_info_dict", method)
        tests = _dedent(r'''
            import click
            from click.testing import CliRunner


            def make_cli(**settings):
                @click.command(context_settings=settings)
                @click.option("--json", "as_json", is_flag=True, conflicts_with=["as_csv", "fmt"])
                @click.option("--csv", "as_csv", is_flag=True)
                @click.option("--format", "fmt", default="text", envvar="APP_FORMAT")
                def cli(as_json, as_csv, fmt):
                    click.echo(f"{as_json} {as_csv} {fmt}")

                return cli


            def test_each_option_alone_is_fine():
                runner = CliRunner()
                assert runner.invoke(make_cli(), ["--json"]).output.strip() == "True False text"
                assert runner.invoke(make_cli(), ["--csv"]).output.strip() == "False True text"
                assert runner.invoke(make_cli(), ["--format", "yaml"]).output.strip() == "False False yaml"
                assert runner.invoke(make_cli(), ["--csv", "--format", "yaml"]).output.strip() == "False True yaml"


            def test_conflicting_options_are_rejected():
                result = CliRunner().invoke(make_cli(), ["--csv", "--json"])
                assert result.exit_code == 2
                assert "Error: Option '--json' cannot be used __WORD__ '--csv'." in result.output


            def test_order_on_the_command_line_does_not_matter():
                for args in (["--json", "--csv"], ["--csv", "--json"]):
                    result = CliRunner().invoke(make_cli(), args)
                    assert result.exit_code == 2
                    assert "Option '--json' cannot be used __WORD__ '--csv'." in result.output


            def test_conflict_with_a_value_option():
                result = CliRunner().invoke(make_cli(), ["--json", "--format", "yaml"])
                assert result.exit_code == 2
                assert "Option '--json' cannot be used __WORD__ '--format'." in result.output


            def test_first_listed_conflict_is_reported():
                result = CliRunner().invoke(make_cli(), ["--json", "--format", "yaml", "--csv"])
                assert result.exit_code == 2
                assert "Option '--json' cannot be used __WORD__ '--csv'." in result.output
                assert "'--format'" not in result.output


            def test_defaults_never_conflict():
                result = CliRunner().invoke(make_cli(), ["--json"])
                assert result.exit_code == 0 and result.output.strip() == "True False text"

            __ENVTESTS__

            def test_conflict_with_an_argument_uses_its_name():
                @click.command()
                @click.option("--stdin", "use_stdin", is_flag=True, conflicts_with="path")
                @click.argument("path", required=False)
                def cli(use_stdin, path):
                    click.echo(f"{use_stdin} {path}")

                result = CliRunner().invoke(cli, ["--stdin", "notes.txt"])
                assert result.exit_code == 2
                assert "Option '--stdin' cannot be used __WORD__ 'path'." in result.output
                assert CliRunner().invoke(cli, ["notes.txt"]).output.strip() == "False notes.txt"


            def test_unknown_names_are_ignored():
                @click.command()
                @click.option("--a", is_flag=True, conflicts_with="missing")
                def cli(a):
                    click.echo(a)

                assert CliRunner().invoke(cli, ["--a"]).output.strip() == "True"


            def test_attribute_is_a_tuple():
                assert click.Option(["--a"], is_flag=True, conflicts_with="b").conflicts_with == ("b",)
                assert click.Option(["--a"], is_flag=True, conflicts_with=["b", "c"]).conflicts_with == ("b", "c")
                assert click.Option(["--a"]).conflicts_with == ()


            def test_info_dict_lists_conflicts_only_when_set():
                opt = click.Option(["--a"], is_flag=True, conflicts_with="b")
                assert opt.to_info_dict()["conflicts_with"] == ["b"]
                assert "conflicts_with" not in click.Option(["--c"]).to_info_dict()
        ''')
        if p["env"]:
            env_tests = r'''
            def test_environment_values_count_as_given():
                result = CliRunner().invoke(make_cli(), ["--json"], env={"APP_FORMAT": "yaml"})
                assert result.exit_code == 2
                assert "Option '--json' cannot be used __WORD__ '--format'." in result.output


            def test_auto_envvar_values_count_as_given():
                result = CliRunner().invoke(make_cli(auto_envvar_prefix="APP"), ["--csv"], env={"APP_AS_JSON": "1"})
                assert result.exit_code == 2
                assert "Option '--json' cannot be used __WORD__ '--csv'." in result.output


            def test_empty_environment_value_is_not_given():
                result = CliRunner().invoke(make_cli(), ["--json"], env={"APP_FORMAT": ""})
                assert result.exit_code == 0 and result.output.strip() == "True False text"
'''
        else:
            env_tests = r'''
            def test_environment_values_do_not_conflict():
                result = CliRunner().invoke(make_cli(), ["--json"], env={"APP_FORMAT": "yaml"})
                assert result.exit_code == 0 and result.output.strip() == "True False yaml"


            def test_auto_envvar_values_do_not_conflict():
                result = CliRunner().invoke(make_cli(auto_envvar_prefix="APP"), ["--csv"], env={"APP_AS_JSON": "1"})
                assert result.exit_code == 0 and result.output.strip() == "True True text"
'''
        tests = tests.replace("__ENVTESTS__\n", textwrap.dedent(env_tests)).replace("__WORD__", p["word"])
        source_rule = ("Values given **on the command line** and values read from **environment variables** (an option's "
                       "`envvar`, or the automatic `auto_envvar_prefix` name) both count as given; an empty environment "
                       "variable does not. Defaults never count." if p["env"] else
                       "Only values given **on the command line** count: defaults and values read from environment variables "
                       "(an option's `envvar` or the automatic `auto_envvar_prefix` name) never conflict.")
        example_env = (f"`cli --json` with `APP_FORMAT=yaml` in the environment also fails, naming `'--format'`." if p["env"] else
                       "`cli --json` with `APP_FORMAT=yaml` in the environment runs normally.")
        instruction = _dedent(f'''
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
              `Option '<this option's first flag>' cannot be used {p["word"]} '<other parameter's first declared name>'.`
              (for an option its first flag such as `--csv`, for an argument its name such as `path`). The error always
              names the option that declares `conflicts_with`, whatever order the user typed them in.
            - {source_rule}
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

            `cli --csv --json` → `Error: Option '--json' cannot be used {p["word"]} '--csv'.` (exit status 2).
            {example_env}

            ## Constraints

            Do not change how options are parsed otherwise; all existing tests must keep passing.
        ''')
        env = p["env"]
        return Feature(self.slug + ("-env" if env else ""), self.family,
                       f"Mutually exclusive options (conflicts_with, {'command line + environment' if env else 'command line only'})",
                       "Options can declare parameters they cannot be combined with",
                       {"src/click/core.py": new}, instruction, "test_tf_option_conflicts", tests,
                       ["cross-option validation", "value-source rules (command line / env / default)", "usage error exit 2",
                        "conflicts listed in info dict when set"],
                       ["click.Option(..., conflicts_with=None)"], p, "medium")


# =====================================================================================================================
class CommandExamples:
    slug, family = "command-examples", "help-output"
    symbols = [r"def format_examples", r"self\.examples\b"]

    def variants(self):
        return [{"prompt": "$ "}, {"prompt": ""}]

    def build(self, repo: Path, p: dict) -> Feature:
        core = _read(repo, "src/click/core.py")
        new = replace_once(core, "        hidden: bool = False,\n        deprecated: bool | str = False,\n    ) -> None:\n        #: the name the command thinks it has.",
                           "        hidden: bool = False,\n        deprecated: bool | str = False,\n        examples: cabc.Sequence[str | tuple[str, str]] | None = None,\n    ) -> None:\n        #: the name the command thinks it has.", "Command.__init__ signature")
        new = replace_once(new, "        self.hidden = hidden\n        self.deprecated = deprecated\n\n    def to_info_dict(self, ctx: Context) -> dict[str, t.Any]:",
                           "        self.hidden = hidden\n        self.deprecated = deprecated\n        #: Usage examples shown in an \"Examples\" help section. Each item is a\n"
                           "        #: command line (without the program name) or a\n        #: ``(description, command line)`` tuple.\n"
                           "        self.examples = list(examples or [])\n\n    def to_info_dict(self, ctx: Context) -> dict[str, t.Any]:", "Command.__init__ body")
        new = replace_once(new, '            "epilog": self.epilog,\n', '            "epilog": self.epilog,\n            **(\n                {\n                    "examples": [\n                        list(e) if isinstance(e, tuple) else e for e in self.examples\n                    ]\n                }\n                if self.examples\n                else {}\n            ),\n', "Command.to_info_dict")
        new = replace_once(new, "        self.format_options(ctx, formatter)\n        self.format_epilog(ctx, formatter)\n",
                           "        self.format_options(ctx, formatter)\n        self.format_examples(ctx, formatter)\n        self.format_epilog(ctx, formatter)\n", "Command.format_help")
        method = '''    def format_examples(self, ctx: Context, formatter: HelpFormatter) -> None:
        """Writes the usage examples into the formatter if there are any.

        .. versionadded:: 8.6
        """
        if not self.examples:
            return

        prefix = f"__PROMPT__{ctx.command_path} "

        with formatter.section(_("Examples")):
            for example in self.examples:
                if isinstance(example, tuple):
                    description, line = example
                    formatter.write(f"{'':>{formatter.current_indent}}{description}\\n")
                    with formatter.indentation():
                        formatter.write(
                            f"{'':>{formatter.current_indent}}{prefix}{line}\\n"
                        )
                else:
                    formatter.write(
                        f"{'':>{formatter.current_indent}}{prefix}{example}\\n"
                    )
'''.replace("__PROMPT__", p["prompt"])
        new = insert_method_before(new, "Command", "format_epilog", method)
        pr = p["prompt"]
        tests = _dedent(r'''
            import click
            from click.testing import CliRunner


            def make_cli():
                @click.group()
                def cli():
                    """Deployment tool."""

                @cli.command(
                    examples=[
                        "--env staging",
                        ("Roll back the last release:", "--rollback --env prod"),
                    ],
                    epilog="See the runbook for details.",
                )
                @click.option("--env")
                @click.option("--rollback", is_flag=True)
                def deploy(env, rollback):
                    """Deploy the service."""

                return cli


            def test_examples_section_is_rendered_after_options_and_before_epilog():
                out = CliRunner().invoke(make_cli(), ["deploy", "--help"], prog_name="tool").output
                expected = (
                    "Examples:\n"
                    "  __PR__tool deploy --env staging\n"
                    "  Roll back the last release:\n"
                    "    __PR__tool deploy --rollback --env prod\n"
                )
                assert expected in out
                assert out.index("Options:") < out.index("Examples:") < out.index("See the runbook")


            def test_no_section_without_examples():
                out = CliRunner().invoke(make_cli(), ["--help"], prog_name="tool").output
                assert "Examples:" not in out


            def test_long_example_lines_are_not_wrapped():
                @click.command(examples=["--" + "x" * 120])
                def cmd():
                    pass

                out = CliRunner().invoke(cmd, ["--help"], prog_name="c").output
                assert "  __PR__c --" + "x" * 120 + "\n" in out


            def test_info_dict_lists_examples():
                cli = make_cli()
                with click.Context(cli) as ctx:
                    info = cli.to_info_dict(ctx)
                assert info["commands"]["deploy"]["examples"] == ["--env staging", ["Roll back the last release:", "--rollback --env prod"]]
                assert "examples" not in info


            def test_attribute_defaults_to_an_empty_list():
                assert click.Command("c").examples == []
                cmd = click.Command("c", examples=("--a", ("Desc", "--b")))
                assert cmd.examples == ["--a", ("Desc", "--b")]


            def test_group_examples_use_the_group_path():
                @click.group(examples=["deploy --env prod"])
                def cli():
                    pass

                @cli.command()
                def deploy():
                    pass

                out = CliRunner().invoke(cli, ["--help"], prog_name="tool").output
                assert "Examples:\n  __PR__tool deploy --env prod\n" in out
                assert out.index("Commands:") < out.index("Examples:")


            def test_nested_commands_show_the_full_command_path():
                @click.group()
                def cli():
                    pass

                @cli.group()
                def db():
                    pass

                @db.command(examples=["--to 42"])
                def migrate():
                    pass

                out = CliRunner().invoke(cli, ["db", "migrate", "--help"], prog_name="tool").output
                assert "  __PR__tool db migrate --to 42\n" in out


            def test_section_is_last_without_an_epilog():
                @click.command(examples=["--fast"])
                @click.option("--fast", is_flag=True)
                def cmd(fast):
                    """Run it."""

                out = CliRunner().invoke(cmd, ["--help"], prog_name="run").output
                assert out.endswith("Examples:\n  __PR__run --fast\n")


            def test_format_examples_can_be_overridden():
                class Quiet(click.Command):
                    def format_examples(self, ctx, formatter):
                        formatter.write_paragraph()
                        formatter.write("(examples hidden)\n")

                @click.command(cls=Quiet, examples=["--x"])
                def cmd():
                    pass

                out = CliRunner().invoke(cmd, ["--help"], prog_name="q").output
                assert "(examples hidden)" in out and "Examples:" not in out


            def test_tuple_only_examples():
                @click.command(examples=[("First:", "a"), ("Second:", "b")])
                def cmd():
                    pass

                out = CliRunner().invoke(cmd, ["--help"], prog_name="t").output
                assert "Examples:\n  First:\n    __PR__t a\n  Second:\n    __PR__t b\n" in out
        ''').replace("__PR__", pr)
        shown = "`$ ` followed by" if pr else "nothing before"
        instruction = _dedent(f'''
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
              - a string example is one line: {shown} the full command path (`ctx.command_path`), a space, and the example;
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
              {pr}tool deploy --env staging
              Roll back the last release:
                {pr}tool deploy --rollback --env prod
            ```

            ## Constraints

            Add the rendering as its own `Command.format_examples(ctx, formatter)` method, called from `format_help`, so
            subclasses can customise it. All existing tests must keep passing.
        ''')
        return Feature(self.slug + ("-prompt" if pr else "-plain"), self.family, f"Examples section in help ({'with $ prompt' if pr else 'no prompt'})",
                       "Commands can declare usage examples rendered in --help", {"src/click/core.py": new}, instruction,
                       "test_tf_command_examples", tests,
                       ["new help section", "section ordering", "no re-wrapping", "string and tuple examples", "examples listed in info dict when set"],
                       ["click.Command(..., examples=None)", "Command.format_examples(ctx, formatter)"], p, "medium")


# =====================================================================================================================
class PromptAttempts:
    slug, family = "prompt-max-attempts", "interactive-input"
    symbols = [r"max_attempts"]

    def variants(self):
        # Rule change between variants: does a confirmation mismatch count as a failed attempt?
        return [{"message": "Too many invalid attempts ({count}).", "count_mismatch": False},
                {"message": "Giving up after {count} failed attempts.", "count_mismatch": True}]

    def build(self, repo: Path, p: dict) -> Feature:
        termui = _read(repo, "src/click/termui.py")
        give_up = ('if max_attempts is not None and attempts >= max_attempts:\n'
                   '__I__    echo(\n__I__        _("Error: __MSG__").format(\n__I__            count=attempts\n__I__        ),\n__I__        err=err,\n__I__    )\n'
                   '__I__    raise Abort()__FROM__\n').replace("__MSG__", p["message"])
        new = replace_in_region(termui, "def prompt(", "def confirm(", "    err: bool = False,\n", "    err: bool = False,\n    max_attempts: int | None = None,\n", 3, "prompt signatures")
        new = replace_in_region(new, "def prompt(", "def confirm(", "    if confirmation_prompt:\n        if confirmation_prompt is True:\n",
                                "    if max_attempts is not None and max_attempts < 1:\n        raise ValueError(\"max_attempts must be at least 1.\")\n\n"
                                "    attempts = 0\n\n    if confirmation_prompt:\n        if confirmation_prompt is True:\n", 1, "prompt body")
        new = replace_in_region(new, "def prompt(", "def confirm(",
                                '            echo(_("Error: {message}").format(message=message), err=err)\n            continue\n',
                                '            echo(_("Error: {message}").format(message=message), err=err)\n            attempts += 1\n\n'
                                '            ' + give_up.replace("__I__", "            ").replace("__FROM__", " from None") + '\n            continue\n', 1,
                                "prompt retry loop")
        if p["count_mismatch"]:
            new = replace_in_region(new, "def prompt(", "def confirm(",
                                    '        echo(_("Error: The two entered values do not match."), err=err)\n',
                                    '        echo(_("Error: The two entered values do not match."), err=err)\n        attempts += 1\n\n'
                                    '        ' + give_up.replace("__I__", "        ").replace("__FROM__", ""), 1, "prompt confirmation mismatch")
        tests = _dedent(r'''
            import pytest

            import click
            from click.testing import CliRunner


            def make_cli(text="Age", **kw):
                @click.command()
                def cli():
                    value = click.prompt(text, **kw)
                    click.echo(f"value={value}")

                return cli


            def test_gives_up_after_max_attempts():
                result = CliRunner().invoke(make_cli(type=int, max_attempts=2), input="a\nb\nc\n")
                assert result.exit_code == 1
                assert result.output.count("Error: 'a' is not a valid integer.") == 1
                assert "Error: 'b' is not a valid integer." in result.output
                assert "Error: __MSG2__" in result.output
                assert "Error: 'c'" not in result.output
                assert "Aborted!" in result.output


            def test_a_single_attempt():
                result = CliRunner().invoke(make_cli(type=int, max_attempts=1), input="a\n5\n")
                assert result.exit_code == 1
                assert "Error: __MSG1__" in result.output
                assert "value=" not in result.output


            def test_valid_value_before_the_limit():
                result = CliRunner().invoke(make_cli(type=int, max_attempts=3), input="x\ny\n42\n")
                assert result.exit_code == 0 and "value=42" in result.output
                assert "__MSGSTEM__" not in result.output


            def test_none_means_unlimited():
                result = CliRunner().invoke(make_cli(type=int, max_attempts=None), input="a\nb\nc\nd\n7\n")
                assert result.exit_code == 0 and "value=7" in result.output


            def test_empty_input_with_default_is_not_an_attempt():
                result = CliRunner().invoke(make_cli(type=int, max_attempts=1, default=5), input="\n")
                assert result.exit_code == 0 and "value=5" in result.output


            def test_empty_input_without_default_is_not_an_attempt():
                result = CliRunner().invoke(make_cli(type=int, max_attempts=2), input="x\n\n\ny\n")
                assert result.exit_code == 1
                assert "Error: __MSG2__" in result.output


            def test_custom_value_proc_failures_count():
                def even(value):
                    if int(value) % 2:
                        raise click.UsageError(f"{value} is odd.")
                    return int(value)

                result = CliRunner().invoke(make_cli(value_proc=even, max_attempts=2), input="1\n3\n4\n")
                assert result.exit_code == 1
                assert "Error: 3 is odd." in result.output and "Error: __MSG2__" in result.output


            def test_messages_go_to_the_error_stream():
                result = CliRunner().invoke(make_cli(type=int, max_attempts=1, err=True), input="a\n")
                assert "Error: __MSG1__" in result.stderr
                assert "__MSGSTEM__" not in result.stdout


            def test_rejects_non_positive_limit():
                for bad in (0, -1):
                    with pytest.raises(ValueError, match="max_attempts must be at least 1."):
                        click.prompt("Age", type=int, max_attempts=bad)

            __MISMATCHTESTS__
        ''')
        if p["count_mismatch"]:
            mismatch = r'''
            def test_confirmation_mismatches_count_as_attempts():
                result = CliRunner().invoke(make_cli("Code", confirmation_prompt=True, max_attempts=2), input="a\nb\nc\nd\ne\ne\n")
                assert result.exit_code == 1
                assert result.output.count("Error: The two entered values do not match.") == 2
                assert "Error: __MSG2__" in result.output


            def test_conversion_failures_and_mismatches_share_the_count():
                result = CliRunner().invoke(make_cli(type=int, confirmation_prompt=True, max_attempts=2), input="x\n1\n2\n")
                assert result.exit_code == 1
                assert "Error: 'x' is not a valid integer." in result.output
                assert "Error: __MSG2__" in result.output
'''
        else:
            mismatch = r'''
            def test_confirmation_mismatches_are_not_attempts():
                result = CliRunner().invoke(make_cli("Code", confirmation_prompt=True, max_attempts=1), input="a\nb\nc\nd\ne\ne\n")
                assert result.exit_code == 0
                assert result.output.count("Error: The two entered values do not match.") == 2
                assert "value=e" in result.output


            def test_only_conversion_failures_are_counted_with_confirmation():
                result = CliRunner().invoke(make_cli(type=int, confirmation_prompt=True, max_attempts=2), input="x\n1\n2\n3\n3\n")
                assert result.exit_code == 0 and "value=3" in result.output
'''
        msg = p["message"]
        tests = (tests.replace("__MISMATCHTESTS__\n", textwrap.dedent(mismatch))
                 .replace("__MSG2__", msg.format(count=2)).replace("__MSG1__", msg.format(count=1))
                 .replace("__MSGSTEM__", msg.split("{")[0].strip()))
        mismatch_rule = ("A confirmation-prompt mismatch (`Error: The two entered values do not match.`) **also counts** as one failed "
                         "attempt, sharing the same counter as conversion failures." if p["count_mismatch"] else
                         "Confirmation-prompt mismatches (`Error: The two entered values do not match.`) are **not** counted; "
                         "only conversion failures are.")
        instruction = _dedent(f'''
            # Limit invalid answers in `click.prompt` (`max_attempts`)

            `click.prompt` re-asks forever when the answer does not convert (for example a non-number for `type=int`).
            In scripts and CI that turns into an infinite loop; interactive tools also want to give up after a few tries.

            ## Requirements

            - `click.prompt` accepts a new keyword argument `max_attempts: int | None = None` (add it to every typed
              overload as well as the implementation).
            - `None` keeps today's behaviour: re-ask until the value converts.
            - Otherwise each answer that fails conversion (the type, or a custom `value_proc`, raising a usage error) counts
              as one failed attempt. The usual `Error: <conversion message>` line is still printed for it.
            - {mismatch_rule}
            - When the number of failed attempts reaches `max_attempts`, print one more line —
              `Error: {msg.replace("{count}", "<count>")}` (where `<count>` is the number of failed attempts) — on the same
              stream as the other errors (`err`) and raise `click.Abort` (so a command exits with status 1 and `Aborted!`).
            - An empty answer is never a failed attempt: with a `default` the default is used as today, without one the
              question is simply asked again.
            - `max_attempts` lower than 1 raises `ValueError("max_attempts must be at least 1.")` before prompting.

            ## Example

            A command that calls `click.prompt("Age", type=int, max_attempts=2)` and receives the answers `a`, `b`:

            ```
            Age: a
            Error: 'a' is not a valid integer.
            Age: b
            Error: 'b' is not a valid integer.
            Error: {msg.format(count=2)}
            Aborted!
            ```

            ## Constraints

            Do not change any other prompt behaviour; all existing tests must keep passing.
        ''')
        cm = p["count_mismatch"]
        return Feature(self.slug + ("-confirm" if cm else ""), self.family,
                       f"Limit invalid prompt attempts (max_attempts{', mismatches count' if cm else ''})", "click.prompt can give up after N invalid answers",
                       {"src/click/termui.py": new}, instruction, "test_tf_prompt_attempts", tests,
                       ["interactive retry loop", "abort semantics", "default and empty-input handling", "argument validation",
                        "confirmation interplay"],
                       ["click.prompt(..., max_attempts=None)"], p, "medium")


# =====================================================================================================================
class CommandAliases:
    slug, family = "command-aliases", "command-dispatch"
    symbols = [r"\baliases\b", r"_resolve_alias"]

    def variants(self):
        # Rule change between variants: is `tool D` the same as the alias `d`?
        return [{"ignore_case": False}, {"ignore_case": True}]

    def build(self, repo: Path, p: dict) -> Feature:
        fold = ".casefold()" if p["ignore_case"] else ""
        core = _read(repo, "src/click/core.py")
        new = replace_once(core, "        hidden: bool = False,\n        deprecated: bool | str = False,\n    ) -> None:\n        #: the name the command thinks it has.",
                           "        hidden: bool = False,\n        deprecated: bool | str = False,\n        aliases: cabc.Sequence[str] | str | None = None,\n"
                           "    ) -> None:\n        #: the name the command thinks it has.", "Command.__init__ signature")
        new = replace_once(new, "        self.hidden = hidden\n        self.deprecated = deprecated\n\n    def to_info_dict(self, ctx: Context) -> dict[str, t.Any]:",
                           "        self.hidden = hidden\n        self.deprecated = deprecated\n\n        if isinstance(aliases, str):\n            aliases = (aliases,)\n\n"
                           "        #: Alternative names a :class:`Group` also accepts for this command.\n"
                           "        self.aliases: tuple[str, ...] = tuple(aliases or ())\n\n    def to_info_dict(self, ctx: Context) -> dict[str, t.Any]:",
                           "Command.__init__ body")
        new = replace_once(new, '            "deprecated": self.deprecated,\n        }\n\n    def __repr__(self) -> str:',
                           '            "deprecated": self.deprecated,\n            **({"aliases": list(self.aliases)} if self.aliases else {}),\n'
                           '        }\n\n    def __repr__(self) -> str:', "Command.to_info_dict")
        new = replace_once(new, "        _check_nested_chain(self, name, cmd, register=True)\n        self.commands[name] = cmd\n",
                           "        _check_nested_chain(self, name, cmd, register=True)\n        self._check_aliases(name, cmd)\n        self.commands[name] = cmd\n",
                           "Group.add_command")
        new = replace_once(new, '        object if it exists or returns ``None``.\n        """\n        return self.commands.get(cmd_name)\n',
                           '        object if it exists or returns ``None``. A name that is not registered\n'
                           '        is also looked up among the commands\' :attr:`~Command.aliases`.\n        """\n'
                           "        cmd = self.commands.get(cmd_name)\n\n        if cmd is None:\n            name = self._resolve_alias(cmd_name)\n\n"
                           "            if name is not None:\n                cmd = self.commands[name]\n\n        return cmd\n", "Group.get_command")
        new = replace_once(new, "            if cmd.hidden:\n                continue\n\n            commands.append((subcommand, cmd))\n",
                           "            if cmd.hidden:\n                continue\n\n            if cmd.aliases:\n"
                           "                subcommand = f\"{subcommand} ({', '.join(cmd.aliases)})\"\n\n            commands.append((subcommand, cmd))\n",
                           "Group.format_commands")
        new = replace_once(new, "            cmd_name = ctx.token_normalize_func(cmd_name)\n            cmd = self.get_command(ctx, cmd_name)\n\n",
                           "            cmd_name = ctx.token_normalize_func(cmd_name)\n            cmd = self.get_command(ctx, cmd_name)\n\n"
                           "        # An alias resolves to the name the command is registered under, so\n"
                           "        # ``ctx.invoked_subcommand`` and the sub-context use the real name.\n"
                           "        if cmd_name not in self.commands:\n"
                           "            cmd_name = self._resolve_alias(cmd_name) or cmd_name\n\n", "Group.resolve_command")
        methods = '''    def _resolve_alias(self, cmd_name: str) -> str | None:
        """Return the registered name of the command that has ``cmd_name`` as
        an alias, or ``None``.
        """
        for name, command in self.commands.items():
            for alias in getattr(command, "aliases", ()):
                if alias__F__ == cmd_name__F__:
                    return name

        return None

    def _check_aliases(self, name: str, cmd: Command) -> None:
        """Raise :exc:`ValueError` if registering ``cmd`` as ``name`` would make
        a command name or alias ambiguous.
        """
        for other_name, other in self.commands.items():
            if other_name == name:
                continue

            other_aliases = __OTHER_ALIASES__

            for alias in getattr(cmd, "aliases", ()):
                if __CLASH__:
                    raise ValueError(
                        f"Alias {alias!r} of command {name!r} is already used"
                        f" by command {other_name!r}."
                    )

            if name__F__ in other_aliases:
                raise ValueError(
                    f"Command name {name!r} is already an alias of command"
                    f" {other_name!r}."
                )
'''.replace("__OTHER_ALIASES__", (
            "[\n                alias.casefold() for alias in getattr(other, \"aliases\", ())\n            ]" if p["ignore_case"]
            else "list(getattr(other, \"aliases\", ()))")).replace("__CLASH__", (
            "(\n                    alias.casefold() == other_name.casefold()\n                    or alias.casefold() in other_aliases\n                )"
            if p["ignore_case"] else "alias == other_name or alias in other_aliases")).replace("__F__", fold)
        new = insert_method_before(new, "Group", "get_command", methods)
        tests = _dedent(r'''
            import click
            import pytest
            from click.testing import CliRunner


            def make_cli():
                @click.group()
                def cli():
                    pass

                @cli.command(aliases=["d", "dep"])
                @click.option("--env", default="staging")
                def deploy(env):
                    """Deploy the application."""
                    click.echo(f"deploying to {env}")

                @cli.command()
                def status():
                    """Show the status."""
                    click.echo("all good")

                return cli


            def test_every_alias_runs_the_command():
                for name in ("deploy", "d", "dep"):
                    result = CliRunner().invoke(make_cli(), [name, "--env", "prod"])
                    assert result.exit_code == 0, result.output
                    assert result.output == "deploying to prod\n"


            def test_commands_without_aliases_work_as_before():
                cli = make_cli()
                assert cli.commands["status"].aliases == ()
                assert CliRunner().invoke(cli, ["status"]).output == "all good\n"
                assert sorted(cli.commands) == ["deploy", "status"]


            def test_unknown_names_are_still_errors():
                result = CliRunner().invoke(make_cli(), ["depl"])
                assert result.exit_code == 2
                assert "No such command 'depl'" in result.output


            def test_invoked_subcommand_is_the_real_name():
                seen = []

                @click.group()
                @click.pass_context
                def cli(ctx):
                    seen.append(ctx.invoked_subcommand)

                @cli.command(aliases=["b"])
                @click.pass_context
                def build(ctx):
                    seen.append(ctx.info_name)

                result = CliRunner().invoke(cli, ["b"])
                assert result.exit_code == 0, result.output
                assert seen == ["build", "build"]


            def test_help_through_an_alias_shows_the_real_command_path():
                result = CliRunner().invoke(make_cli(), ["d", "--help"])
                assert result.exit_code == 0
                assert result.output.startswith("Usage: cli deploy [OPTIONS]")


            def test_group_help_lists_aliases_after_the_name():
                result = CliRunner().invoke(make_cli(), ["--help"])
                assert "  deploy (d, dep)  Deploy the application.\n" in result.output
                assert "  status           Show the status.\n" in result.output
                rows = [line.split()[0] for line in result.output.split("Commands:")[1].splitlines() if line.strip()]
                assert rows == ["deploy", "status"]


            def test_aliases_work_in_chained_groups():
                @click.group(chain=True)
                def cli():
                    pass

                @cli.command(aliases=["b"])
                def build():
                    click.echo("build")

                @cli.command("test", aliases=["t"])
                def run_tests():
                    click.echo("test")

                result = CliRunner().invoke(cli, ["b", "t", "build"])
                assert result.exit_code == 0, result.output
                assert result.output == "build\ntest\nbuild\n"


            def test_alias_clashing_with_a_command_name_is_rejected():
                cli = make_cli()
                with pytest.raises(ValueError) as exc:
                    cli.add_command(click.Command("destroy", aliases=["status"]))
                assert str(exc.value) == "Alias 'status' of command 'destroy' is already used by command 'status'."
                assert "destroy" not in cli.commands


            def test_alias_clashing_with_another_alias_is_rejected():
                cli = make_cli()
                with pytest.raises(ValueError) as exc:

                    @cli.command(aliases=["dep"])
                    def depot():
                        pass

                assert str(exc.value) == "Alias 'dep' of command 'depot' is already used by command 'deploy'."
                assert "depot" not in cli.commands


            def test_name_clashing_with_an_alias_is_rejected():
                cli = make_cli()
                with pytest.raises(ValueError) as exc:
                    cli.add_command(click.Command("d"))
                assert str(exc.value) == "Command name 'd' is already an alias of command 'deploy'."


            def test_re_registering_a_name_replaces_the_command_and_its_aliases():
                cli = make_cli()
                cli.add_command(click.Command("deploy", aliases=["d"], callback=lambda: click.echo("v2")))
                assert CliRunner().invoke(cli, ["d"]).output == "v2\n"
                result = CliRunner().invoke(cli, ["dep"])
                assert result.exit_code == 2
                assert "No such command 'dep'" in result.output


            def test_a_single_string_is_one_alias():
                assert click.Command("deploy", aliases="dep").aliases == ("dep",)
                assert click.Command("deploy", aliases=["d", "dep"]).aliases == ("d", "dep")


            def test_info_dict_lists_aliases_only_when_set():
                cli = make_cli()
                with click.Context(cli) as ctx:
                    info = cli.to_info_dict(ctx)
                assert info["commands"]["deploy"]["aliases"] == ["d", "dep"]
                assert "aliases" not in info["commands"]["status"]
                assert sorted(info["commands"]) == ["deploy", "status"]
            __CASETESTS__''')
        if p["ignore_case"]:
            case_tests = r'''

            def test_aliases_ignore_case():
                result = CliRunner().invoke(make_cli(), ["DEP", "--env", "prod"])
                assert result.exit_code == 0, result.output
                assert result.output == "deploying to prod\n"
                assert CliRunner().invoke(make_cli(), ["D"]).output == "deploying to staging\n"


            def test_command_names_stay_case_sensitive():
                result = CliRunner().invoke(make_cli(), ["DEPLOY"])
                assert result.exit_code == 2
                assert "No such command 'DEPLOY'" in result.output


            def test_clashes_are_detected_ignoring_case():
                cli = make_cli()
                with pytest.raises(ValueError) as exc:
                    cli.add_command(click.Command("destroy", aliases=["D"]))
                assert str(exc.value) == "Alias 'D' of command 'destroy' is already used by command 'deploy'."
                with pytest.raises(ValueError) as exc:
                    cli.add_command(click.Command("dEp"))
                assert str(exc.value) == "Command name 'dEp' is already an alias of command 'deploy'."
'''
        else:
            case_tests = r'''

            def test_aliases_are_case_sensitive():
                result = CliRunner().invoke(make_cli(), ["DEP"])
                assert result.exit_code == 2
                assert "No such command 'DEP'" in result.output


            def test_aliases_differing_only_in_case_are_distinct():
                cli = make_cli()
                cli.add_command(click.Command("destroy", aliases=["D"], callback=lambda: click.echo("destroying")))
                cli.add_command(click.Command("dEp", callback=lambda: click.echo("dep command")))
                assert CliRunner().invoke(cli, ["D"]).output == "destroying\n"
                assert CliRunner().invoke(cli, ["d"]).output == "deploying to staging\n"
                assert CliRunner().invoke(cli, ["dEp"]).output == "dep command\n"
'''
        tests = tests.replace("__CASETESTS__", textwrap.dedent(case_tests))
        case_rule = ("Alias matching **ignores case**: `tool DEP` and `tool D` run `deploy` too. Clash detection uses the same "
                     "rule, so an alias `D` clashes with an existing alias `d`. Command **names** stay case-sensitive "
                     "(`tool DEPLOY` is still an unknown command)." if p["ignore_case"] else
                     "Alias matching is **case-sensitive**, exactly like command names: `tool DEP` is an unknown command, "
                     "and aliases (or names) that differ only in case, such as `D` and `d`, do not clash.")
        instruction = _dedent(f'''
            # Command aliases

            Large command-line tools give their most used subcommands short names — `git co`, `kubectl get po`. In click
            today an author has to subclass `Group` and override `get_command` to get that. Add first-class aliases.

            ## Requirements

            - `click.Command` (and therefore `@click.command`, `@group.command` and `click.Group`) accepts a new keyword
              argument `aliases: Sequence[str] | str | None = None`. A single string means one alias. Store it on the
              command as a **tuple** attribute `aliases` (an empty tuple when not given).
            - A `Group` resolves a subcommand name that is not registered by looking it up among the aliases of its
              commands (`Group.get_command` returns that command). This works in chained groups too.
            - {case_rule}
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
        ''')
        ic = p["ignore_case"]
        return Feature(self.slug + ("-icase" if ic else ""), self.family,
                       f"Command aliases ({'case-insensitive' if ic else 'case-sensitive'} matching)",
                       "Subcommands can be invoked by short alternative names",
                       {"src/click/core.py": new}, instruction, "test_tf_command_aliases", tests,
                       ["subcommand resolution", "canonical-name rewrite", "help listing", "clash detection (ValueError)",
                        "chained groups", "case-matching rule", "aliases listed in info dict when set"],
                       ["click.Command(..., aliases=None)", "click.Group.get_command (alias lookup)"], p, "hard")


# =====================================================================================================================
class NoColor:
    slug, family = "no-color", "environment-behaviour"
    symbols = [r"NO_COLOR", r"FORCE_COLOR"]

    def variants(self):
        # Rule change between variants: does FORCE_COLOR (force-color.org) force colour on non-terminals?
        return [{"force_color": False}, {"force_color": True}]

    def build(self, repo: Path, p: dict) -> Feature:
        fc = p["force_color"]
        glob = _read(repo, "src/click/globals.py")
        new = replace_once(glob, "from __future__ import annotations\n\nimport typing as t\n",
                           "from __future__ import annotations\n\nimport os\nimport typing as t\n", "globals imports")
        doc_extra = (" A\n    non-empty ``NO_COLOR`` environment variable (https://no-color.org) then\n    turns color off, and a "
                     "non-empty ``FORCE_COLOR`` turns it on.\n" if fc else
                     " A\n    non-empty ``NO_COLOR`` environment variable (https://no-color.org) then\n    turns color off.\n")
        new = replace_once(new, "    value is passed it's returned unchanged, otherwise it's looked up from\n    the current context.\n    \"\"\"\n",
                           "    value is passed it's returned unchanged, otherwise it's looked up from\n    the current context." + doc_extra + "    \"\"\"\n",
                           "resolve_color_default docstring")
        force = "    if os.environ.get(\"FORCE_COLOR\"):\n        return True\n\n" if fc else ""
        new = replace_once(new, "    if ctx is not None:\n        return ctx.color\n\n    return None\n",
                           "    if ctx is not None and ctx.color is not None:\n        return ctx.color\n\n"
                           "    if os.environ.get(\"NO_COLOR\"):\n        return False\n\n" + force + "    return None\n",
                           "resolve_color_default body")
        tests = _dedent(r'''
            import io

            import click
            import pytest
            from click.testing import CliRunner

            RED = click.style("alert", fg="red")
            PLAIN = "alert\nnote\n"


            class Terminal(io.StringIO):
                def isatty(self):
                    return True


            @pytest.fixture(autouse=True)
            def clean_environment(monkeypatch):
                monkeypatch.delenv("NO_COLOR", raising=False)
                monkeypatch.delenv("FORCE_COLOR", raising=False)


            def make_cli(**settings):
                @click.command(context_settings=settings)
                def cli():
                    click.echo(RED)
                    click.secho("note", fg="blue")

                return cli


            def run(env=None, **settings):
                result = CliRunner().invoke(make_cli(**settings), [], color=True, env=env or {})
                assert result.exit_code == 0, result.output
                return result.output


            def echo_to(stream, **kwargs):
                click.echo(RED, file=stream, **kwargs)
                return stream.getvalue()


            def test_no_color_strips_styles():
                assert run({"NO_COLOR": "1"}) == PLAIN


            def test_any_non_empty_value_disables_color():
                for value in ("1", "true", "0", "no", "anything"):
                    assert run({"NO_COLOR": value}) == PLAIN


            def test_unset_or_empty_no_color_keeps_color():
                assert run() == f"{RED}\n" + click.style("note", fg="blue") + "\n"
                assert run({"NO_COLOR": ""}) == run()
                assert run({"NO_COLOR": "1"}) == PLAIN


            def test_explicit_color_argument_wins():
                @click.command()
                def cli():
                    click.echo(RED, color=True)
                    click.echo(RED)

                result = CliRunner().invoke(cli, [], color=True, env={"NO_COLOR": "1"})
                assert result.output == f"{RED}\nalert\n"


            def test_context_color_setting_wins():
                assert run({"NO_COLOR": "1"}, color=True) == run()
                assert run({"NO_COLOR": "1"}, color=False) == PLAIN
                assert run({"NO_COLOR": "1"}, color=None) == PLAIN


            def test_outside_a_command_on_a_terminal(monkeypatch):
                assert echo_to(Terminal()) == f"{RED}\n"
                monkeypatch.setenv("NO_COLOR", "1")
                assert echo_to(Terminal()) == "alert\n"
                assert echo_to(Terminal(), color=True) == f"{RED}\n"


            def test_style_itself_is_unchanged(monkeypatch):
                monkeypatch.setenv("NO_COLOR", "1")
                assert click.style("x", fg="red") == "\x1b[31mx\x1b[0m"
                assert echo_to(Terminal()) == "alert\n"


            def test_error_output_and_prompts_are_stripped_too():
                @click.command()
                def cli():
                    click.echo(RED, err=True)
                    name = click.prompt(click.style("Name", fg="green"))
                    click.echo(name)

                result = CliRunner().invoke(cli, [], input="ada\n", color=True, env={"NO_COLOR": "1"})
                assert result.exit_code == 0, result.output
                assert result.stderr == "alert\n"
                assert result.stdout == "Name: ada\nada\n"


            def test_environment_is_read_each_time(monkeypatch):
                @click.command()
                def cli():
                    click.echo(RED)
                    monkeypatch.setenv("NO_COLOR", "1")
                    click.echo(RED)

                result = CliRunner().invoke(cli, [], color=True)
                assert result.output == f"{RED}\nalert\n"
            __FORCETESTS__''')
        if fc:
            force_tests = r'''

            def test_force_color_keeps_styles_on_non_terminals(monkeypatch):
                assert echo_to(io.StringIO()) == "alert\n"
                monkeypatch.setenv("FORCE_COLOR", "1")
                assert echo_to(io.StringIO()) == f"{RED}\n"


            def test_empty_force_color_is_ignored(monkeypatch):
                monkeypatch.setenv("FORCE_COLOR", "")
                assert echo_to(io.StringIO()) == "alert\n"
                monkeypatch.setenv("FORCE_COLOR", "0")
                assert echo_to(io.StringIO()) == f"{RED}\n"


            def test_no_color_wins_over_force_color():
                assert run({"NO_COLOR": "1", "FORCE_COLOR": "1"}) == PLAIN


            def test_explicit_settings_win_over_force_color(monkeypatch):
                monkeypatch.setenv("FORCE_COLOR", "1")
                assert echo_to(io.StringIO(), color=False) == "alert\n"
                assert run({"FORCE_COLOR": "1"}, color=False) == PLAIN
                assert echo_to(io.StringIO()) == f"{RED}\n"
'''
        else:
            force_tests = r'''

            def test_force_color_is_not_supported(monkeypatch):
                monkeypatch.setenv("FORCE_COLOR", "1")
                assert echo_to(io.StringIO()) == "alert\n"
                assert run({"NO_COLOR": "1", "FORCE_COLOR": "1"}) == PLAIN
'''
        tests = tests.replace("__FORCETESTS__", textwrap.dedent(force_tests))
        force_rule = (
            "**`FORCE_COLOR`** ([force-color.org](https://force-color.org)) is supported too: when nothing above decided "
            "and `NO_COLOR` is not set (or empty), a non-empty `FORCE_COLOR` (any value, even `0`) keeps styles even when "
            "writing to a file or pipe that is not a terminal. An empty `FORCE_COLOR` is ignored. `NO_COLOR` wins when "
            "both are set." if fc else
            "`FORCE_COLOR` and other colour variables are **not** part of this change: they must have no effect.")
        priority = ("1. an explicit `color=` argument (`echo(..., color=True)`), 2. the context's `color` setting "
                    "(`context_settings={'color': ...}`) when it is not `None`, 3. `NO_COLOR`"
                    + (", 4. `FORCE_COLOR`, 5. click's existing automatic behaviour." if fc else ", 4. click's existing automatic behaviour."))
        instruction = _dedent(f'''
            # Honour the `NO_COLOR` convention

            [no-color.org](https://no-color.org) asks command-line programs to stop emitting ANSI colour when the
            `NO_COLOR` environment variable is set. click programs currently ignore it, so users who set it still get
            coloured output from `click.echo` / `click.secho`.

            ## Requirements

            - When `NO_COLOR` is set to a **non-empty** value (any value, including `0`), click strips ANSI styles from
              what `click.echo` and `click.secho` write, even on a terminal. An unset or empty `NO_COLOR` changes nothing.
            - Explicit choices still win. Whether output is coloured is decided in this order (first match wins):
              {priority}
            - {force_rule}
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
        ''')
        return Feature(self.slug + ("-force-color" if fc else ""), self.family,
                       f"Honour NO_COLOR{' and FORCE_COLOR' if fc else ''}", "Colour output respects the NO_COLOR convention",
                       {"src/click/globals.py": new}, instruction, "test_tf_no_color", tests,
                       ["environment-driven output", "precedence rules (argument > context > environment)",
                        "empty-value semantics", "terminal vs non-terminal streams"],
                       ["NO_COLOR environment variable" + (" + FORCE_COLOR" if fc else "")], p, "easy")


# =====================================================================================================================
class EnvvarSeparator:
    slug, family = "envvar-separator", "configuration-sources"
    symbols = [r"envvar_separator"]

    def variants(self):
        # Rule change between variants: are the split items cleaned up or kept exactly as written?
        return [{"strip": True}, {"strip": False}]

    def build(self, repo: Path, p: dict) -> Feature:
        strip = p["strip"]
        core = _read(repo, "src/click/core.py")
        new = replace_once(core, "        show_envvar: bool = False,\n        deprecated: bool | str = False,\n        **attrs: t.Any,\n    ) -> None:\n",
                           "        show_envvar: bool = False,\n        deprecated: bool | str = False,\n        envvar_separator: str | None = None,\n"
                           "        **attrs: t.Any,\n    ) -> None:\n", "Option.__init__ signature")
        new = insert_after(new, "        self.show_envvar = show_envvar\n",
                           "\n        if envvar_separator is not None:\n            if not envvar_separator:\n"
                           "                raise ValueError(\"'envvar_separator' cannot be an empty string.\")\n\n"
                           "            if self.is_flag or (self.nargs == 1 and not self.multiple):\n"
                           "                raise TypeError(\n                    \"'envvar_separator' is only valid for options that take\"\n"
                           "                    \" several values ('multiple' or 'nargs' > 1).\"\n                )\n\n"
                           "        #: Splits a value read from an environment variable into items, instead\n"
                           "        #: of the type's :attr:`~click.ParamType.envvar_list_splitter`.\n"
                           "        self.envvar_separator = envvar_separator\n", "Option.__init__ body")
        new = replace_once(new, "            count=self.count,\n            hidden=self.hidden,\n        )\n        return info_dict\n",
                           "            count=self.count,\n            hidden=self.hidden,\n        )\n        if self.envvar_separator is not None:\n"
                           "            info_dict[\"envvar_separator\"] = self.envvar_separator\n        return info_dict\n", "Option.to_info_dict")
        split = ("[\n                    item.strip()\n                    for item in rv.split(self.envvar_separator)\n"
                 "                    if item.strip()\n                ]" if strip else "rv.split(self.envvar_separator)")
        new = replace_once(new, "        if value_depth > 0:\n            multi_rv = self.type.split_envvar_value(rv)\n",
                           "        if value_depth > 0:\n            if self.envvar_separator is not None:\n"
                           f"                multi_rv = {split}\n            else:\n                multi_rv = self.type.split_envvar_value(rv)\n",
                           "Option.value_from_envvar")
        tests = _dedent(r'''
            import click
            import pytest
            from click.testing import CliRunner


            def make_cli(**settings):
                @click.command(context_settings=settings)
                @click.option("--tag", "tags", multiple=True, envvar="APP_TAGS", envvar_separator=",")
                @click.option("--size", nargs=2, type=int, envvar="APP_SIZE", envvar_separator="x")
                @click.option("--label", "labels", multiple=True, envvar_separator=";")
                def cli(tags, size, labels):
                    click.echo(f"tags={list(tags)} size={size} labels={list(labels)}")

                return cli


            def run(env, args=(), **settings):
                result = CliRunner().invoke(make_cli(**settings), list(args), env=env)
                assert result.exit_code == 0, result.output
                return result.output.strip()


            def test_multiple_option_splits_on_the_separator():
                assert run({"APP_TAGS": "red,green,blue"}) == "tags=['red', 'green', 'blue'] size=None labels=[]"


            def test_whitespace_no_longer_splits():
                assert run({"APP_TAGS": "dark red,light blue"}) == "tags=['dark red', 'light blue'] size=None labels=[]"


            def test_nargs_option_splits_on_the_separator():
                assert run({"APP_SIZE": "3x4"}) == "tags=[] size=(3, 4) labels=[]"


            def test_separator_replaces_the_types_own_splitter():
                @click.command()
                @click.option("--path", "paths", multiple=True, type=click.Path(), envvar="APP_PATHS", envvar_separator=",")
                def cli(paths):
                    click.echo(repr(paths))

                result = CliRunner().invoke(cli, [], env={"APP_PATHS": "a/b,c/d"})
                assert result.output.strip() == "('a/b', 'c/d')"


            def test_multiple_with_nargs_batches_after_splitting():
                @click.command()
                @click.option("--point", "points", multiple=True, nargs=2, type=int, envvar="APP_POINTS", envvar_separator=",")
                def cli(points):
                    click.echo(repr(points))

                result = CliRunner().invoke(cli, [], env={"APP_POINTS": "1,2,3,4"})
                assert result.output.strip() == "((1, 2), (3, 4))"


            def test_auto_envvar_prefix_uses_the_separator():
                assert run({"APP_LABELS": "x;y"}, auto_envvar_prefix="APP") == "tags=[] size=None labels=['x', 'y']"


            def test_command_line_values_are_never_split():
                assert run({"APP_TAGS": "a,b"}, ["--tag", "c,d"]) == "tags=['c,d'] size=None labels=[]"


            def test_empty_separator_is_rejected():
                with pytest.raises(ValueError) as exc:
                    click.Option(["--a"], multiple=True, envvar_separator="")
                assert str(exc.value) == "'envvar_separator' cannot be an empty string."


            def test_single_value_options_reject_a_separator():
                expected = "'envvar_separator' is only valid for options that take several values ('multiple' or 'nargs' > 1)."
                for kwargs in ({}, {"is_flag": True}, {"count": True}):
                    with pytest.raises(TypeError) as exc:
                        click.Option(["--a"], envvar_separator=",", **kwargs)
                    assert str(exc.value) == expected
                assert click.Option(["--a"], multiple=True, envvar_separator=",").envvar_separator == ","
                assert click.Option(["--a"], nargs=2, envvar_separator=",").envvar_separator == ","
                assert click.Option(["--a"], multiple=True).envvar_separator is None


            def test_info_dict_lists_the_separator_only_when_set():
                assert click.Option(["--a"], multiple=True, envvar_separator=",").to_info_dict()["envvar_separator"] == ","
                assert "envvar_separator" not in click.Option(["--a"], multiple=True).to_info_dict()
            __STRIPTESTS__''')
        if strip:
            strip_tests = r'''

            def test_items_are_stripped_and_empty_items_dropped():
                assert run({"APP_TAGS": " red , ,green ,,"}) == "tags=['red', 'green'] size=None labels=[]"


            def test_a_value_of_only_separators_gives_no_items():
                assert run({"APP_TAGS": " , ,"}) == "tags=[] size=None labels=[]"
                assert run({"APP_SIZE": " 3 x 4 "}) == "tags=[] size=(3, 4) labels=[]"
'''
        else:
            strip_tests = r'''

            def test_items_are_kept_exactly_as_written():
                assert run({"APP_TAGS": " red , ,green ,,"}) == "tags=[' red ', ' ', 'green ', '', ''] size=None labels=[]"


            def test_spaces_around_numbers_reach_the_type_unchanged():
                assert run({"APP_SIZE": " 3 x 4 "}) == "tags=[] size=(3, 4) labels=[]"
                result = CliRunner().invoke(make_cli(), [], env={"APP_SIZE": "3xx4"})
                assert result.exit_code == 2
'''
        tests = tests.replace("__STRIPTESTS__", textwrap.dedent(strip_tests))
        item_rule = ("Each item is **stripped of surrounding whitespace**, and items that are empty after stripping are "
                     "**dropped** (`\" red , ,green ,,\"` → `[\"red\", \"green\"]`)." if strip else
                     "Items are kept **exactly as written**: no whitespace is stripped and empty items are kept "
                     "(`\" red , ,green ,,\"` → `[\" red \", \" \", \"green \", \"\", \"\"]`); the parameter type then "
                     "converts or rejects each item as usual.")
        instruction = _dedent(f'''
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
            - {item_rule}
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
        ''')
        return Feature(self.slug + ("-strip" if strip else "-exact"), self.family,
                       f"Custom envvar separator ({'items stripped, empties dropped' if strip else 'items kept exactly'})",
                       "Multi-value options choose how environment values are split",
                       {"src/click/core.py": new}, instruction, "test_tf_envvar_separator", tests,
                       ["environment value splitting", "nargs batching", "auto_envvar_prefix", "construction-time validation",
                        "item clean-up rule", "separator listed in info dict when set"],
                       ["click.Option(..., envvar_separator=None)"], p, "medium")


# =====================================================================================================================
class CompletionDeprecated:
    slug, family = "completion-deprecated", "shell-completion"
    symbols = [r"CompletionItem\(.*deprecated", r"deprecated=bool\(", r"_arrange_deprecated"]

    def variants(self):
        # Rule change between variants: deprecated suggestions are dropped unless nothing else matches, or always kept
        # but listed after every current suggestion.
        return [{"rule": "hide"}, {"rule": "last"}]

    def build(self, repo: Path, p: dict) -> Feature:
        hide = p["rule"] == "hide"
        core = _read(repo, "src/click/core.py")
        helper = (_dedent('''
            def _arrange_deprecated(items: list[CompletionItem]) -> list[CompletionItem]:
                """Leave deprecated commands and options out of the completions,
                unless nothing else matches, so an old name can still be
                completed.

                :param items: Completions, in the order they were found.
                """
                current = [item for item in items if not item.deprecated]
                return current or items


            ''') if hide else _dedent('''
            def _arrange_deprecated(items: list[CompletionItem]) -> list[CompletionItem]:
                """Move deprecated commands and options after all other
                completions. Both groups keep the order they were found in.

                :param items: Completions, in the order they were found.
                """
                current = [item for item in items if not item.deprecated]
                return current + [item for item in items if item.deprecated]


            '''))
        new = insert_before(core, "def _check_nested_chain(\n", helper, "core helper")
        new = replace_once(new, "                    CompletionItem(name, help=param.help)\n",
                           "                    CompletionItem(\n                        name,\n                        help=param.help,\n"
                           "                        deprecated=bool(param.deprecated),\n                    )\n", "option completion items")
        new = replace_once(new, "                results.extend(\n                    CompletionItem(name, help=command.get_short_help_str())\n",
                           "                results.extend(\n                    CompletionItem(\n                        name,\n"
                           "                        help=command.get_short_help_str(),\n"
                           "                        deprecated=bool(command.deprecated),\n                    )\n", "chained sibling items")
        new = replace_once(new, "        return results\n\n    @t.overload\n    def main(\n",
                           "        return _arrange_deprecated(results)\n\n    @t.overload\n    def main(\n", "Command.shell_complete return")
        new = replace_once(new, "        results = [\n            CompletionItem(name, help=command.get_short_help_str())\n"
                                "            for name, command in _complete_visible_commands(ctx, incomplete)\n        ]\n"
                                "        results.extend(super().shell_complete(ctx, incomplete))\n        return results\n",
                           "        results = [\n            CompletionItem(\n                name,\n                help=command.get_short_help_str(),\n"
                           "                deprecated=bool(command.deprecated),\n            )\n"
                           "            for name, command in _complete_visible_commands(ctx, incomplete)\n        ]\n"
                           "        results.extend(super().shell_complete(ctx, incomplete))\n        return _arrange_deprecated(results)\n",
                           "Group.shell_complete")
        tests = _dedent(r'''
            import click
            from click.shell_completion import ShellComplete


            def complete(cli, args, incomplete):
                return ShellComplete(cli, {}, cli.name, "_CLI_COMPLETE").get_completions(args, incomplete)


            def values(cli, args, incomplete):
                return [item.value for item in complete(cli, args, incomplete)]


            def make_group(chain=False):
                @click.group(chain=chain)
                def cli():
                    pass

                @cli.command(help="Start the service.")
                def start():
                    pass

                @cli.command(help="Show the status.")
                def status():
                    pass

                @cli.command(help="Stop the service.")
                def stop():
                    pass

                @cli.command(help="Old name for start.", deprecated="Use 'start'.")
                def begin():
                    pass

                @cli.command(help="Old launcher.", deprecated=True)
                def launch():
                    pass

                @cli.command(deprecated=True, hidden=True)
                def secret():
                    pass

                return cli


            def make_command():
                @click.command()
                @click.option("--name", help="Your name.")
                @click.option("--label", help="Old name for --name.", deprecated=True)
                @click.option("--level", type=int)
                @click.option("--colour/--no-colour", deprecated="Use NO_COLOR.")
                @click.option("--token", hidden=True, deprecated=True)
                def cmd(name, label, level, colour, token):
                    pass

                return cmd


            def by_value(cli, args, incomplete):
                return {item.value: item for item in complete(cli, args, incomplete)}


            def test_items_say_whether_they_are_deprecated():
                items = by_value(make_group(), [], "") | by_value(make_group(), [], "b") | by_value(make_group(), [], "l")
                assert items["begin"].deprecated is True and items["launch"].deprecated is True
                assert items["start"].deprecated is False and items["stop"].deprecated is False
                opts = by_value(make_command(), [], "--n") | by_value(make_command(), [], "--la")
                assert opts["--name"].deprecated is False and opts["--label"].deprecated is True


            def test_help_text_keeps_the_deprecated_label():
                begin = by_value(make_group(), [], "b")["begin"]
                assert begin.deprecated is True
                assert begin.help == "Old name for start. (DEPRECATED: Use 'start'.)"
                assert by_value(make_group(), [], "st")["start"].help == "Start the service."


            def test_hidden_items_are_never_offered():
                assert [item.deprecated for item in complete(make_group(), [], "s")] == [False, False, False]
                assert "secret" not in values(make_group(), [], "")
                assert values(make_group(), [], "se") == []
                assert values(make_command(), [], "--t") == []


            def test_an_old_name_still_completes_when_nothing_else_matches():
                assert [item.deprecated for item in complete(make_group(), [], "b")] == [True]
                assert values(make_group(), [], "b") == ["begin"]
                assert values(make_group(), [], "la") == ["launch"]
                assert values(make_command(), [], "--la") == ["--label"]
                assert values(make_command(), [], "--no") == ["--no-colour"]


            def test_used_options_and_argument_values_are_unchanged():
                assert "--level" not in values(make_command(), ["--level", "1"], "--l")
                assert by_value(make_command(), ["--level", "1"], "--n")["--name"].deprecated is False

                @click.command()
                @click.argument("mode", type=click.Choice(["old", "new"]))
                def cmd(mode):
                    pass

                assert values(cmd, [], "") == ["old", "new"]


            def test_deprecated_commands_still_run():
                assert by_value(make_group(), [], "la")["launch"].deprecated is True
                result = click.testing.CliRunner().invoke(make_group(), ["begin"])
                assert result.exit_code == 0
            __RULETESTS__''')
        if hide:
            rule_tests = r'''

            def test_deprecated_commands_are_left_out():
                assert values(make_group(), [], "") == ["start", "status", "stop"]
                assert values(make_group(), [], "s") == ["start", "status", "stop"]


            def test_deprecated_options_are_left_out():
                assert values(make_command(), [], "--") == ["--name", "--level", "--help"]
                assert values(make_command(), [], "--l") == ["--level"]
                assert values(make_command(), [], "--c") == ["--colour"]


            def test_chained_siblings_follow_the_same_rule():
                got = values(make_group(chain=True), ["start"], "")
                assert "stop" in got and "status" in got
                assert "begin" not in got and "launch" not in got
'''
        else:
            rule_tests = r'''

            def test_deprecated_commands_come_last():
                assert values(make_group(), [], "") == ["start", "status", "stop", "begin", "launch"]
                assert values(make_group(), [], "s") == ["start", "status", "stop"]


            def test_deprecated_options_come_last():
                assert values(make_command(), [], "--") == ["--name", "--level", "--help", "--label", "--colour", "--no-colour"]
                assert values(make_command(), [], "--l") == ["--level", "--label"]


            def test_chained_siblings_follow_the_same_rule():
                got = values(make_group(chain=True), ["start"], "")
                assert got[-2:] == ["begin", "launch"]
                assert "stop" in got and "status" in got
'''
        tests = tests.replace("__RULETESTS__", textwrap.dedent(rule_tests))
        rule = ("**Deprecated commands and options are left out of the suggestions** (like hidden ones), **unless nothing "
                "else matches** what the user has typed so far. Then the deprecated matches are offered, so an old name can "
                "still be completed. The rule applies to the whole list of suggestions." if hide else
                "**Deprecated commands and options are still suggested, but after every current suggestion.** Current "
                "items keep their usual order, and so do the deprecated ones among themselves.")
        instruction = _dedent(f'''
            # Shell completion should not push users towards deprecated commands and options

            click can mark commands and options as deprecated (`deprecated=True` or a message string). `--help` labels
            them, and using them prints a warning. But shell completion (`ShellComplete.get_completions`, used by
            `_PROG_COMPLETE` for bash, zsh and fish) still suggests them exactly like current ones, in the middle of the
            list. Users keep tab-completing their way into names the program is trying to retire.

            ## Requirements

            - Applies to completion of **subcommand names** of a group (including sibling commands of a chained group)
              and of **option names** (`--name`, and secondary names such as `--no-colour`).
            - {rule}
            - Every command and option suggestion carries metadata saying whether it is deprecated:
              `item.deprecated` is `True` for deprecated ones and `False` for the rest. Completion items for parameter
              values (for example `Choice` values) are not affected.
            - The help text shown next to a suggestion is unchanged (deprecated items keep their `(DEPRECATED…)` label).
            - Hidden commands and options are still never suggested, deprecated or not. Options already given on the
              command line are still left out as before.
            - Deprecated commands and options keep working when used.

            ## Example

            A group has `start`, `status`, `stop` and a deprecated `begin`:

            ```console
            $ mytool <TAB>     # {"start  status  stop" if hide else "start  status  stop  begin"}
            $ mytool b<TAB>    # begin
            ```

            ## Constraints

            Only click's completion of command and option names changes; all existing tests must keep passing.
        ''')
        return Feature(self.slug + ("-hide" if hide else "-last"), self.family,
                       "Deprecated commands and options in shell completion",
                       "Shell completion treats deprecated commands and options differently",
                       {"src/click/core.py": new}, instruction, "test_tf_completion_deprecated", tests,
                       ["shell completion of commands and options", "deprecation metadata",
                        "fallback when nothing else matches" if hide else "stable ordering rule", "chained groups"],
                       ["CompletionItem.deprecated metadata"], p, "medium")


# =====================================================================================================================
class InterruptExitCode:
    slug, family = "interrupt-exit-code", "exit-status"
    symbols = [r"\binterrupted\b", r"interrupt_exit_code"]

    def variants(self):
        # Rule change between variants: an opted-in program still prints "Aborted!" on Ctrl+C, or exits quietly.
        return [{"message": True}, {"message": False}]

    def build(self, repo: Path, p: dict) -> Feature:
        msg = p["message"]
        exc = _read(repo, "src/click/exceptions.py")
        exc = replace_once(exc, 'class Abort(RuntimeError):\n    """An internal signalling exception that signals Click to abort."""\n',
                           'class Abort(RuntimeError):\n    """An internal signalling exception that signals Click to abort.\n\n'
                           '    :param interrupted: The user interrupted the program (Ctrl+C), as\n'
                           '        opposed to declining a confirmation or closing the input.\n    """\n\n'
                           '    def __init__(self, *args: t.Any, interrupted: bool = False) -> None:\n'
                           '        super().__init__(*args)\n        self.interrupted = interrupted\n', "Abort class")
        term = _read(repo, "src/click/termui.py")
        term = replace_once(term, "            return _readline_prompt(f, text, err)\n        except (KeyboardInterrupt, EOFError):\n",
                            "            return _readline_prompt(f, text, err)\n        except (KeyboardInterrupt, EOFError) as e:\n", "prompt except")
        term = replace_once(term, "            if hide_input:\n                echo(None, err=err)\n            raise Abort() from None\n",
                            "            if hide_input:\n                echo(None, err=err)\n"
                            "            raise Abort(interrupted=isinstance(e, KeyboardInterrupt)) from None\n", "prompt raise")
        term = replace_once(term, "            value = _readline_prompt(visible_prompt_func, prompt, err).lower().strip()\n"
                                  "        except (KeyboardInterrupt, EOFError):\n            raise Abort() from None\n",
                            "            value = _readline_prompt(visible_prompt_func, prompt, err).lower().strip()\n"
                            "        except (KeyboardInterrupt, EOFError) as e:\n"
                            "            raise Abort(interrupted=isinstance(e, KeyboardInterrupt)) from None\n", "confirm")
        core = _read(repo, "src/click/core.py")
        core = replace_once(core, "                        by using a string as the value.\n\n    .. versionchanged:: 8.2\n"
                                  "        This is the base class for all commands, not ``BaseCommand``.\n",
                            "                        by using a string as the value.\n"
                            "    :param interrupt_exit_code: the exit status when the user\n"
                            "                                interrupts the program with Ctrl+C. Only\n"
                            "                                the command whose ``main`` runs uses it.\n"
                            "                                ``None`` keeps the default status 1.\n\n"
                            "    .. versionchanged:: 8.2\n"
                            "        This is the base class for all commands, not ``BaseCommand``.\n", "Command docstring")
        core = replace_once(core, "    hidden: bool\n    deprecated: bool | str\n\n    def __init__(\n",
                            "    hidden: bool\n    deprecated: bool | str\n    interrupt_exit_code: int | None\n\n    def __init__(\n",
                            "Command annotations")
        core = replace_once(core, "        hidden: bool = False,\n        deprecated: bool | str = False,\n    ) -> None:\n"
                                  "        #: the name the command thinks it has.",
                            "        hidden: bool = False,\n        deprecated: bool | str = False,\n"
                            "        interrupt_exit_code: int | None = None,\n    ) -> None:\n"
                            "        #: the name the command thinks it has.", "Command signature")
        core = replace_once(core, "        self.hidden = hidden\n        self.deprecated = deprecated\n\n    def to_info_dict(",
                            "        self.hidden = hidden\n        self.deprecated = deprecated\n"
                            "        self.interrupt_exit_code = interrupt_exit_code\n\n    def to_info_dict(", "Command attributes")
        cond_abort = "                if e.interrupted and self.interrupt_exit_code is not None:\n"
        cond_kbd = ("                if (\n                    isinstance(e, KeyboardInterrupt)\n"
                    "                    and self.interrupt_exit_code is not None\n                ):\n")
        then = "                    exit_code = self.interrupt_exit_code\n"
        tail = ("\n                report = _echo_aborted\n" if msg else
                "                else:\n                    report = _echo_aborted\n")
        core = replace_once(core, "            except Abort:\n                if not standalone_mode:\n                    raise\n\n"
                                  "                report = _echo_aborted\n",
                            "            except Abort as e:\n                if not standalone_mode:\n                    raise\n\n"
                            + cond_abort + then + tail, "main Abort handler")
        core = replace_once(core, "                if not standalone_mode:\n                    raise Abort() from e\n\n"
                                  "                report = _echo_aborted\n",
                            "                if not standalone_mode:\n                    abort = Abort()\n"
                            "                    abort.interrupted = isinstance(e, KeyboardInterrupt)\n"
                            "                    raise abort from e\n\n"
                            + cond_kbd + then + tail, "main interrupt handler")
        tests = _dedent(r'''
            import io

            import click
            import pytest
            from click.testing import CliRunner

            ABORTED = "Aborted!\n"


            class CtrlC(io.BytesIO):
                """Standard input where the user presses Ctrl+C instead of typing."""

                def read(self, size=-1):
                    if size == 0:
                        return b""
                    raise KeyboardInterrupt

                def read1(self, size=-1):
                    return self.read(size)

                def readline(self, size=-1):
                    raise KeyboardInterrupt

                def readinto(self, b):
                    raise KeyboardInterrupt

                readinto1 = readinto


            def command(body, code=130):
                @click.command(interrupt_exit_code=code)
                def cli():
                    body()

                return cli


            def run(body, code=130, **kwargs):
                return CliRunner().invoke(command(body, code), [], **kwargs)


            def interrupt():
                raise KeyboardInterrupt


            def test_abort_records_whether_it_was_an_interrupt():
                assert click.Abort().interrupted is False
                e = click.Abort("stopped", interrupted=True)
                assert e.interrupted is True and str(e) == "stopped" and isinstance(e, RuntimeError)


            def test_ctrl_c_in_a_command_uses_the_configured_status():
                assert run(interrupt).exit_code == 130
                assert run(interrupt, code=75).exit_code == 75


            def test_without_the_setting_nothing_changes():
                assert click.Command("plain").interrupt_exit_code is None
                result = run(interrupt, code=None)
                assert result.exit_code == 1 and result.stderr == "\n" + ABORTED
                result = run(lambda: click.prompt("Name"), code=None, input=CtrlC())
                assert result.exit_code == 1 and result.stderr == ABORTED


            def test_the_program_entry_point_decides():
                @click.group(interrupt_exit_code=130)
                def cli():
                    pass

                @cli.command()
                def sub():
                    raise KeyboardInterrupt

                @click.group()
                def plain():
                    pass

                @plain.command(interrupt_exit_code=130)
                def other():
                    raise KeyboardInterrupt

                assert CliRunner().invoke(cli, ["sub"]).exit_code == 130
                assert CliRunner().invoke(plain, ["other"]).exit_code == 1


            def test_ctrl_c_at_a_prompt():
                assert run(lambda: click.prompt("Name"), input=CtrlC()).exit_code == 130


            def test_ctrl_c_at_a_hidden_prompt():
                assert run(lambda: click.prompt("Password", hide_input=True), input=CtrlC()).exit_code == 130


            def test_ctrl_c_at_a_confirmation():
                assert run(lambda: click.confirm("Continue?"), input=CtrlC()).exit_code == 130


            def test_ctrl_c_at_an_option_prompt():
                @click.command(interrupt_exit_code=130)
                @click.option("--name", prompt="Name")
                def cli(name):
                    pass

                assert CliRunner().invoke(cli, [], input=CtrlC()).exit_code == 130


            def test_end_of_input_at_a_prompt_still_exits_1():
                result = run(lambda: click.prompt("Name"), input="")
                assert result.exit_code == 1 and result.stderr.endswith(ABORTED)
                result = run(lambda: click.prompt("Name"), input="", standalone_mode=False)
                assert isinstance(result.exception, click.Abort) and result.exception.interrupted is False


            def test_declined_confirmation_still_exits_1():
                result = run(lambda: click.confirm("Continue?", abort=True), input="n\n")
                assert result.exit_code == 1 and result.stderr == ABORTED
                result = run(lambda: click.confirm("Continue?", abort=True), input="n\n", standalone_mode=False)
                assert isinstance(result.exception, click.Abort) and result.exception.interrupted is False


            def test_explicit_abort_still_exits_1():
                def body():
                    raise click.Abort()

                assert run(body).exit_code == 1 and run(body).stderr == ABORTED
                result = run(lambda: click.get_current_context().abort())
                assert result.exit_code == 1 and result.stderr == ABORTED
                assert run(interrupt).exit_code == 130


            def test_code_can_report_an_interrupt_itself():
                def body():
                    raise click.Abort(interrupted=True)

                assert run(body).exit_code == 130
                assert run(body, code=None).exit_code == 1


            def test_other_exit_codes_are_unchanged():
                def usage():
                    raise click.UsageError("bad")

                def failure():
                    raise click.ClickException("bad")

                assert run(usage).exit_code == 2
                assert run(failure).exit_code == 1
                assert run(lambda: click.get_current_context().exit(3)).exit_code == 3
                assert run(lambda: None).exit_code == 0
                assert run(interrupt).exit_code == 130


            def test_outside_standalone_mode_the_abort_says_why():
                with pytest.raises(click.Abort) as info:
                    command(interrupt).main([], standalone_mode=False)
                assert info.value.interrupted is True
                assert isinstance(info.value.__cause__, KeyboardInterrupt)

                def eof():
                    raise EOFError

                with pytest.raises(click.Abort) as info:
                    command(eof).main([], standalone_mode=False)
                assert info.value.interrupted is False
            __MSGTESTS__''')
        if msg:
            msg_tests = r'''

            def test_ctrl_c_still_reports_aborted():
                result = run(interrupt)
                assert result.exit_code == 130 and result.stderr == "\n" + ABORTED
                assert run(lambda: click.prompt("Name"), input=CtrlC()).stderr == ABORTED
'''
        else:
            msg_tests = r'''

            def test_ctrl_c_exits_quietly():
                result = run(interrupt)
                assert result.exit_code == 130 and result.stderr == "\n"
                assert run(lambda: click.prompt("Name"), input=CtrlC()).stderr == ""
                assert run(lambda: click.confirm("Continue?"), input=CtrlC()).stderr == ""
'''
        tests = tests.replace("__MSGTESTS__", textwrap.dedent(msg_tests))
        message_rule = ("click still writes `Aborted!` to standard error, exactly as today; only the exit status changes."
                        if msg else
                        "When the setting applies, Ctrl+C exits **quietly**: click does not write `Aborted!` (the blank "
                        "line that closes the terminal's `^C` echo, written when the interrupt reaches the command itself, "
                        "stays). Other aborts still write `Aborted!`.")
        instruction = _dedent(f'''
            # Let a program choose its exit status for Ctrl+C

            Shells, `make` and most Unix tools report an interrupted program with exit status **130** (128 + SIGINT).
            A click program always exits with **1**, the same status as any other failure, so scripts and CI cannot
            tell "the user pressed Ctrl+C" apart from "the command failed". Changing the default would break programs
            that rely on it, so this is opt-in.

            ## Requirements

            - `click.Command` (and so `click.Group` and the `@click.command` / `@click.group` decorators) accepts a
              new keyword argument `interrupt_exit_code: int | None = None`, stored as the attribute of the same name.
            - When it is set on the command whose `main()` runs (the program's entry point; for a group, the group
              itself, not its subcommands), a Ctrl+C (`KeyboardInterrupt`) exits with that status in standalone mode.
              This covers Ctrl+C while the command runs and while `click.prompt` (visible or hidden input, including
              option prompts) or `click.confirm` is waiting for an answer.
            - With `None` (the default) nothing changes: status 1 and the current output.
            - Everything else keeps exit status **1** even when the setting is used: end of input (Ctrl+D / closed
              stdin) at a prompt, a declined `click.confirm(..., abort=True)`, `ctx.abort()` and a plain
              `raise click.Abort()`. Other exit statuses (usage errors 2, `ClickException` 1, `ctx.exit(n)`) are
              unchanged.
            - {message_rule}
            - `click.Abort` records the reason: it takes a keyword-only `interrupted: bool = False` (positional
              arguments still work as for any exception) and exposes it as the `interrupted` attribute. Code may
              `raise click.Abort(interrupted=True)` itself to report an interrupt.
            - With `standalone_mode=False`, an interrupt is still raised as `click.Abort` (chained from the original
              exception, as today), with `interrupted=True`; end of input gives `interrupted=False`.

            ## Example

            ```python
            @click.command(interrupt_exit_code=130)
            def deploy(): ...
            ```

            ```console
            $ deploy     # user presses Ctrl+C
            $ echo $?
            130
            ```

            ## Constraints

            Do not change other output or exit behaviour; all existing tests must keep passing.
        ''')
        return Feature(self.slug + ("" if msg else "-quiet"), self.family,
                       "Opt-in exit status for Ctrl+C" + ("" if msg else ", quietly"),
                       "Programs can exit with their own status (e.g. 130) when interrupted",
                       {"src/click/exceptions.py": exc, "src/click/termui.py": term, "src/click/core.py": core},
                       instruction, "test_tf_interrupt_exit_code", tests,
                       ["exit statuses", "Ctrl+C vs end of input vs declined confirmation", "prompt and confirm",
                        "entry-point setting", "standalone vs embedded mode"],
                       ["click.Command(..., interrupt_exit_code=None)", "click.Abort(interrupted=...)"], p, "medium")


BLUEPRINTS = [ByteSize(), Duration(), ChoiceSuggestions(), OptionConflicts(), CommandExamples(), PromptAttempts(),
              CommandAliases(), NoColor(), EnvvarSeparator(),
              CompletionDeprecated(), InterruptExitCode()]


def choose_variant(bp, seed: int) -> dict:
    return random.Random(f"{seed}:{bp.slug}").choice(bp.variants())
