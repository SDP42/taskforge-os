# Limit invalid answers in `click.prompt` (`max_attempts`)

`click.prompt` re-asks forever when the answer does not convert (for example a non-number for `type=int`).
In scripts and CI that turns into an infinite loop; interactive tools also want to give up after a few tries.

## Requirements

- `click.prompt` accepts a new keyword argument `max_attempts: int | None = None` (add it to every typed
  overload as well as the implementation).
- `None` keeps today's behaviour: re-ask until the value converts.
- Otherwise each answer that fails conversion counts as one attempt. The usual
  `Error: <conversion message>` line is still printed for it. When the number of failed attempts reaches
  `max_attempts`, print one more line — `Error: Too many invalid attempts (<count>).` (where `<count>` is the
  number of failed attempts) — on the same stream as the other errors (`err`) and raise `click.Abort`
  (so a command exits with status 1 and `Aborted!`).
- Pressing Enter on an empty answer when a `default` exists uses the default as today and is **not** a failed
  attempt. Confirmation-prompt mismatches are not counted either.
- `max_attempts` lower than 1 raises `ValueError("max_attempts must be at least 1.")` before prompting.

## Example

A command that calls `click.prompt("Age", type=int, max_attempts=2)` and receives the answers `a`, `b`:

```
Age: a
Error: 'a' is not a valid integer.
Age: b
Error: 'b' is not a valid integer.
Error: Too many invalid attempts (2).
Aborted!
```

## Constraints

Do not change any other prompt behaviour; all existing tests must keep passing.
