src/click/types.py
<<<<<<< SEARCH
import abc
import collections.abc as cabc
import enum
=======
import abc
import collections.abc as cabc
import difflib
import enum
>>>>>>> REPLACE

src/click/types.py
<<<<<<< SEARCH
    def __init__(
        self, choices: cabc.Iterable[_ValueT_co], case_sensitive: bool = True
    ) -> None:
        self.choices = tuple(choices)
        self.case_sensitive = case_sensitive
=======
    def __init__(
        self,
        choices: cabc.Iterable[_ValueT_co],
        case_sensitive: bool = True,
        suggest: bool = False,
    ) -> None:
        self.choices = tuple(choices)
        self.case_sensitive = case_sensitive
        self.suggest = suggest
>>>>>>> REPLACE

src/click/types.py
<<<<<<< SEARCH
        choices_str = ", ".join(map(repr, self._normalized_mapping(ctx=ctx).values()))
        return ngettext(
            "{value!r} is not {choice}.",
            "{value!r} is not one of {choices}.",
            len(self.choices),
        ).format(value=value, choice=choices_str, choices=choices_str)
=======
        choices_str = ", ".join(map(repr, self._normalized_mapping(ctx=ctx).values()))
        message = ngettext(
            "{value!r} is not {choice}.",
            "{value!r} is not one of {choices}.",
            len(self.choices),
        ).format(value=value, choice=choices_str, choices=choices_str)

        if self.suggest:
            matches = difflib.get_close_matches(
                self.normalize_choice(choice=value, ctx=ctx),
                list(self._normalized_mapping(ctx=ctx).values()),
                n=1,
                cutoff=0.6,
            )
            if matches:
                message = f"{message} Did you mean '{matches[0]}'?"

        return message
>>>>>>> REPLACE