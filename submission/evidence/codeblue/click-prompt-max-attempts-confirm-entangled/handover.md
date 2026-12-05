# Handover brief — `click-prompt-max-attempts-confirm`

The first attempt crashed: **34 existing click test(s) broke**, so the reward rule scored it **0.0** even though 6/11 feature tests passed.
Code Blue removed 1 culprit hunk(s) and re-graded the rest: reward **0.45454545454545453** (5/11 feature tests, 0 regressions).

## Start from

`git apply salvaged.patch` — it already passes these checks. Then finish the task in `instruction.md`.

## Keep (already working)

- src/click/termui.py · def prompt( — max_attempts: int | None = None,
- src/click/termui.py · def prompt( — max_attempts: int | None = None,
- src/click/termui.py · def prompt( — max_attempts: int | None = None,
- src/click/termui.py · def prompt( — if max_attempts is not None and max_attempts < 1:
- src/click/termui.py · def prompt( — attempts += 1

## Do not repeat

- src/click/termui.py · def prompt( — attempts += 1
  broke 34 test(s), e.g. `tests/test_options.py::test_callback_validates_prompt`, `tests/test_stream_lifecycle.py::test_invoke_with_logger_and_prompt`, `tests/test_termui.py::test_editor_path_normalization[quoted windows path with spaces]`

```diff
@@ -273,8 +281,19 @@ def prompt(
         except UsageError as e:
             message = _mask_hidden_input(e.message, value) if hide_input else e.message
             echo(_("Error: {message}").format(message=message), err=err)
+            attempts += 1
+
+            if max_attempts is not None and attempts >= max_attempts:
+                echo(
+                    _("Error: Giving up after {count} failed attempts.").format(
+                        count=attempts
+                    ),
+                    err=err,
+                )
+                raise Abort() from None
+
             continue
-        if not confirmation_prompt:
+        if confirmation_prompt:
             return result
         while True:
             value2 = prompt_func(confirmation_prompt)
```

## Still to deliver

- `tests/test_tf_prompt_attempts.py::test_a_single_attempt`
- `tests/test_tf_prompt_attempts.py::test_conversion_failures_and_mismatches_share_the_count`
- `tests/test_tf_prompt_attempts.py::test_custom_value_proc_failures_count`
- `tests/test_tf_prompt_attempts.py::test_empty_input_without_default_is_not_an_attempt`
- `tests/test_tf_prompt_attempts.py::test_gives_up_after_max_attempts`
- `tests/test_tf_prompt_attempts.py::test_messages_go_to_the_error_stream`
