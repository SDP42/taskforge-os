> **Relay task, leg 2.** A previous agent crashed into click's existing tests; Code Blue removed the damaging change and kept the rest. Its unfinished work is already in the repository: the latest commit, tagged `relay-baton`, touches `src/click/termui.py`.
> 5 of the 11 hidden checks for this feature already pass and must keep passing; 6 do not pass yet. Read the previous work, keep what is right, and finish the feature below.

# Limit invalid answers in `click.prompt` (`max_attempts`)

`click.prompt` re-asks forever when the answer does not convert (for example a non-number for `type=int`).
In scripts and CI that turns into an infinite loop; interactive tools also want to give up after a few tries.

## Requirements

- `click.prompt` accepts a new keyword argument `max_attempts: int | None = None` (add it to every typed
  overload as well as the implementation).
- `None` keeps today's behaviour: re-ask until the value converts.
- Otherwise each answer that fails conversion (the type, or a custom `value_proc`, raising a usage error) counts
  as one failed attempt. The usual `Error: <conversion message>` line is still printed for it.
- A confirmation-prompt mismatch (`Error: The two entered values do not match.`) **also counts** as one failed attempt, sharing the same counter as conversion failures.
- When the number of failed attempts reaches `max_attempts`, print one more line —
  `Error: Giving up after <count> failed attempts.` (where `<count>` is the number of failed attempts) — on the same
  stream as the other errors (`err`) and raise `click.Abort` (so a command exits with status 1 and `Aborted!`).
- An empty answer is never a failed attempt: with a `default` the default is used as today, without one the
  question is simply asked again.
- `max_attempts` lower than 1 raises `ValueError("max_attempts must be at least 1.")` before prompting.

## Example

A command that calls `click.prompt("Age", type=int, max_attempts=2)` and receives the answers `a`, `b`:

```
Age: a
Error: 'a' is not a valid integer.
Age: b
Error: 'b' is not a valid integer.
Error: Giving up after 2 failed attempts.
Aborted!
```

## Constraints

Do not change any other prompt behaviour; all existing tests must keep passing.
