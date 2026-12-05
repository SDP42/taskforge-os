# Shell completion should not push users towards deprecated commands and options

click can mark commands and options as deprecated (`deprecated=True` or a message string). `--help` labels
them, and using them prints a warning. But shell completion (`ShellComplete.get_completions`, used by
`_PROG_COMPLETE` for bash, zsh and fish) still suggests them exactly like current ones, in the middle of the
list. Users keep tab-completing their way into names the program is trying to retire.

## Requirements

- Applies to completion of **subcommand names** of a group (including sibling commands of a chained group)
  and of **option names** (`--name`, and secondary names such as `--no-colour`).
- **Deprecated commands and options are left out of the suggestions** (like hidden ones), **unless nothing else matches** what the user has typed so far. Then the deprecated matches are offered, so an old name can still be completed. The rule applies to the whole list of suggestions.
- Every command and option suggestion carries metadata saying whether it is deprecated:
  `item.deprecated` is `True` for deprecated ones and `False` for the rest. Completion items for parameter
  values (for example `Choice` values) are not affected.
- The help text shown next to a suggestion is unchanged (deprecated items keep their `(DEPRECATED…)` label).
- Hidden commands and options are still never suggested, deprecated or not. Options already given on the
  command line are still left out as before.
- Deprecated commands and options keep working when used.

## Example

A group has `start`, `status`, `stop` and a deprecated `begin`:

```console
$ mytool <TAB>     # start  status  stop
$ mytool b<TAB>    # begin
```

## Constraints

Only click's completion of command and option names changes; all existing tests must keep passing.
