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
    the current context, then the environment variables NO_COLOR and FORCE_COLOR.
    """
    if color is not None:
        return color

    ctx = get_current_context(silent=True)

    if ctx is not None and ctx.color is not None:
        return ctx.color

    import os

    # NO_COLOR: if set and non-empty, disable color
    no_color = os.environ.get("NO_COLOR")
    if no_color is not None and no_color != "":
        return False

    # FORCE_COLOR: if set and non-empty, enable color (unless NO_COLOR is set)
    force_color = os.environ.get("FORCE_COLOR")
    if force_color is not None and force_color != "":
        return True

    return None
>>>>>>> REPLACE