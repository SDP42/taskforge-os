# Handover brief — `click-completion-deprecated-hide`

The first attempt crashed: **50 existing click test(s) broke**, so the reward rule scored it **0.0** even though 9/9 feature tests passed.
Code Blue removed 1 culprit hunk(s) and re-graded the rest: reward **1.0** (9/9 feature tests, 0 regressions).

## Start from

`git apply salvaged.patch` — it already passes these checks. Then finish the task in `instruction.md`.

## Keep (already working)

- src/click/core.py · def _complete_visible_commands( — def _arrange_deprecated(items: list[CompletionItem]) -> list[CompletionItem]:
- src/click/core.py · class Command: — CompletionItem(name, help=param.help)
- src/click/core.py · class Command: — CompletionItem(name, help=command.get_short_help_str())
- src/click/core.py · class Group(Command): — CompletionItem(name, help=command.get_short_help_str())

## Do not repeat

- src/click/core.py · class Option(Parameter): — and not ctx.resilient_parsing
  broke 50 test(s), e.g. `tests/test_abort_interrupt.py::test_interrupt_while_reporting_abort[prompt-1]`, `tests/test_abort_interrupt.py::test_interrupt_while_reporting_abort[prompt-None]`, `tests/test_options.py::test_callback_validates_prompt`

```diff
@@ -3673,7 +3696,7 @@ class Option(Parameter):
             (value is UNSET or source >= ParameterSource.DEFAULT_MAP)
             and self.prompt is not None
             and (self.required or self.prompt_required)
-            and not ctx.resilient_parsing
+            and ctx.resilient_parsing
         ):
             value = self.prompt_for_value(ctx)
             source = ParameterSource.PROMPT
```

## Still to deliver

- nothing: the salvaged work completes the task
