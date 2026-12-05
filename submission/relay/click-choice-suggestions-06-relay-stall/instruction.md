> **Relay task, leg 2.** A previous agent finished 1 of 2 parts of this change and then ran out of time. Its unfinished work is already in the repository: the latest commit, tagged `relay-baton`, touches `src/click/types.py`.
> 2 of the 11 hidden checks for this feature already pass and must keep passing; 9 do not pass yet. Read the previous work, keep what is right, and finish the feature below.

# "Did you mean …?" for invalid `Choice` values

When a user mistypes a choice (`--env stagin`) click lists every valid value, which is hard to scan when
there are many. Click already suggests close matches for unknown *option names* and *commands*; add the same
help for invalid **choice values**, as an opt-in.

## Requirements

- `click.Choice` gains a keyword argument `suggest: bool = False`, stored as the attribute `suggest`.
- When `suggest` is true and a value is not a valid choice, the existing error message is followed by a space
  and `Did you mean '<choice>'?` naming the single closest valid choice (the best match
  `difflib.get_close_matches` returns with **`cutoff=0.6`**), comparing *normalized* values (the same
  normalisation `Choice` already uses, so case-insensitive choices compare case-insensitively).
- The suggestion is part of the message built by `get_invalid_choice_message`, so it appears wherever click
  reports the invalid value: options, arguments and prompts alike.
- The suggestion shows the choice the way the existing error message shows choices (the normalized form —
  for a case-insensitive choice `Staging`, the suggestion is `'staging'`).
- If no choice is close enough, the message is exactly the current one, with nothing appended.
- With `suggest=False` (the default) behaviour and messages are completely unchanged.

## Examples

```python
click.Choice(["apple", "banana", "cherry"], suggest=True).convert("bananna", None, None)
# BadParameter: 'bananna' is not one of 'apple', 'banana', 'cherry'. Did you mean 'banana'?
```

On the command line, `--env stagin` for `Choice(["dev", "staging", "prod"], suggest=True)` exits with status 2
and `Error: Invalid value for '--env': 'stagin' is not one of 'dev', 'staging', 'prod'. Did you mean 'staging'?`

## Constraints

Keep `get_invalid_choice_message` as the place the message is built (subclasses override it). All existing
tests must keep passing.
