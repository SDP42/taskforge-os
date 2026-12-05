src/click/termui.py
<<<<<<< SEARCH
@t.overload
def prompt(
    text: str,
    default: str | None = None,
    hide_input: bool = False,
    confirmation_prompt: bool | str = False,
    type: None = None,
    value_proc: None = None,
    prompt_suffix: str = ": ",
    show_default: bool | str = True,
    err: bool = False,
    show_choices: bool = True,
) -> str: ...
=======
@t.overload
def prompt(
    text: str,
    default: str | None = None,
    hide_input: bool = False,
    confirmation_prompt: bool | str = False,
    type: None = None,
    value_proc: None = None,
    prompt_suffix: str = ": ",
    show_default: bool | str = True,
    err: bool = False,
    show_choices: bool = True,
    max_attempts: int | None = None,
) -> str: ...
>>>>>>> REPLACE

src/click/termui.py
<<<<<<< SEARCH
@t.overload
def prompt(
    text: str,
    default: V | str | None = None,
    hide_input: bool = False,
    confirmation_prompt: bool | str = False,
    type: ParamType[V, str] | type[V] | None = None,
    value_proc: t.Callable[[str], V] | None = None,
    prompt_suffix: str = ": ",
    show_default: bool | str = True,
    err: bool = False,
    show_choices: bool = True,
) -> V: ...
=======
@t.overload
def prompt(
    text: str,
    default: V | str | None = None,
    hide_input: bool = False,
    confirmation_prompt: bool | str = False,
    type: ParamType[V, str] | type[V] | None = None,
    value_proc: t.Callable[[str], V] | None = None,
    prompt_suffix: str = ": ",
    show_default: bool | str = True,
    err: bool = False,
    show_choices: bool = True,
    max_attempts: int | None = None,
) -> V: ...
>>>>>>> REPLACE

src/click/termui.py
<<<<<<< SEARCH
def prompt(
    text: str,
    default: V | str | None = None,
    hide_input: bool = False,
    confirmation_prompt: bool | str = False,
    type: ParamType[V, str] | type[V] | None = None,
    value_proc: t.Callable[[str], V] | None = None,
    prompt_suffix: str = ": ",
    show_default: bool | str = True,
    err: bool = False,
    show_choices: bool = True,
) -> V:
=======
def prompt(
    text: str,
    default: V | str | None = None,
    hide_input: bool = False,
    confirmation_prompt: bool | str = False,
    type: ParamType[V, str] | type[V] | None = None,
    value_proc: t.Callable[[str], V] | None = None,
    prompt_suffix: str = ": ",
    show_default: bool | str = True,
    err: bool = False,
    show_choices: bool = True,
    max_attempts: int | None = None,
) -> V:
>>>>>>> REPLACE

src/click/termui.py
<<<<<<< SEARCH
    :param show_choices: Show or hide choices if the passed type is a Choice.
                         For example if type is a Choice of either day or week,
                         show_choices is true and text is "Group by" then the
                         prompt will be "Group by (day, week): ".

    .. versionchanged:: 8.5.0
        Generically typed: the return type is narrowed by ``type``,
=======
    :param show_choices: Show or hide choices if the passed type is a Choice.
                         For example if type is a Choice of either day or week,
                         show_choices is true and text is "Group by" then the
                         prompt will be "Group by (day, week): ".
    :param max_attempts: the maximum number of failed attempts before
        giving up and raising :exc:`Abort`. ``None`` keeps the current
        behaviour of re-asking until a valid value is entered.

    .. versionchanged:: 8.5.0
        Generically typed: the return type is narrowed by ``type``,
>>>>>>> REPLACE

src/click/termui.py
<<<<<<< SEARCH
    """

    def prompt_func(text: str) -> str:
=======
    """

    if max_attempts is not None and max_attempts < 1:
        raise ValueError("max_attempts must be at least 1.")

    def prompt_func(text: str) -> str:
>>>>>>> REPLACE

src/click/termui.py
<<<<<<< SEARCH
        confirmation_prompt = _build_prompt(confirmation_prompt, prompt_suffix)

    while True:
        while True:
            value = prompt_func(prompt)
=======
        confirmation_prompt = _build_prompt(confirmation_prompt, prompt_suffix)

    failed_attempts = 0

    while True:
        while True:
            value = prompt_func(prompt)
>>>>>>> REPLACE

src/click/termui.py
<<<<<<< SEARCH
        try:
            result = value_proc(value)
        except UsageError as e:
            message = _mask_hidden_input(e.message, value) if hide_input else e.message
            echo(_("Error: {message}").format(message=message), err=err)
            continue
        if not confirmation_prompt:
            return result
=======
        try:
            result = value_proc(value)
        except UsageError as e:
            failed_attempts += 1
            message = _mask_hidden_input(e.message, value) if hide_input else e.message
            echo(_("Error: {message}").format(message=message), err=err)
            if max_attempts is not None and failed_attempts >= max_attempts:
                echo(
                    _("Error: Giving up after {count} failed attempts.").format(
                        count=failed_attempts
                    ),
                    err=err,
                )
                raise Abort()
            continue
        if not confirmation_prompt:
            return result
>>>>>>> REPLACE

src/click/termui.py
<<<<<<< SEARCH
        if value == value2:
            return result
        echo(_("Error: The two entered values do not match."), err=err)
=======
        if value == value2:
            return result
        failed_attempts += 1
        echo(_("Error: The two entered values do not match."), err=err)
        if max_attempts is not None and failed_attempts >= max_attempts:
            echo(
                _("Error: Giving up after {count} failed attempts.").format(
                    count=failed_attempts
                ),
                err=err,
            )
            raise Abort()
>>>>>>> REPLACE