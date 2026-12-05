# Handover brief — `click-prompt-max-attempts-confirm`

The first attempt crashed: **14 existing click test(s) broke**, so the reward rule scored it **0.0** even though 11/11 feature tests passed.
Code Blue removed 1 culprit hunk(s) and re-graded the rest: reward **1.0** (11/11 feature tests, 0 regressions).

## Start from

`git apply salvaged.patch` — it already passes these checks. Then finish the task in `instruction.md`.

## Keep (already working)

- src/click/termui.py · def prompt( — max_attempts: int | None = None,
- src/click/termui.py · def prompt( — max_attempts: int | None = None,
- src/click/termui.py · def prompt( — max_attempts: int | None = None,
- src/click/termui.py · def prompt( — if max_attempts is not None and max_attempts < 1:
- src/click/termui.py · def prompt( — attempts += 1
- src/click/termui.py · def prompt( — attempts += 1

## Do not repeat

- src/click/termui.py · def confirm( — elif default is not None and value == "":
  broke 14 test(s), e.g. `tests/test_termui.py::test_flag_value_prompt[--flag-opt_params45-args45-[y/N]--False]`, `tests/test_termui.py::test_flag_value_prompt[--flag-opt_params48-args48-[y/N]--False]`, `tests/test_termui.py::test_flag_value_prompt[--flag-opt_params57-args57-[Y/n]--True]`

```diff
@@ -334,7 +363,7 @@ def confirm(
             rv = True
         elif value in ("n", "no"):
             rv = False
-        elif default is not None and value == "":
+        elif default is None and value == "":
             rv = default
         else:
             echo(_("Error: invalid input"), err=err)
```

## Still to deliver

- nothing: the salvaged work completes the task
