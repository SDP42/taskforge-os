src/click/types.py
<<<<<<< SEARCH
class Tuple(CompositeParamType[tuple[t.Any, ...]]):
    """The default behavior of Click is to apply a type on a value directly.
    This works well in most cases, except for when `nargs` is set to a fixed
    count and different types should be used for different items.  In this
    case the :class:`Tuple` type can be used.  This type can only be used
    if `nargs` is set to a fixed number.

    For more information see :ref:`tuple-type`.

    This can be selected by using a Python tuple literal as a type.

    :param types: a list of types that should be used for the tuple items.
    """

    def __init__(self, types: cabc.Sequence[type[t.Any] | ParamType[t.Any]]) -> None:
        self.types: cabc.Sequence[ParamType[t.Any]] = [convert_type(ty) for ty in types]

    def to_info_dict(self) -> TupleInfoDict:
        return {
            "types": [ty.to_info_dict() for ty in self.types],
            **super().to_info_dict(),
        }

    @property
    def name(self) -> str:  # type: ignore[override]
        return f"<{' '.join(ty.name for ty in self.types)}>"

    @property
    def arity(self) -> int:  # type: ignore[override]
        return len(self.types)

    def convert(
        self, value: t.Any, param: Parameter | None, ctx: Context | None
    ) -> tuple[t.Any, ...]:
        len_type = len(self.types)
        len_value = len(value)

        if len_value != len_type:
            self.fail(
                ngettext(
                    "{len_type} values are required, but {len_value} was given.",
                    "{len_type} values are required, but {len_value} were given.",
                    len_value,
                ).format(len_type=len_type, len_value=len_value),
                param=param,
                ctx=ctx,
            )

        return tuple(
            ty(x, param, ctx) for ty, x in zip(self.types, value, strict=False)
        )
=======
class ByteSize(ParamType[int]):
    """A parameter type that converts human-readable byte sizes into integers.

    Accepted formats (case-insensitive, whitespace ignored):
    - A non-negative number (integer, decimal, or leading-dot decimal) optionally
      followed by a unit.
    - Bare number or unit ``B``: bytes.
    - Decimal units ``K``/``KB``, ``M``/``MB``, ``G``/``GB``, ``T``/``TB`` are
      powers of 1024 (JEDEC convention: 1KB = 1024 bytes).
    - IEC units ``KiB``, ``MiB``, ``GiB``, ``TiB`` are powers of 1024.
    - Fractional results are rounded down to whole bytes.

    :param min: Minimum allowed size in bytes (inclusive).
    :param max: Maximum allowed size in bytes (inclusive).

    .. versionadded:: 8.6
    """

    name = "byte size"

    _UNIT_MULTIPLIERS: dict[str, int] = {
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

    def __init__(
        self,
        min: int | None = None,
        max: int | None = None,
    ) -> None:
        self.min = min
        self.max = max

    def to_info_dict(self) -> ParamTypeInfoDict:
        return {
            "min": self.min,
            "max": self.max,
            **super().to_info_dict(),
        }

    def convert(
        self, value: t.Any, param: Parameter | None, ctx: Context | None
    ) -> int:
        # If the value is already an int (but not a bool), return it after bounds check.
        if isinstance(value, int) and not isinstance(value, bool):
            return self._check_bounds(value, param, ctx)

        if not isinstance(value, str):
            self.fail(f"{value!r} is not a valid size.", param, ctx)

        value = value.strip()
        if not value:
            self.fail(f"{value!r} is not a valid size.", param, ctx)

        # Regex to split number and optional unit.
        import re
        from decimal import Decimal, ROUND_DOWN

        match = re.match(r"^(\d+(?:\.\d*)?|\.\d+)\s*([A-Za-z]+)?$", value)
        if not match:
            self.fail(f"{value!r} is not a valid size.", param, ctx)

        number_str, unit_str = match.groups()
        unit = unit_str.lower() if unit_str else "b"

        try:
            multiplier = self._UNIT_MULTIPLIERS[unit]
        except KeyError:
            self.fail(f"{unit_str!r} is not a known size unit.", param, ctx)

        # Compute exact byte count, rounding down.
        num = Decimal(number_str)
        bytes_val = int((num * multiplier).to_integral_value(rounding=ROUND_DOWN))

        return self._check_bounds(bytes_val, param, ctx)

    def _check_bounds(self, value: int, param: Parameter | None, ctx: Context | None) -> int:
        if self.min is not None and value < self.min:
            self.fail(
                f"{value} bytes is smaller than the minimum of {self.min} bytes.",
                param,
                ctx,
            )
        if self.max is not None and value > self.max:
            self.fail(
                f"{value} bytes is larger than the maximum of {self.max} bytes.",
                param,
                ctx,
            )
        return value


class Tuple(CompositeParamType[tuple[t.Any, ...]]):
    """The default behavior of Click is to apply a type on a value directly.
    This works well in most cases, except for when `nargs` is set to a fixed
    count and different types should be used for different items.  In this
    case the :class:`Tuple` type can be used.  This type can only be used
    if `nargs` is set to a fixed number.

    For more information see :ref:`tuple-type`.

    This can be selected by using a Python tuple literal as a type.

    :param types: a list of types that should be used for the tuple items.
    """

    def __init__(self, types: cabc.Sequence[type[t.Any] | ParamType[t.Any]]) -> None:
        self.types: cabc.Sequence[ParamType[t.Any]] = [convert_type(ty) for ty in types]

    def to_info_dict(self) -> TupleInfoDict:
        return {
            "types": [ty.to_info_dict() for ty in self.types],
            **super().to_info_dict(),
        }

    @property
    def name(self) -> str:  # type: ignore[override]
        return f"<{' '.join(ty.name for ty in self.types)}>"

    @property
    def arity(self) -> int:  # type: ignore[override]
        return len(self.types)

    def convert(
        self, value: t.Any, param: Parameter | None, ctx: Context | None
    ) -> tuple[t.Any, ...]:
        len_type = len(self.types)
        len_value = len(value)

        if len_value != len_type:
            self.fail(
                ngettext(
                    "{len_type} values are required, but {len_value} was given.",
                    "{len_type} values are required, but {len_value} were given.",
                    len_value,
                ).format(len_type=len_type, len_value=len_value),
                param=param,
                ctx=ctx,
            )

        return tuple(
            ty(x, param, ctx) for ty, x in zip(self.types, value, strict=False)
        )
>>>>>>> REPLACE

src/click/__init__.py
<<<<<<< SEARCH
from .types import BOOL as BOOL
from .types import Choice as Choice
from .types import DateTime as DateTime
from .types import File as File
from .types import FLOAT as FLOAT
from .types import FloatRange as FloatRange
from .types import INT as INT
from .types import IntRange as IntRange
from .types import ParamType as ParamType
from .types import Path as Path
from .types import STRING as STRING
from .types import Tuple as Tuple
from .types import UNPROCESSED as UNPROCESSED
from .types import UUID as UUID
=======
from .types import BOOL as BOOL
from .types import ByteSize as ByteSize
from .types import Choice as Choice
from .types import DateTime as DateTime
from .types import File as File
from .types import FLOAT as FLOAT
from .types import FloatRange as FloatRange
from .types import INT as INT
from .types import IntRange as IntRange
from .types import ParamType as ParamType
from .types import Path as Path
from .types import STRING as STRING
from .types import Tuple as Tuple
from .types import UNPROCESSED as UNPROCESSED
from .types import UUID as UUID
>>>>>>> REPLACE