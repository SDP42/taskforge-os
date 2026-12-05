# Let a program choose its exit status for Ctrl+C

Shells, `make` and most Unix tools report an interrupted program with exit status **130** (128 + SIGINT).
A click program always exits with **1**, the same status as any other failure, so scripts and CI cannot
tell "the user pressed Ctrl+C" apart from "the command failed". Changing the default would break programs
that rely on it, so this is opt-in.

## Requirements

- `click.Command` (and so `click.Group` and the `@click.command` / `@click.group` decorators) accepts a
  new keyword argument `interrupt_exit_code: int | None = None`, stored as the attribute of the same name.
- When it is set on the command whose `main()` runs (the program's entry point; for a group, the group
  itself, not its subcommands), a Ctrl+C (`KeyboardInterrupt`) exits with that status in standalone mode.
  This covers Ctrl+C while the command runs and while `click.prompt` (visible or hidden input, including
  option prompts) or `click.confirm` is waiting for an answer.
- With `None` (the default) nothing changes: status 1 and the current output.
- Everything else keeps exit status **1** even when the setting is used: end of input (Ctrl+D / closed
  stdin) at a prompt, a declined `click.confirm(..., abort=True)`, `ctx.abort()` and a plain
  `raise click.Abort()`. Other exit statuses (usage errors 2, `ClickException` 1, `ctx.exit(n)`) are
  unchanged.
- When the setting applies, Ctrl+C exits **quietly**: click does not write `Aborted!` (the blank line that closes the terminal's `^C` echo, written when the interrupt reaches the command itself, stays). Other aborts still write `Aborted!`.
- `click.Abort` records the reason: it takes a keyword-only `interrupted: bool = False` (positional
  arguments still work as for any exception) and exposes it as the `interrupted` attribute. Code may
  `raise click.Abort(interrupted=True)` itself to report an interrupt.
- With `standalone_mode=False`, an interrupt is still raised as `click.Abort` (chained from the original
  exception, as today), with `interrupted=True`; end of input gives `interrupted=False`.

## Example

```python
@click.command(interrupt_exit_code=130)
def deploy(): ...
```

```console
$ deploy     # user presses Ctrl+C
$ echo $?
130
```

## Constraints

Do not change other output or exit behaviour; all existing tests must keep passing.
