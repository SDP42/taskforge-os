# Handover brief — `click-command-aliases-icase`

The first attempt crashed: **50 existing click test(s) broke**, so the reward rule scored it **0.0** even though 15/16 feature tests passed.
Code Blue removed 1 culprit hunk(s) and re-graded the rest: reward **1.0** (16/16 feature tests, 0 regressions).

## Start from

`git apply salvaged.patch` — it already passes these checks. Then finish the task in `instruction.md`.

## Keep (already working)

- src/click/core.py · class Command: — aliases: cabc.Sequence[str] | str | None = None,
- src/click/core.py · class Command: — if isinstance(aliases, str):
- src/click/core.py · class Command: — **({"aliases": list(self.aliases)} if self.aliases else {}),
- src/click/core.py · class Group(Command): — self._check_aliases(name, cmd)
- src/click/core.py · class Group(Command): — def _resolve_alias(self, cmd_name: str) -> str | None:
- src/click/core.py · class Group(Command): — if cmd.aliases:
- src/click/core.py · class Group(Command): — # An alias resolves to the name the command is registered under, so

## Do not repeat

- src/click/core.py · class Parameter(ABC): — if not ctx.resilient_parsing:
  broke 50 test(s), e.g. `tests/test_arguments.py::test_bad_defaults_for_nargs[-Error: Invalid value for '[A]...': Value must be an iterable.]`, `tests/test_arguments.py::test_bad_defaults_for_nargs[12-Error: Invalid value for '[A]...': Value must be an iterable.]`, `tests/test_arguments.py::test_bad_defaults_for_nargs[7.9-Error: Invalid value for '[A]...': Value must be an iterable.]`

```diff
@@ -2810,7 +2875,7 @@ class Parameter(ABC):
             try:
                 value = self.process_value(ctx, value)
             except Exception:
-                if not ctx.resilient_parsing:
+                if ctx.resilient_parsing:
                     raise
                 # In resilient parsing mode, we do not want to fail the command if the
                 # value is incompatible with the parameter type, so we reset the value
```

## Still to deliver

- nothing: the salvaged work completes the task
