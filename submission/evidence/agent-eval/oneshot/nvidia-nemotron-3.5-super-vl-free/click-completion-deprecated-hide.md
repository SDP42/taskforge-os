src/click/shell_completion.py
<<<<<<< SEARCH
    :param kwargs: Arbitrary metadata. The built-in implementations
        don't use this, but custom type completions paired with custom
        shell support could use it.
    """

    __slots__ = ("value", "type", "help", "_info")

    def __init__(
        self,
        value: _ValueT_co,
        type: str = "plain",
        help: str | None = None,
        **kwargs: t.Any,
    ) -> None:
        self.value: _ValueT_co = value
        self.type: str = type
        self.help: str | None = help
        self._info = kwargs

    def __getattr__(self, name: str) -> t.Any:
        return self._info.get(name)
=======
    :param deprecated: Whether the suggestion is deprecated. Deprecated
        suggestions are hidden unless no non-deprecated suggestion matches.
    :param kwargs: Arbitrary metadata. The built-in implementations
        don't use this, but custom type completions paired with custom
        shell support could use it.
    """

    __slots__ = ("value", "type", "help", "deprecated", "_info")

    def __init__(
        self,
        value: _ValueT_co,
        type: str = "plain",
        help: str | None = None,
        deprecated: bool = False,
        **kwargs: t.Any,
    ) -> None:
        self.value: _ValueT_co = value
        self.type: str = type
        self.help: str | None = help
        self.deprecated: bool = deprecated
        self._info = kwargs

    def __getattr__(self, name: str) -> t.Any:
        return self._info.get(name)


def _filter_deprecated_completions(
    completions: list[CompletionItem],
] -> list[CompletionItem]:
    """Return completions with deprecated items removed unless none match.

    Deprecated command and option suggestions are hidden when there are
    non-deprecated suggestions that match the incomplete value. If only
    deprecated suggestions match, they are returned so an old name can
    still be completed.
    """
    non_deprecated = [item for item in completions if not item.deprecated]
    if non_deprecated:
        return non_deprecated
    return completions
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
        from click.shell_completion import CompletionItem

        results: list[CompletionItem] = []

        if incomplete and not incomplete[0].isalnum():
            for param in self.get_params(ctx):
                if (
                    not isinstance(param, Option)
                    or param.hidden
                    or (
                        not param.multiple
                        and ctx.get_parameter_source(param.name)
                        is ParameterSource.COMMANDLINE
                    )
                ):
                    continue

                results.extend(
                    CompletionItem(name, help=param.help)
                    for name in [*param.opts, *param.secondary_opts]
                    if name.startswith(incomplete)
                )

        while ctx.parent is not None:
            ctx = ctx.parent

            if isinstance(ctx.command, Group) and ctx.command.chain:
                results.extend(
                    CompletionItem(name, help=command.get_short_help_str())
                    for name, command in _complete_visible_commands(ctx, incomplete)
                    if name not in ctx._protected_args
                )

        return results
=======
        from click.shell_completion import CompletionItem
        from click.shell_completion import _filter_deprecated_completions

        results: list[CompletionItem] = []

        if incomplete and not incomplete[0].isalnum():
            for param in self.get_params(ctx):
                if (
                    not isinstance(param, Option)
                    or param.hidden
                    or (
                        not param.multiple
                        and ctx.get_parameter_source(param.name)
                        is ParameterSource.COMMANDLINE
                    )
                ):
                    continue

                results.extend(
                    CompletionItem(
                        name,
                        help=param.help,
                        deprecated=param.deprecated,
                    )
                    for name in [*param.opts, *param.secondary_opts]
                    if name.startswith(incomplete)
                )

        while ctx.parent is not None:
            ctx = ctx.parent

            if isinstance(ctx.command, Group) and ctx.command.chain:
                results.extend(
                    CompletionItem(
                        name,
                        help=command.get_short_help_str(),
                        deprecated=command.deprecated,
                    )
                    for name, command in _complete_visible_commands(ctx, incomplete)
                    if name not in ctx._protected_args
                )

        return _filter_deprecated_completions(results)
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
        from click.shell_completion import CompletionItem

        results = [
            CompletionItem(name, help=command.get_short_help_str())
            for name, command in _complete_visible_commands(ctx, incomplete)
        ]
        results.extend(super().shell_complete(ctx, incomplete))
        return results
=======
        from click.shell_completion import CompletionItem
        from click.shell_completion import _filter_deprecated_completions

        results = [
            CompletionItem(
                name,
                help=command.get_short_help_str(),
                deprecated=command.deprecated,
            )
            for name, command in _complete_visible_commands(ctx, incomplete)
        ]
        results.extend(super().shell_complete(ctx, incomplete))
        return _filter_deprecated_completions(results)
>>>>>>> REPLACE