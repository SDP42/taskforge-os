src/click/types.py
<<<<<<< SEARCH
class TupleInfoDict(ParamTypeInfoDict):
    types: cabc.Sequence[ParamTypeInfoDict]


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


def _guess_type(
    ty: type[t.Any] | ParamType[t.Any] | None,
    default: t.Any | None,
) -> type[t.Any] | tuple[type[t.Any], ...] | ParamType[t.Any] | None:
    """Infer a type from *ty* or *default*.

    Returns *ty* unchanged when it is not ``None``.  Otherwise inspects
    *default* to produce a ``type``, a ``tuple`` of types (for tuple
    defaults), or ``None``.
    """
    if ty is not None:
        return ty

    if default is None:
        return None

    if not isinstance(default, (tuple, list)):
        return type(default)

    # If the default is empty, return None so convert_type falls
    # through to STRING.
    if not default:
        return None

    item = default[0]

    # A sequence of iterables needs to detect the inner types.
    # Can't call convert_type recursively because that would
    # incorrectly unwind the tuple to a single type.
    if isinstance(item, (tuple, list)):
        return tuple(map(type, item))

    return type(item)


@t.overload
def convert_type(ty: None, default: None = None) -> StringParamType: ...
@t.overload
def convert_type(
    ty: type | ParamType[t.Any], default: t.Any | None = None
) -> ParamType[t.Any]: ...
@t.overload
def convert_type(
    ty: t.Any | None, default: t.Any | None = None
) -> ParamType[t.Any]: ...
def convert_type(
    ty: t.Any | None = None, default: t.Any | None = None
) -> ParamType[t.Any]:
    """Find the most appropriate :class:`ParamType` for the given Python
    type. If the type isn't provided, it can be inferred from a default
    value.
    """
    guessed = _guess_type(ty, default)
    is_guessed = guessed is not ty

    if isinstance(guessed, tuple):
        return Tuple(guessed)

    if isinstance(guessed, ParamType):
        return guessed

    if guessed is str or guessed is None:
        return STRING

    if guessed is int:
        return INT

    if guessed is float:
        return FLOAT

    if guessed is bool:
        return BOOL

    if is_guessed:
        return STRING

    if __debug__:
        try:
            if issubclass(guessed, ParamType):
                raise AssertionError(
                    f"Attempted to use an uninstantiated parameter type ({guessed})."
                )
        except TypeError:
            # guessed is an instance (correct), so issubclass fails.
            pass

    return FuncParamType(guessed)


#: A dummy parameter type that just does nothing.  From a user's
#: perspective this appears to just be the same as `STRING` but
#: internally no string conversion takes place if the input was bytes.
#: This is usually useful when working with file paths as they can
#: appear in bytes and unicode.
#:
#: For path related uses the :class:`Path` type is a better choice but
#: there are situations where an unprocessed type is useful which is why
#: it is provided.
#:
#: .. versionadded:: 4.0
UNPROCESSED: t.Final[UnprocessedParamType] = UnprocessedParamType()

#: A unicode string parameter type which is the implicit default.  This
#: can also be selected by using ``str`` as type.
STRING: t.Final[StringParamType] = StringParamType()

#: An integer parameter.  This can also be selected by using ``int`` as
#: type.
INT: t.Final[IntParamType] = IntParamType()

#: A floating point value parameter.  This can also be selected by using
#: ``float`` as type.
FLOAT: t.Final[FloatParamType] = FloatParamType()

#: A boolean parameter.  This is the default for boolean flags.  This can
#: also be selected by using ``bool`` as a type.
BOOL: t.Final[BoolParamType] = BoolParamType()

#: A UUID parameter.
UUID: t.Final[UUIDParameterType] = UUIDParameterType()


class OptionHelpExtra(t.TypedDict, total=False):
    envvars: tuple[str, ...]
    default: str
    range: str
    required: str
=======
import decimal
import re
from datetime import timedelta


class DurationInfoDict(ParamTypeInfoDict):
    min: str | None
    max: str | None


class Duration(ParamType[timedelta]):
    """Converts a duration string into a :class:`datetime.timedelta`.

    Accepted formats (case-insensitive, whitespace ignored):
    - One or more ``<number><unit>`` parts, optionally separated by spaces:
      ``45s``, ``1h30m``, ``1h 30m``, ``2 days 3 hours``, ``1.5h``, ``.5m``.
    - Units: seconds (``s``, ``sec``, ``secs``, ``second``, ``seconds``),
      minutes (``m``, ``min``, ``mins``, ``minute``, ``minutes``),
      hours (``h``, ``hr``, ``hrs``, ``hour``, ``hours``),
      days (``d``, ``day``, ``days``), weeks (``w``, ``week``, ``weeks``).
    - A bare number with no unit is interpreted as seconds (e.g. ``90`` → 90 seconds).
    - Each unit may appear at most once (aliases count as the same unit).
    - Fractional parts are parsed with exact decimal arithmetic.

    :param min: Minimum allowed duration (inclusive).
    :param max: Maximum allowed duration (inclusive).

    .. versionadded:: 8.6
    """

    name = "duration"
    envvar_list_splitter: t.ClassVar[str | None] = None

    _unit_map: t.ClassVar[dict[str, tuple[str, int]]] = {
        # seconds
        "s": ("s", 1_000_000),
        "sec": ("s", 1_000_000),
        "secs": ("s", 1_000_000),
        "second": ("s", 1_000_000),
        "seconds": ("s", 1_000_000),
        # minutes
        "m": ("m", 60_000_000),
        "min": ("m", 60_000_000),
        "mins": ("m", 60_000_000),
        "minute": ("m", 60_000_000),
        "minutes": ("m", 60_000_000),
        # hours
        "h": ("h", 3_600_000_000),
        "hr": ("h", 3_600_000_000),
        "hrs": ("h", 3_600_000_000),
        "hour": ("h", 3_600_000_000),
        "hours": ("h", 3_600_000_000),
        # days
        "d": ("d", 86_400_000_000),
        "day": ("d", 86_400_000_000),
        "days": ("d", 86_400_000_000),
        # weeks
        "w": ("w", 604_800_000_000),
        "week": ("w", 604_800_000_000),
        "weeks": ("w", 604_800_000_000),
    }

    _number_re = re.compile(r"\d+(?:\.\d*)?|\.\d+")
    _part_re = re.compile(r"(\d+(?:\.\d*)?|\.\d+)([a-zA-Z]+)")

    def __init__(
        self, min: timedelta | None = None, max: timedelta | None = None
    ) -> None:
        self.min = min
        self.max = max

    def to_info_dict(self) -> DurationInfoDict:
        return {
            "min": str(self.min) if self.min is not None else None,
            "max": str(self.max) if self.max is not None else None,
            **super().to_info_dict(),
        }

    def convert(
        self, value: t.Any, param: Parameter | None, ctx: Context | None
    ) -> timedelta:
        if isinstance(value, timedelta):
            td = value
        elif isinstance(value, str):
            td = self._parse_duration(value)
        else:
            self.fail(
                f"{value!r} is not a valid duration.",
                param,
                ctx,
            )

        if self.min is not None and td < self.min:
            self.fail(
                f"{td} is shorter than the minimum of {self.min}.",
                param,
                ctx,
            )
        if self.max is not None and td > self.max:
            self.fail(
                f"{td} is longer than the maximum of {self.max}.",
                param,
                ctx,
            )
        return td

    def _parse_duration(self, value: str) -> timedelta:
        stripped = "".join(value.split())
        if not stripped:
            self.fail(f"{value!r} is not a valid duration.", None, None)

        # Bare number (only digits, optional decimal point) -> seconds
        if self._number_re.fullmatch(stripped):
            try:
                seconds = decimal.Decimal(stripped)
            except decimal.InvalidOperation:
                self.fail(f"{value!r} is not a valid duration.", None, None)
            microseconds = int(
                (seconds * 1_000_000).to_integral_value(rounding=decimal.ROUND_HALF_EVEN)
            )
            return timedelta(microseconds=microseconds)

        # Parse <number><unit> parts
        parts = self._part_re.findall(stripped)
        if not parts:
            self.fail(f"{value!r} is not a valid duration.", None, None)

        # Ensure the parts cover the entire string
        reconstructed = "".join(num + unit for num, unit in parts)
        if reconstructed != stripped:
            self.fail(f"{value!r} is not a valid duration.", None, None)

        seen_units: dict[str, str] = {}  # canonical -> original unit string
        total_microseconds = decimal.Decimal(0)

        for num_str, unit_str in parts:
            unit_lower = unit_str.lower()
            if unit_lower not in self._unit_map:
                self.fail(f"{value!r} is not a valid duration.", None, None)

            canonical, multiplier = self._unit_map[unit_lower]
            if canonical in seen_units:
                self.fail(
                    f"{value!r} uses the unit {unit_str!r} more than once.",
                    None,
                    None,
                )
            seen_units[canonical] = unit_str

            try:
                number = decimal.Decimal(num_str)
            except decimal.InvalidOperation:
                self.fail(f"{value!r} is not a valid duration.", None, None)

            total_microseconds += number * multiplier

        microseconds = int(
            total_microseconds.to_integral_value(rounding=decimal.ROUND_HALF_EVEN)
        )
        return timedelta(microseconds=microseconds)


class TupleInfoDict(ParamTypeInfoDict):
    types: cabc.Sequence[ParamTypeInfoDict]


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


def _guess_type(
    ty: type[t.Any] | ParamType[t.Any] | None,
    default: t.Any | None,
) -> type[t.Any] | tuple[type[t.Any], ...] | ParamType[t.Any] | None:
    """Infer a type from *ty* or *default*.

    Returns *ty* unchanged when it is not ``None``.  Otherwise inspects
    *default* to produce a ``type``, a ``tuple`` of types (for tuple
    defaults), or ``None``.
    """
    if ty is not None:
        return ty

    if default is None:
        return None

    if not isinstance(default, (tuple, list)):
        return type(default)

    # If the default is empty, return None so convert_type falls
    # through to STRING.
    if not default:
        return None

    item = default[0]

    # A sequence of iterables needs to detect the inner types.
    # Can't call convert_type recursively because that would
    # incorrectly unwind the tuple to a single type.
    if isinstance(item, (tuple, list)):
        return tuple(map(type, item))

    return type(item)


@t.overload
def convert_type(ty: None, default: None = None) -> StringParamType: ...
@t.overload
def convert_type(
    ty: type | ParamType[t.Any], default: t.Any | None = None
) -> ParamType[t.Any]: ...
@t.overload
def convert_type(
    ty: t.Any | None, default: t.Any | None = None
) -> ParamType[t.Any]: ...
def convert_type(
    ty: t.Any | None = None, default: t.Any | None = None
) -> ParamType[t.Any]:
    """Find the most appropriate :class:`ParamType` for the given Python
    type. If the type isn't provided, it can be inferred from a default
    value.
    """
    guessed = _guess_type(ty, default)
    is_guessed = guessed is not ty

    if isinstance(guessed, tuple):
        return Tuple(guessed)

    if isinstance(guessed, ParamType):
        return guessed

    if guessed is str or guessed is None:
        return STRING

    if guessed is int:
        return INT

    if guessed is float:
        return FLOAT

    if guessed is bool:
        return BOOL

    if is_guessed:
        return STRING

    if __debug__:
        try:
            if issubclass(guessed, ParamType):
                raise AssertionError(
                    f"Attempted to use an uninstantiated parameter type ({guessed})."
                )
        except TypeError:
            # guessed is an instance (correct), so issubclass fails.
            pass

    return FuncParamType(guessed)


#: A dummy parameter type that just does nothing.  From a user's
#: perspective this appears to just be the same as `STRING` but
#: internally no string conversion takes place if the input was bytes.
#: This is usually useful when working with file paths as they can
#: appear in bytes and unicode.
#:
#: For path related uses the :class:`Path` type is a better choice but
#: there are situations where an unprocessed type is useful which is why
#: it is provided.
#:
#: .. versionadded:: 4.0
UNPROCESSED: t.Final[UnprocessedParamType] = UnprocessedParamType()

#: A unicode string parameter type which is the implicit default.  This
#: can also be selected by using ``str`` as type.
STRING: t.Final[StringParamType] = StringParamType()

#: An integer parameter.  This can also be selected by using ``int`` as
#: type.
INT: t.Final[IntParamType] = IntParamType()

#: A floating point value parameter.  This can also be selected by using
#: ``float`` as type.
FLOAT: t.Final[FloatParamType] = FloatParamType()

#: A boolean parameter.  This is the default for boolean flags.  This can
#: also be selected by using ``bool`` as a type.
BOOL: t.Final[BoolParamType] = BoolParamType()

#: A UUID parameter.
UUID: t.Final[UUIDParameterType] = UUIDParameterType()

#: A duration parameter type that converts to ``datetime.timedelta``.
Duration: t.Final[Duration] = Duration()


class OptionHelpExtra(t.TypedDict, total=False):
    envvars: tuple[str, ...]
    default: str
    range: str
    required: str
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
from .types import Choice as Choice
from .types import DateTime as DateTime
from .types import Duration as Duration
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