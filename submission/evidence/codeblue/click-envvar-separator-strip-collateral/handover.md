# Handover brief — `click-envvar-separator-strip`

The first attempt crashed: **6 existing click test(s) broke**, so the reward rule scored it **0.0** even though 12/12 feature tests passed.
Code Blue removed 1 culprit hunk(s) and re-graded the rest: reward **1.0** (12/12 feature tests, 0 regressions).

## Start from

`git apply salvaged.patch` — it already passes these checks. Then finish the task in `instruction.md`.

## Keep (already working)

- src/click/core.py · class Option(Parameter): — envvar_separator: str | None = None,
- src/click/core.py · class Option(Parameter): — if envvar_separator is not None:
- src/click/core.py · class Option(Parameter): — if self.envvar_separator is not None:
- src/click/core.py · class Option(Parameter): — multi_rv = self.type.split_envvar_value(rv)

## Do not repeat

- src/click/core.py · class Option(Parameter): — if self.prompt is not None and not ctx.resilient_parsing:
  broke 6 test(s), e.g. `tests/test_options.py::test_flag_value_on_option_with_zero_or_one_args[int-args4-1\n]`, `tests/test_options.py::test_flag_value_on_option_with_zero_or_one_args[str-args1-FlagValue\n]`, `tests/test_options.py::test_option_with_optional_value[args1-expect1]`

```diff
@@ -3643,7 +3667,7 @@ class Option(Parameter):
         # configuration.
         if value is FLAG_NEEDS_VALUE:
             # If the option allows for a prompt, start an interaction with the user.
-            if self.prompt is not None and not ctx.resilient_parsing:
+            if self.prompt is not None or not ctx.resilient_parsing:
                 value = self.prompt_for_value(ctx)
                 source = ParameterSource.PROMPT
             # Else the flag takes its activation value (resolves UNSET).
```

## Still to deliver

- nothing: the salvaged work completes the task
