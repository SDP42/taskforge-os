src/click/core.py
<<<<<<< SEARCH
        hidden: bool = False,
        deprecated: bool | str = False,
    ) -> None:
        #: the name the command thinks it has.  Upon registering a command
        #: on a :class:`Group` the group will default the command name
        #: with this information.  You should instead use the
        #: :class:`Context`\'s :attr:`~Context.info_name` attribute.
        self.name = name
=======
        hidden: bool = False,
        deprecated: bool | str = False,
        aliases: cabc.Sequence[str] | str | None = None,
    ) -> None:
        #: the name the command thinks it has.  Upon registering a command
        #: on a :class:`Group` the group will default the command name
        #: with this information.  You should instead use the
        #: :class:`Context`\'s :attr:`~Context.info_name` attribute.
        self.name = name
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
        self.no_args_is_help = no_args_is_help
        self.hidden = hidden
        self.deprecated = deprecated
=======
        self.no_args_is_help = no_args_is_help
        self.hidden = hidden
        self.deprecated = deprecated

        if aliases is None:
            self.aliases = ()
        elif isinstance(aliases, str):
            self.aliases = (aliases,)
        else:
            self.aliases = tuple(aliases)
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

        if self.aliases:
            info_dict["aliases"] = list(self.aliases)

        return info_dict
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
    def get_command(self, ctx: Context, cmd_name: str) -> Command | None:
        """Given a context and a command name, this returns a :class:`Command`
        object if it exists or returns ``None``.
        """
        return self.commands.get(cmd_name)
=======
    def get_command(self, ctx: Context, cmd_name: str) -> Command | None:
        """Given a context and a command name, this returns a :class:`Command`
        object if it exists or returns ``None``.
        """
        cmd = self.commands.get(cmd_name)

        if cmd is None:
            # Look up among the aliases of the registered commands. Alias
            # matching ignores case, while command names stay case-sensitive.
            cmd_name_lower = cmd_name.lower()
            for command in self.commands.values():
                for alias in command.aliases:
                    if alias.lower() == cmd_name_lower:
                        return command

        return cmd
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
    def add_command(self, cmd: Command, name: str | None = None) -> None:
        """Registers another :class:`Command` with this group.  If the name
        is not provided, the name of the command is used.
        """
        name = name or cmd.name
        if name is None:
            raise TypeError("Command has no name.")
        _check_nested_chain(self, name, cmd, register=True)
        self.commands[name] = cmd
=======
    def add_command(self, cmd: Command, name: str | None = None) -> None:
        """Registers another :class:`Command` with this group.  If the name
        is not provided, the name of the command is used.
        """
        name = name or cmd.name
        if name is None:
            raise TypeError("Command has no name.")
        _check_nested_chain(self, name, cmd, register=True)

        # A command being replaced under an already registered name is
        # removed along with its aliases, so it cannot clash with itself.
        replaced = self.commands.get(name)

        for other_name, other in self.commands.items():
            if other is replaced:
                continue

            # An alias of the new command clashing with another command's
            # name or alias.
            for alias in cmd.aliases:
                alias_lower = alias.lower()
                if alias_lower == other_name.lower() or any(
                    alias_lower == a.lower() for a in other.aliases
                ):
                    raise ValueError(
                        f"Alias '{alias}' of command '{name}' is already used"
                        f" by command '{other_name}'."
                    )

            # The new command's name clashing with another command's alias.
            if any(name.lower() == a.lower() for a in other.aliases):
                raise ValueError(
                    f"Command name '{name}' is already an alias of command"
                    f" '{other_name}'."
                )

        self.commands[name] = cmd
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
        if cmd is None and not ctx.resilient_parsing:
            if _split_opt(cmd_name)[0]:
                self.parse_args(ctx, args)
            raise NoSuchCommand(cmd_name, possibilities=self.commands, ctx=ctx)
        return cmd_name if cmd else None, cmd, args[1:]
=======
        if cmd is None and not ctx.resilient_parsing:
            if _split_opt(cmd_name)[0]:
                self.parse_args(ctx, args)
            raise NoSuchCommand(cmd_name, possibilities=self.commands, ctx=ctx)

        if cmd is not None:
            # An alias lookup may have matched, so resolve the name the
            # command is registered under. The command behaves as if it
            # had been called by its registered name.
            if self.commands.get(cmd_name) is not cmd:
                for registered_name, candidate in self.commands.items():
                    if candidate is cmd:
                        cmd_name = registered_name
                        break

        return cmd_name if cmd else None, cmd, args[1:]
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
        # allow for 3 times the default spacing
        if len(commands):
            limit = formatter.width - 6 - max(len(cmd[0]) for cmd in commands)

            rows = []
            for subcommand, cmd in commands:
                help = cmd.get_short_help_str(limit)
                rows.append((subcommand, help))

            if rows:
                with formatter.section(_("Commands")):
                    formatter.write_dl(rows)
=======
        # allow for 3 times the default spacing
        if len(commands):
            # Show each command once, with its aliases after the name.
            display = []
            for subcommand, cmd in commands:
                if cmd.aliases:
                    display.append(f"{subcommand} ({', '.join(cmd.aliases)})")
                else:
                    display.append(subcommand)

            limit = formatter.width - 6 - max(len(name) for name in display)

            rows = []
            for (subcommand, cmd), name in zip(commands, display):
                help = cmd.get_short_help_str(limit)
                rows.append((name, help))

            if rows:
                with formatter.section(_("Commands")):
                    formatter.write_dl(rows)
>>>>>>> REPLACE