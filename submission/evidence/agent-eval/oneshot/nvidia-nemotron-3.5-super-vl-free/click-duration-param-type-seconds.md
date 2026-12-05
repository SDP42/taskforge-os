src/click/__init__.py
<<<<<<< SEARCH
from .types import DateTime as DateTime
from .types import File as File
=======
from .types import DateTime as DateTime
from .types import Duration as Duration
from .types import File as File
>>>>>>> REPLACE

src/click/types.py
<<<<<<< SEARCH
import uuid
from datetime import datetime
from gettext import gettext as _
=======
import re
import uuid
from decimal import Decimal
from datetime import datetime, timedelta
from gettext import gettext as _
from gettext import ngettext
>>>>>>> REPLACE

src/click/types.py
<<<<<<< SEARCH
    def __repr__(self) -> str:
        return "UUID"


class FileInfoDict(ParamTypeInfoDict):
=======
    def __repr__(self) -> str:
        return "UUID"


_duration_part_re = re.compile(
    r"\s*(?P<number>(?:\d+(?:\.\d+)?|\.\d+))\s*(?P<unit>[a-zA-Z]+)?\s*"
)


class Duration(ParamType[timedelta]):
    """A parameter type that parses a duration string into a
    :class:`datetime.timedelta`.

    Accepted input is case-insensitive and ignores surrounding whitespace.
    It consists of one or more ``<number><unit>`` parts, optionally
    separated by spaces, for example ``45s``, ``1h30m``, ``1h 30m``,
    ``2 days 3 hours``, ``1.5h``, or ``.5m``. A bare number is treated as
    seconds.

    Units are seconds (``s``, ``sec``, ``secs``, ``second``, ``seconds``),
    minutes (``m``, ``min``, ``mins``, ``minute``, ``minutes``), hours
    (``h``, ``hr``, ``hrs``, ``hour``, ``hours``), days (``d``, ``day``,
    ``days``) and weeks (``w``, ``week``, ``weeks``). Each unit may appear
    at most once, counting aliases together.

    :param min: An optional inclusive minimum :class:`~datetime.timedelta`.
    :param max: An optional inclusive maximum :class:`~datetime.timedelta`.
    """

    name = "duration"

    _unit_seconds = {
        "second": 1,
        "minute": 60,
        "hour": 3600,
        "day": 86400,
        "week": 604800,
    }

    _unit_aliases = {
        "s": "second",
        "sec": "second",
        "secs": "second",
        "second": "second",
        "seconds": "second",
        "m": "minute",
        "min": "minute",
        "mins": "minute",
        "minute": "minute",
        "minutes": "minute",
        "h": "hour",
        "hr": "hour",
        "hrs": "hour",
        "hour": "hour",
        "hours": "hour",
        "d": "day",
        "day": "day",
        "days": "day",
        "w": "week",
        "week": "week",
        "weeks": "week",
    }

    def __init__(
        self, min: timedelta | None = None, max: timedelta | None = None
    ) -> None:
        self.min = min
        self.max = max

    def to_info_dict(self) -> dict[str, t.Any]:
        return {
            "min": self.min,
            "max": self.max,
            **super().to_info_dict(),
        }

    def convert(
        self, value: t.Any, param: Parameter | None, ctx: Context | None
    ) -> timedelta:
        if isinstance(value, timedelta):
            result = value
        else:
            text = str(value).strip()

            if not text:
                self.fail(f"{text!r} is not a valid duration.", param, ctx)

            total = Decimal(0)
            seen: set[str] = set()
            pos = 0

            for match in _duration_part_re.finditer(text):
                if match.start() > pos:
                    self.fail(
                        f"{text!r} is not a valid duration.", param, ctx
                    )

                number = Decimal(match.group("number"))
                unit_text = match.group("unit")

                if unit_text is None:
                    canonical = "second"
                    unit_as_written = "second"
                else:
                    canonical = self._unit_aliases.get(unit_text.lower())

                    if canonical is None:
                        self.fail(
                            f"{text!r} is not a valid duration.", param, ctx
                        )

                    unit_as_written = unit_text

                if canonical in seen:
                    self.fail(
                        f"{text!r} uses the unit {unit_as_written!r} more than once.",
                        param,
                        ctx,
                    )

                seen.add(canonical)
                total += number * self._unit_seconds[canonical]
                pos = match.end()

            if pos != len(text):
                self.fail(
                    f"{text!r} is not a valid duration.", param, ctx
                )

            result = timedelta(microseconds=int(total * 1_000_000))

        if self.min is not None and result < self.min:
            self.fail(
                f"{result} is shorter than the minimum of {self.min}.",
                param,
                ctx,
            )

        if self.max is not None and result > self.max:
            self.fail(
                f"{result} is longer than the maximum of {self.max}.",
                param,
                ctx,
            )

        return result


class FileInfoDict(ParamTypeInfoDict):
>>>>>>> REPLACE