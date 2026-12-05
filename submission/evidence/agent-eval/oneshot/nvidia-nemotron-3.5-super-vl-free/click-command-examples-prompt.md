src/click/core.py
<<<<<<< SEARCH
    _help_option: Option | None
    no_args_is_help: bool
    hidden: bool
    deprecated: bool | str

    def __init__(
=======
    _help_option: Option | None
    no_args_is_help: bool
    hidden: bool
    deprecated: bool | str
    examples: list[str | tuple[str, str]]

    def __init__(
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
        hidden: bool = False,
        deprecated: bool | str = False,
    ) -> None:
        #: the name the command thinks it has.  Upon registering a command
=======
        hidden: bool = False,
        deprecated: bool | str = False,
        examples: cabc.Sequence[str | tuple[str, str]] | None = None,
    ) -> None:
        #: the name the command thinks it has.  Upon registering a command
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
        self.hidden = hidden
        self.deprecated = deprecated

    def to_info_dict(self, ctx: Context) -> dict[str, t.Any]:
=======
        self.hidden = hidden
        self.deprecated = deprecated
        self.examples = list(examples) if examples else []

    def to_info_dict(self, ctx: Context) -> dict[str, t.Any]:
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
    def to_info_dict(self, ctx: Context) -> dict[str, t.Any]:
        return {
            "name": self.name,
            "params": [param.to_info_dict() for param in self.get_params(ctx)],
            "help": self.help,
            "epilog": self.epilog,
            "short_help": self.short_help,
            "hidden": self.hidden,
            "deprecated": self.deprecated,
        }
=======
    def to_info_dict(self, ctx: Context) -> dict[str, t.Any]:
        info_dict = {
            "name": self.name,
            "params": [param.to_info_dict() for param in self.get_params(ctx)],
            "help": self.help,
            "epilog": self.epilog,
            "short_help": self.short_help,
            "hidden": self.hidden,
            "deprecated": self.deprecated,
        }

        if self.examples:
            info_dict["examples"] = [
                example if isinstance(example, str) else list(example)
                for example in self.examples
            ]

        return info_dict
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
        -   :meth:`format_options`
        -   :meth:`format_epilog`
        """
        self.format_usage(ctx, formatter)
        self.format_help_text(ctx, formatter)
        self.format_arguments(ctx, formatter)
        self.format_options(ctx, formatter)
        self.format_epilog(ctx, formatter)
=======
        -   :meth:`format_options`
        -   :meth:`format_examples`
        -   :meth:`format_epilog`
        """
        self.format_usage(ctx, formatter)
        self.format_help_text(ctx, formatter)
        self.format_arguments(ctx, formatter)
        self.format_options(ctx, formatter)
        self.format_examples(ctx, formatter)
        self.format_epilog(ctx, formatter)
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
    def format_epilog(self, ctx: Context, formatter: HelpFormatter) -> None:
        """Writes the epilog into the formatter if it exists."""
        if self.epilog:
            epilog = inspect.cleandoc(self.epilog)
            formatter.write_paragraph()

            with formatter.indentation():
                formatter.write_text(epilog)

    def make_context(
=======
    def format_epilog(self, ctx: Context, formatter: HelpFormatter) -> None:
        """Writes the epilog into the formatter if it exists."""
        if self.epilog:
            epilog = inspect.cleandoc(self.epilog)
            formatter.write_paragraph()

            with formatter.indentation():
                formatter.write_text(epilog)

    def format_examples(self, ctx: Context, formatter: HelpFormatter) -> None:
        """Writes the examples into the formatter if they exist."""
        if not self.examples:
            return

        with formatter.section(_("Examples")):
            for example in self.examples:
                if isinstance(example, tuple):
                    description, command = example
                    formatter.write(f"{'':>{formatter.current_indent}}{description}\n")
                    with formatter.indentation():
                        formatter.write(f"$ {ctx.command_path} {command}\n")
                else:
                    formatter.write(f"{'':>{formatter.current_indent}}$ {ctx.command_path} {example}\n")

    def make_context(
>>>>>>> REPLACE