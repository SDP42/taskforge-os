# Handover brief — `click-interrupt-exit-code`

The first attempt crashed: **27 existing click test(s) broke**, so the reward rule scored it **0.0** even though 15/15 feature tests passed.
Code Blue removed 1 culprit hunk(s) and re-graded the rest: reward **1.0** (15/15 feature tests, 0 regressions).

## Start from

`git apply salvaged.patch` — it already passes these checks. Then finish the task in `instruction.md`.

## Keep (already working)

- src/click/core.py · class Command: — :param interrupt_exit_code: the exit status when the user
- src/click/core.py · class Command: — interrupt_exit_code: int | None
- src/click/core.py · class Command: — interrupt_exit_code: int | None = None,
- src/click/core.py · class Command: — self.interrupt_exit_code = interrupt_exit_code
- src/click/core.py · class Command: — except Abort:
- src/click/exceptions.py · class FileError(ClickException): — """An internal signalling exception that signals Click to abort."""
- src/click/termui.py · def prompt( — except (KeyboardInterrupt, EOFError):
- src/click/termui.py · def confirm( — except (KeyboardInterrupt, EOFError):

## Do not repeat

- src/click/core.py · class Command: — while ctx.parent is not None:
  broke 27 test(s), e.g. `tests/test_shell_completion.py::test_add_different_name`, `tests/test_shell_completion.py::test_chained`, `tests/test_shell_completion.py::test_choice_conflicting_prefix`

```diff
@@ -1448,7 +1455,7 @@ class Command:
                     if name.startswith(incomplete)
                 )
 
-        while ctx.parent is not None:
+        while ctx.parent is None:
             ctx = ctx.parent
 
             if isinstance(ctx.command, Group) and ctx.command.chain:
```

## Still to deliver

- nothing: the salvaged work completes the task
