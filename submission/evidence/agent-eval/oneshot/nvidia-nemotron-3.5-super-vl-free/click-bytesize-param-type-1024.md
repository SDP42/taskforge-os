src/click/types.py
<<<<<<< SEARCH
import abc
import collections.abc as cabc
import enum
import os
import stat
import sys
import typing as t
import uuid
from datetime import datetime
from gettext import gettext as _
from gettext import ngettext
=======
import abc
import collections.abc as cabc
import enum
import os
import re
import stat
import sys
import typing as t
import uuid
from decimal import Decimal
from datetime import datetime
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


class ByteSizeInfoDict(ParamTypeInfoDict):
    min: int | None
    max: int | None


class ByteSize(ParamType[int]):
    """A parameter type that converts a human-friendly size string to an
    integer number of bytes.

    Accepts a non-negative number (an integer, a decimal, or a
    leading-dot decimal) optionally followed by a unit. A bare number,
    or the unit ``B``, is a number of bytes. The units ``K``/``KB``,
    ``M``/``MB``, ``G``/``GB``, and ``T``/``TB`` are powers of 1024
    (the JEDEC convention), as are the IEC units ``KiB``, ``MiB``,
    ``GiB``, and ``TiB``. Units are case-insensitive. Fractional results
    are rounded down to a whole byte, computed exactly.

    :param min: The minimum number of bytes accepted (inclusive).
    :param max: The maximum number of bytes accepted (inclusive).

    .. versionadded:: 8.5.0
    """

    name = "byte size"

    _units: dict[str, int] = {
        "b": 1,
        "k": 1024,
        "kb": 1024,
        "m": 1024**2,
        "mb": 1024**2,
        "g": 1024**3,
        "gb": 1024**3,
        "t": 1024**4,
        "tb": 1024**4,
        "kib": 1024,
        "mib": 1024**2,
        "gib": 1024**3,
        "tib": 1024**4,
    }

    _bytes_size_re = re.compile(
        r"\s*(?P<number>\d+(?:\.\d+)?|\.\d+)\s*(?P<unit>[A-Za-z]*)\s*"
    )

    def __init__(self, min: int | None = None, max: int | None = None) -> None:
        self.min = min
        self.max = max

    def to_info_dict(self) -> ByteSizeInfoDict:
        return {
            **super().to_info_dict(),
            "min": self.min,
            "max": self.max,
        }

    def convert(
        self, value: t.Any, param: Parameter | None, ctx: Context | None
    ) -> int:
        if isinstance(value, bool):
            self.fail(f"{value!r} is not a valid size.", param, ctx)

        if isinstance(value, int):
            result = value
        elif isinstance(value, str):
            result = self._convert_string(value, param, ctx)
        else:
            self.fail(f"{value!r} is not a valid size.", param, ctx)

        if self.min is not None and result < self.min:
            self.fail(
                f"{result} bytes is smaller than the minimum of {self.min} bytes.",
                param,
                ctx,
            )
        if self.max is not None and result > self.max:
            self.fail(
                f"{result} bytes is larger than the maximum of {self.max} bytes.",
                param,
                ctx,
            )
        return result

    def _convert_string(
        self, value: str, param: Parameter | None, ctx: Context | None
    ) -> int:
        match = self._bytes_size_re.fullmatch(value)
        if match is None:
            self.fail(f"{value!r} is not a valid size.", param, ctx)

        number = match.group("number")
        unit = match.group("unit")

        if unit:
            multiplier = self._units.get(unit.lower())
            if multiplier is None:
                self.fail(f"{unit!r} is not a known size unit.", param, ctx)
        else:
            multiplier = 1

        return int(Decimal(number) * multiplier)


class FileInfoDict(ParamTypeInfoDict):
>>>>>>> REPLACE

src/click/__init__.py
<<<<<<< SEARCH
from .types import BOOL as BOOL
from .types import Choice as Choice
from .types import DateTime as DateTime
=======
from .types import BOOL as BOOL
from .types import ByteSize as ByteSize
from .types import Choice as Choice
from .types import DateTime as DateTime
>>>>>>> REPLACE