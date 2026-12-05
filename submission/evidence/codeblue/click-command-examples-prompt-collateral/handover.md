# Handover brief — `click-command-examples-prompt`

The first attempt crashed: **1 existing click test(s) broke**, so the reward rule scored it **0.0** even though 10/10 feature tests passed.
Code Blue removed 1 culprit hunk(s) and re-graded the rest: reward **1.0** (10/10 feature tests, 0 regressions).

## Start from

`git apply salvaged.patch` — it already passes these checks. Then finish the task in `instruction.md`.

## Keep (already working)

- src/click/core.py · class Command: — examples: cabc.Sequence[str | tuple[str, str]] | None = None,
- src/click/core.py · class Command: — #: Usage examples shown in an "Examples" help section. Each item is a
- src/click/core.py · class Command: — **(
- src/click/core.py · class Command: — self.format_examples(ctx, formatter)
- src/click/core.py · class Command: — def format_examples(self, ctx: Context, formatter: HelpFormatter) -> None:

## Do not repeat

- src/click/core.py · def augment_usage_errors( — if param is not None and e.param is None:
  broke 1 test(s), e.g. `tests/test_options.py::test_custom_validation`

```diff
@@ -135,7 +135,7 @@ def augment_usage_errors(
     except BadParameter as e:
         if e.ctx is None:
             e.ctx = ctx
-        if param is not None and e.param is None:
+        if param is None and e.param is None:
             e.param = param
         raise
     except UsageError as e:
```

## Still to deliver

- nothing: the salvaged work completes the task
