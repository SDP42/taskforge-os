src/click/core.py
<<<<<<< SEARCH
        show_envvar: bool = False,
        deprecated: bool | str = False,
        **attrs: t.Any,
    ) -> None:
=======
        show_envvar: bool = False,
        deprecated: bool | str = False,
        conflicts_with: cabc.Sequence[str] | str | None = None,
        **attrs: t.Any,
    ) -> None:
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
        self.allow_from_autoenv = allow_from_autoenv
        self.show_default = show_default
        self.show_choices = show_choices
        self.show_envvar = show_envvar

        # Phase 5: validate. Raises on illegal kwarg combinations.
        self._validate(prompt, deprecated)
=======
        self.allow_from_autoenv = allow_from_autoenv
        self.show_default = show_default
        self.show_choices = show_choices
        self.show_envvar = show_envvar

        if conflicts_with is None:
            self.conflicts_with = ()
        elif isinstance(conflicts_with, str):
            self.conflicts_with = (conflicts_with,)
        else:
            self.conflicts_with = tuple(conflicts_with)

        # Phase 5: validate. Raises on illegal kwarg combinations.
        self._validate(prompt, deprecated)
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
        info_dict = super().to_info_dict()
        info_dict.update(
            default=self._hide_unset(self._resolve_lazy_default(self.default)),
            prompt=self.prompt,
            is_flag=self.is_flag,
            flag_value=self.flag_activation_value,
            count=self.count,
            hidden=self.hidden,
        )
        return info_dict
=======
        info_dict = super().to_info_dict()
        info_dict.update(
            default=self._hide_unset(self._resolve_lazy_default(self.default)),
            prompt=self.prompt,
            is_flag=self.is_flag,
            flag_value=self.flag_activation_value,
            count=self.count,
            hidden=self.hidden,
        )
        if self.conflicts_with:
            info_dict["conflicts_with"] = list(self.conflicts_with)
        return info_dict
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
        for name, value in ctx.params.items():
            if value is UNSET:
                ctx.params[name] = None

        if args and not ctx.allow_extra_args and not ctx.resilient_parsing:
=======
        for name, value in ctx.params.items():
            if value is UNSET:
                ctx.params[name] = None

        if not ctx.resilient_parsing:
            self._check_conflicts(ctx)

        if args and not ctx.allow_extra_args and not ctx.resilient_parsing:
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
        ctx.args = args
        ctx._opt_prefixes.update(parser._opt_prefixes)
        return args

    def invoke(self, ctx: Context) -> t.Any:
=======
        ctx.args = args
        ctx._opt_prefixes.update(parser._opt_prefixes)
        return args

    def _check_conflicts(self, ctx: Context) -> None:
        """Check that no option is used together with a parameter it conflicts with.

        :meta private:
        """
        params_by_name = {param.name: param for param in self.get_params(ctx)}

        for param in self.get_params(ctx):
            if not isinstance(param, Option) or not param.conflicts_with:
                continue

            if ctx.get_parameter_source(param.name) not in (
                ParameterSource.COMMANDLINE,
                ParameterSource.ENVIRONMENT,
            ):
                continue

            for conflict_name in param.conflicts_with:
                conflict_param = params_by_name.get(conflict_name)
                if conflict_param is None:
                    continue

                if ctx.get_parameter_source(conflict_param.name) in (
                    ParameterSource.COMMANDLINE,
                    ParameterSource.ENVIRONMENT,
                ):
                    if isinstance(conflict_param, Option):
                        other_name = conflict_param.opts[0]
                    else:
                        other_name = conflict_param.name

                    ctx.fail(
                        f"Option '{param.opts[0]}' cannot be used together with '{other_name}'."
                    )

    def invoke(self, ctx: Context) -> t.Any:
>>>>>>> REPLACE