src/click/core.py
<<<<<<< SEARCH
        deprecated: bool | str = False,
        **attrs: t.Any,
    ) -> None:
        super().__init__(
            param_decls,
            type=type,
            multiple=multiple,
            deprecated=deprecated,
            help=help,
            **attrs,
        )

        # Phase 1: prompt-related attributes. ``_infer_flag_kind`` reads ``self.prompt``
=======
        deprecated: bool | str = False,
        envvar_separator: str | None = None,
        **attrs: t.Any,
    ) -> None:
        super().__init__(
            param_decls,
            type=type,
            multiple=multiple,
            deprecated=deprecated,
            help=help,
            **attrs,
        )

        if envvar_separator is not None:
            if envvar_separator == "":
                raise ValueError("'envvar_separator' cannot be an empty string.")
            if not (self.multiple or self.nargs > 1):
                raise TypeError(
                    "'envvar_separator' is only valid for options that take"
                    " several values ('multiple' or 'nargs' > 1)."
                )

        self.envvar_separator = envvar_separator

        # Phase 1: prompt-related attributes. ``_infer_flag_kind`` reads ``self.prompt``
>>>>>>> REPLACE

src/click/core.py
<<<<<<< SEARCH
        # Split the envvar value if it is allowed to be repeated.
        value_depth = (self.nargs != 1) + bool(self.multiple)
        if value_depth > 0:
            multi_rv = self.type.split_envvar_value(rv)
            if self.multiple and self.nargs != 1:
                multi_rv = batch(multi_rv, self.nargs)  # type: ignore[assignment]

            return multi_rv

        return rv
=======
        # Split the envvar value if it is allowed to be repeated.
        value_depth = (self.nargs != 1) + bool(self.multiple)
        if value_depth > 0:
            if self.envvar_separator is not None:
                multi_rv = [
                    item
                    for item in (part.strip() for part in rv.split(self.envvar_separator))
                    if item
                ]
            else:
                multi_rv = self.type.split_envvar_value(rv)
            if self.multiple and self.nargs != 1:
                multi_rv = batch(multi_rv, self.nargs)  # type: ignore[assignment]

            return multi_rv

        return rv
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
        if self.envvar_separator is not None:
            info_dict["envvar_separator"] = self.envvar_separator
        return info_dict
>>>>>>> REPLACE