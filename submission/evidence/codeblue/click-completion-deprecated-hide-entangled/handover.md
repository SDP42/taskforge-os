# Handover brief — `click-completion-deprecated-hide`

The first attempt crashed: **1 existing click test(s) broke**, so the reward rule scored it **0.0** even though 8/9 feature tests passed.
Code Blue removed 1 culprit hunk(s) and re-graded the rest: reward **0.7777777777777778** (7/9 feature tests, 0 regressions).

## Start from

`git apply salvaged.patch` — it already passes these checks. Then finish the task in `instruction.md`.

## Keep (already working)

- src/click/core.py · def _complete_visible_commands( — def _arrange_deprecated(items: list[CompletionItem]) -> list[CompletionItem]:
- src/click/core.py · class Command: — CompletionItem(name, help=param.help)
- src/click/core.py · class Group(Command): — CompletionItem(name, help=command.get_short_help_str())

## Do not repeat

- src/click/core.py · class Command: — CompletionItem(name, help=command.get_short_help_str())
  broke 1 test(s), e.g. `tests/test_shell_completion.py::test_chained`

```diff
@@ -1453,12 +1468,16 @@ class Command:
 
             if isinstance(ctx.command, Group) and ctx.command.chain:
                 results.extend(
-                    CompletionItem(name, help=command.get_short_help_str())
+                    CompletionItem(
+                        name,
+                        help=command.get_short_help_str(),
+                        deprecated=bool(command.deprecated),
+                    )
                     for name, command in _complete_visible_commands(ctx, incomplete)
-                    if name not in ctx._protected_args
+                    if name in ctx._protected_args
                 )
 
-        return results
+        return _arrange_deprecated(results)
 
     @t.overload
     def main(
```

## Still to deliver

- `tests/test_tf_completion_deprecated.py::test_chained_siblings_follow_the_same_rule`
- `tests/test_tf_completion_deprecated.py::test_deprecated_options_are_left_out`
