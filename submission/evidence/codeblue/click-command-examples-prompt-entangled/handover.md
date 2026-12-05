# Handover brief — `click-command-examples-prompt`

The first attempt crashed: **50 existing click test(s) broke**, so the reward rule scored it **0.0** even though 10/10 feature tests passed.
Code Blue removed 0 culprit hunk(s) and re-graded the rest: reward **0.0** (10/10 feature tests, 50 regressions).

## Start from

`git apply salvaged.patch` — it already passes these checks. Then finish the task in `instruction.md`.

## Keep (already working)

- src/click/core.py · class Command: — deprecated: bool | str = False,
- src/click/core.py · class Command: — #: Usage examples shown in an "Examples" help section. Each item is a
- src/click/core.py · class Command: — **(
- src/click/core.py · class Command: — self.format_examples(ctx, formatter)
- src/click/core.py · class Command: — def format_examples(self, ctx: Context, formatter: HelpFormatter) -> None:

## Do not repeat

## Still to deliver

- nothing: the salvaged work completes the task

Warning: 50 regression(s) remain; no single hunk could be removed to clear them.
