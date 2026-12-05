# Handover brief — `click-command-aliases-icase`

The first attempt crashed: **50 existing click test(s) broke**, so the reward rule scored it **0.0** even though 9/16 feature tests passed.
Code Blue removed 0 culprit hunk(s) and re-graded the rest: reward **0.0** (9/16 feature tests, 50 regressions).

## Start from

`git apply salvaged.patch` — it already passes these checks. Then finish the task in `instruction.md`.

## Keep (already working)

- src/click/core.py · class Command: — deprecated: bool | str = False,
- src/click/core.py · class Command: — if isinstance(aliases, str):
- src/click/core.py · class Command: — **({"aliases": list(self.aliases)} if self.aliases else {}),
- src/click/core.py · class Group(Command): — self._check_aliases(name, cmd)
- src/click/core.py · class Group(Command): — def _resolve_alias(self, cmd_name: str) -> str | None:
- src/click/core.py · class Group(Command): — if cmd.aliases:
- src/click/core.py · class Group(Command): — # An alias resolves to the name the command is registered under, so

## Do not repeat

## Still to deliver

- `tests/test_tf_command_aliases.py::test_aliases_ignore_case`
- `tests/test_tf_command_aliases.py::test_aliases_work_in_chained_groups`
- `tests/test_tf_command_aliases.py::test_commands_without_aliases_work_as_before`
- `tests/test_tf_command_aliases.py::test_every_alias_runs_the_command`
- `tests/test_tf_command_aliases.py::test_group_help_lists_aliases_after_the_name`
- `tests/test_tf_command_aliases.py::test_help_through_an_alias_shows_the_real_command_path`
- `tests/test_tf_command_aliases.py::test_re_registering_a_name_replaces_the_command_and_its_aliases`

Warning: 50 regression(s) remain; no single hunk could be removed to clear them.
