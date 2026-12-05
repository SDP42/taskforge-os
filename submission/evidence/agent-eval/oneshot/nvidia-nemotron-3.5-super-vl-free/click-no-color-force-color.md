src/click/globals.py
<<<<<<< SEARCH
from __future__ import annotations

import typing as t
from threading import local
=======
from __future__ import annotations

import os
import typing as t
from threading import local
>>>>>>> REPLACE

src/click/globals.py
<<<<<<< SEARCH
def resolve_color_default(color: bool | None = None) -> bool | None:
    """Internal helper to get the default value of the color flag.  If a
    value is passed it's returned unchanged, otherwise it's looked up from
    the current context.
    """
    if color is not None:
        return color

    ctx = get_current_context(silent=True)

    if ctx is not None:
        return ctx.color

    return None
=======
def resolve_color_default(color: bool | None = None) -> bool | None:
    """Internal helper to get the default value of the color flag.  If a
    value is passed it's returned unchanged, otherwise it's looked up from
    the current context.
    """
    if color is not None:
        return color

    ctx = get_current_context(silent=True)

    if ctx is not None and ctx.color is not None:
        return ctx.color

    # Honour the NO_COLOR and FORCE_COLOR conventions. The environment is
    # read on every call so changes take effect at output time.
    no_color = os.environ.get("NO_COLOR")
    if no_color:
        return False

    force_color = os.environ.get("FORCE_COLOR")
    if force_color:
        return True

    if ctx is not None:
        return ctx.color

    return None
>>>>>>> REPLACE