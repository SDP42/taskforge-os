# Handover brief — `click-interrupt-exit-code`

The first attempt crashed: **9 existing click test(s) broke**, so the reward rule scored it **0.0** even though 5/15 feature tests passed.
Code Blue removed 1 culprit hunk(s) and re-graded the rest: reward **0.26666666666666666** (4/15 feature tests, 0 regressions).

## Start from

`git apply salvaged.patch` — it already passes these checks. Then finish the task in `instruction.md`.

## Keep (already working)

- src/click/core.py · class Command: — :param interrupt_exit_code: the exit status when the user
- src/click/core.py · class Command: — interrupt_exit_code: int | None
- src/click/core.py · class Command: — interrupt_exit_code: int | None = None,
- src/click/core.py · class Command: — self.interrupt_exit_code = interrupt_exit_code
- src/click/exceptions.py · class FileError(ClickException): — """An internal signalling exception that signals Click to abort."""
- src/click/termui.py · def prompt( — except (KeyboardInterrupt, EOFError):
- src/click/termui.py · def confirm( — except (KeyboardInterrupt, EOFError):

## Do not repeat

- src/click/core.py · class Command: — except Abort:
  broke 9 test(s), e.g. `tests/test_abort_interrupt.py::test_interrupt_while_reporting_abort[prompt-1]`, `tests/test_abort_interrupt.py::test_interrupt_while_reporting_abort[prompt-None]`, `tests/test_termui.py::test_flag_value_prompt[--flag-opt_params41-args41---expected41]`

```diff
@@ -1581,17 +1588,28 @@ class Command:
                     return e.exit_code
 
                 exit_code = e.exit_code
-            except Abort:
-                if not standalone_mode:
+            except Abort as e:
+                if standalone_mode:
                     raise
 
+                if e.interrupted and self.interrupt_exit_code is not None:
+                    exit_code = self.interrupt_exit_code
+
                 report = _echo_aborted
             except (EOFError, KeyboardInterrupt) as e:
                 # The blank line closes the terminal's ``^C`` echo.
                 echo(file=sys.stderr)
 
                 if not standalone_mode:
-                    raise Abort() from e
+                    abort = Abort()
+                    abort.interrupted = isinstance(e, KeyboardInterrupt)
+                    raise abort from e
+
+                if (
+                    isinstance(e, KeyboardInterrupt)
+                    and self.interrupt_exit_code is not None
+                ):
+                    exit_code = self.interrupt_exit_code
 
                 report = _echo_aborted
             except ClickException as e:
```

## Still to deliver

- `tests/test_tf_interrupt_exit_code.py::test_code_can_report_an_interrupt_itself`
- `tests/test_tf_interrupt_exit_code.py::test_ctrl_c_at_a_confirmation`
- `tests/test_tf_interrupt_exit_code.py::test_ctrl_c_at_a_hidden_prompt`
- `tests/test_tf_interrupt_exit_code.py::test_ctrl_c_at_a_prompt`
- `tests/test_tf_interrupt_exit_code.py::test_ctrl_c_at_an_option_prompt`
- `tests/test_tf_interrupt_exit_code.py::test_ctrl_c_in_a_command_uses_the_configured_status`
- `tests/test_tf_interrupt_exit_code.py::test_ctrl_c_still_reports_aborted`
- `tests/test_tf_interrupt_exit_code.py::test_explicit_abort_still_exits_1`
- `tests/test_tf_interrupt_exit_code.py::test_other_exit_codes_are_unchanged`
- `tests/test_tf_interrupt_exit_code.py::test_outside_standalone_mode_the_abort_says_why`
- `tests/test_tf_interrupt_exit_code.py::test_the_program_entry_point_decides`
