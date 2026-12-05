# Task catalogue

Generated from each package's `task.toml` (never hand-edited). Every task starts from the unmodified starting commit recorded under `base_commit`; `instruction.md` is the only file the agent sees.

## Submitted tasks (seed 42)

| Task | Family | Starting commit | F2P | P2P | Mutation score | Difficulty |
|---|---|---|---|---|---|---|
| [`click-bytesize-param-type-1024`](tasks/click-bytesize-param-type-1024/instruction.md) | new-param-type | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 24 | 2434 | 1.0 | medium |
| [`click-choice-suggestions-06`](tasks/click-choice-suggestions-06/instruction.md) | changed-error-behaviour | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 11 | 2434 | 1.0 | easy |
| [`click-command-aliases-icase`](tasks/click-command-aliases-icase/instruction.md) | command-dispatch | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 16 | 2434 | 1.0 | hard |
| [`click-command-examples-prompt`](tasks/click-command-examples-prompt/instruction.md) | help-output | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 10 | 2434 | 1.0 | medium |
| [`click-completion-deprecated-hide`](tasks/click-completion-deprecated-hide/instruction.md) | shell-completion | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 9 | 2434 | 1.0 | medium |
| [`click-duration-param-type-seconds`](tasks/click-duration-param-type-seconds/instruction.md) | new-param-type | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 21 | 2434 | 1.0 | medium |
| [`click-envvar-separator-strip`](tasks/click-envvar-separator-strip/instruction.md) | configuration-sources | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 12 | 2434 | 1.0 | medium |
| [`click-interrupt-exit-code`](tasks/click-interrupt-exit-code/instruction.md) | exit-status | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 15 | 2434 | 1.0 | medium |
| [`click-no-color-force-color`](tasks/click-no-color-force-color/instruction.md) | environment-behaviour | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 13 | 2434 | 1.0 | easy |
| [`click-option-conflicts-env`](tasks/click-option-conflicts-env/instruction.md) | option-interaction | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 13 | 2434 | 1.0 | medium |
| [`click-prompt-max-attempts-confirm`](tasks/click-prompt-max-attempts-confirm/instruction.md) | interactive-input | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 11 | 2434 | 1.0 | medium |

### `click-bytesize-param-type-1024` — Add a `ByteSize` parameter type

- New ParamType that parses human-readable sizes into bytes
- Variant: `{"base": 1024, "label": "binary (JEDEC)"}`
- Public API: `click.ByteSize(min=None, max=None)`
- Behaviours tested: unit parsing; KB = 1024 bytes; exact decimal rounding; inclusive bounds; public export
- Validate: `harbor run -p submission/tasks/click-bytesize-param-type-1024 -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-choice-suggestions-06` — "Did you mean …?" for invalid `Choice` values

- Opt-in 'Did you mean …?' for invalid choice values
- Variant: `{"cutoff": 0.6}`
- Public API: `click.Choice(..., suggest=False)`
- Behaviours tested: error-message change; fuzzy matching with a cut-off; normalisation-aware; opt-in flag keeps old behaviour
- Validate: `harbor run -p submission/tasks/click-choice-suggestions-06 -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-command-aliases-icase` — Command aliases

- Subcommands can be invoked by short alternative names
- Variant: `{"ignore_case": true}`
- Public API: `click.Command(..., aliases=None)`, `click.Group.get_command (alias lookup)`
- Behaviours tested: subcommand resolution; canonical-name rewrite; help listing; clash detection (ValueError); chained groups; case-matching rule; aliases listed in info dict when set
- Validate: `harbor run -p submission/tasks/click-command-aliases-icase -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-command-examples-prompt` — An "Examples" section in command help

- Commands can declare usage examples rendered in --help
- Variant: `{"prompt": "$ "}`
- Public API: `click.Command(..., examples=None)`, `Command.format_examples(ctx, formatter)`
- Behaviours tested: new help section; section ordering; no re-wrapping; string and tuple examples; examples listed in info dict when set
- Validate: `harbor run -p submission/tasks/click-command-examples-prompt -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-completion-deprecated-hide` — Shell completion should not push users towards deprecated commands and options

- Shell completion treats deprecated commands and options differently
- Variant: `{"rule": "hide"}`
- Public API: `CompletionItem.deprecated metadata`
- Behaviours tested: shell completion of commands and options; deprecation metadata; fallback when nothing else matches; chained groups
- Validate: `harbor run -p submission/tasks/click-completion-deprecated-hide -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-duration-param-type-seconds` — Add a `Duration` parameter type

- New ParamType that parses compound durations into timedelta
- Variant: `{"bare": "seconds", "weeks": true}`
- Public API: `click.Duration(min=None, max=None)`
- Behaviours tested: compound unit parsing; bare number = seconds; unit aliases; repeated-unit rule; timedelta bounds
- Validate: `harbor run -p submission/tasks/click-duration-param-type-seconds -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-envvar-separator-strip` — Custom separator for multi-value environment variables

- Multi-value options choose how environment values are split
- Variant: `{"strip": true}`
- Public API: `click.Option(..., envvar_separator=None)`
- Behaviours tested: environment value splitting; nargs batching; auto_envvar_prefix; construction-time validation; item clean-up rule; separator listed in info dict when set
- Validate: `harbor run -p submission/tasks/click-envvar-separator-strip -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-interrupt-exit-code` — Let a program choose its exit status for Ctrl+C

- Programs can exit with their own status (e.g. 130) when interrupted
- Variant: `{"message": true}`
- Public API: `click.Command(..., interrupt_exit_code=None)`, `click.Abort(interrupted=...)`
- Behaviours tested: exit statuses; Ctrl+C vs end of input vs declined confirmation; prompt and confirm; entry-point setting; standalone vs embedded mode
- Validate: `harbor run -p submission/tasks/click-interrupt-exit-code -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-no-color-force-color` — Honour the `NO_COLOR` convention

- Colour output respects the NO_COLOR convention
- Variant: `{"force_color": true}`
- Public API: `NO_COLOR environment variable + FORCE_COLOR`
- Behaviours tested: environment-driven output; precedence rules (argument > context > environment); empty-value semantics; terminal vs non-terminal streams
- Validate: `harbor run -p submission/tasks/click-no-color-force-color -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-option-conflicts-env` — Mutually exclusive options: `conflicts_with`

- Options can declare parameters they cannot be combined with
- Variant: `{"env": true, "word": "together with"}`
- Public API: `click.Option(..., conflicts_with=None)`
- Behaviours tested: cross-option validation; value-source rules (command line / env / default); usage error exit 2; conflicts listed in info dict when set
- Validate: `harbor run -p submission/tasks/click-option-conflicts-env -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-prompt-max-attempts-confirm` — Limit invalid answers in `click.prompt` (`max_attempts`)

- click.prompt can give up after N invalid answers
- Variant: `{"count_mismatch": true, "message": "Giving up after {count} failed attempts."}`
- Public API: `click.prompt(..., max_attempts=None)`
- Behaviours tested: interactive retry loop; abort semantics; default and empty-input handling; argument validation; confirmation interplay
- Validate: `harbor run -p submission/tasks/click-prompt-max-attempts-confirm -a oracle -k 1 -o out/oracle --no-delete -y`

## Additional validated variants (`python -m taskfactory sweep`)

| Task | Family | Starting commit | F2P | P2P | Mutation score | Difficulty |
|---|---|---|---|---|---|---|
| [`click-bytesize-param-type-1000`](variants/click-bytesize-param-type-1000/instruction.md) | new-param-type | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 24 | 2434 | 1.0 | medium |
| [`click-choice-suggestions-075`](variants/click-choice-suggestions-075/instruction.md) | changed-error-behaviour | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 11 | 2434 | 1.0 | easy |
| [`click-command-aliases`](variants/click-command-aliases/instruction.md) | command-dispatch | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 15 | 2434 | 1.0 | hard |
| [`click-command-examples-plain`](variants/click-command-examples-plain/instruction.md) | help-output | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 10 | 2434 | 1.0 | medium |
| [`click-completion-deprecated-last`](variants/click-completion-deprecated-last/instruction.md) | shell-completion | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 9 | 2434 | 1.0 | medium |
| [`click-duration-param-type-minutes`](variants/click-duration-param-type-minutes/instruction.md) | new-param-type | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 21 | 2434 | 1.0 | medium |
| [`click-envvar-separator-exact`](variants/click-envvar-separator-exact/instruction.md) | configuration-sources | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 12 | 2434 | 1.0 | medium |
| [`click-interrupt-exit-code-quiet`](variants/click-interrupt-exit-code-quiet/instruction.md) | exit-status | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 15 | 2434 | 1.0 | medium |
| [`click-no-color`](variants/click-no-color/instruction.md) | environment-behaviour | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 10 | 2434 | 1.0 | easy |
| [`click-option-conflicts`](variants/click-option-conflicts/instruction.md) | option-interaction | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 12 | 2434 | 1.0 | medium |
| [`click-prompt-max-attempts`](variants/click-prompt-max-attempts/instruction.md) | interactive-input | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 11 | 2434 | 1.0 | medium |

### `click-bytesize-param-type-1000` — Add a `ByteSize` parameter type

- New ParamType that parses human-readable sizes into bytes
- Variant: `{"base": 1000, "label": "decimal (SI)"}`
- Public API: `click.ByteSize(min=None, max=None)`
- Behaviours tested: unit parsing; KB = 1000 bytes; exact decimal rounding; inclusive bounds; public export
- Validate: `harbor run -p submission/variants/click-bytesize-param-type-1000 -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-choice-suggestions-075` — "Did you mean …?" for invalid `Choice` values

- Opt-in 'Did you mean …?' for invalid choice values
- Variant: `{"cutoff": 0.75}`
- Public API: `click.Choice(..., suggest=False)`
- Behaviours tested: error-message change; fuzzy matching with a cut-off; normalisation-aware; opt-in flag keeps old behaviour
- Validate: `harbor run -p submission/variants/click-choice-suggestions-075 -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-command-aliases` — Command aliases

- Subcommands can be invoked by short alternative names
- Variant: `{"ignore_case": false}`
- Public API: `click.Command(..., aliases=None)`, `click.Group.get_command (alias lookup)`
- Behaviours tested: subcommand resolution; canonical-name rewrite; help listing; clash detection (ValueError); chained groups; case-matching rule; aliases listed in info dict when set
- Validate: `harbor run -p submission/variants/click-command-aliases -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-command-examples-plain` — An "Examples" section in command help

- Commands can declare usage examples rendered in --help
- Variant: `{"prompt": ""}`
- Public API: `click.Command(..., examples=None)`, `Command.format_examples(ctx, formatter)`
- Behaviours tested: new help section; section ordering; no re-wrapping; string and tuple examples; examples listed in info dict when set
- Validate: `harbor run -p submission/variants/click-command-examples-plain -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-completion-deprecated-last` — Shell completion should not push users towards deprecated commands and options

- Shell completion treats deprecated commands and options differently
- Variant: `{"rule": "last"}`
- Public API: `CompletionItem.deprecated metadata`
- Behaviours tested: shell completion of commands and options; deprecation metadata; stable ordering rule; chained groups
- Validate: `harbor run -p submission/variants/click-completion-deprecated-last -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-duration-param-type-minutes` — Add a `Duration` parameter type

- New ParamType that parses compound durations into timedelta
- Variant: `{"bare": "minutes", "weeks": false}`
- Public API: `click.Duration(min=None, max=None)`
- Behaviours tested: compound unit parsing; bare number = minutes; unit aliases; repeated-unit rule; timedelta bounds
- Validate: `harbor run -p submission/variants/click-duration-param-type-minutes -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-envvar-separator-exact` — Custom separator for multi-value environment variables

- Multi-value options choose how environment values are split
- Variant: `{"strip": false}`
- Public API: `click.Option(..., envvar_separator=None)`
- Behaviours tested: environment value splitting; nargs batching; auto_envvar_prefix; construction-time validation; item clean-up rule; separator listed in info dict when set
- Validate: `harbor run -p submission/variants/click-envvar-separator-exact -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-interrupt-exit-code-quiet` — Let a program choose its exit status for Ctrl+C

- Programs can exit with their own status (e.g. 130) when interrupted
- Variant: `{"message": false}`
- Public API: `click.Command(..., interrupt_exit_code=None)`, `click.Abort(interrupted=...)`
- Behaviours tested: exit statuses; Ctrl+C vs end of input vs declined confirmation; prompt and confirm; entry-point setting; standalone vs embedded mode
- Validate: `harbor run -p submission/variants/click-interrupt-exit-code-quiet -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-no-color` — Honour the `NO_COLOR` convention

- Colour output respects the NO_COLOR convention
- Variant: `{"force_color": false}`
- Public API: `NO_COLOR environment variable`
- Behaviours tested: environment-driven output; precedence rules (argument > context > environment); empty-value semantics; terminal vs non-terminal streams
- Validate: `harbor run -p submission/variants/click-no-color -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-option-conflicts` — Mutually exclusive options: `conflicts_with`

- Options can declare parameters they cannot be combined with
- Variant: `{"env": false, "word": "together with"}`
- Public API: `click.Option(..., conflicts_with=None)`
- Behaviours tested: cross-option validation; value-source rules (command line / env / default); usage error exit 2; conflicts listed in info dict when set
- Validate: `harbor run -p submission/variants/click-option-conflicts -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-prompt-max-attempts` — Limit invalid answers in `click.prompt` (`max_attempts`)

- click.prompt can give up after N invalid answers
- Variant: `{"count_mismatch": false, "message": "Too many invalid attempts ({count})."}`
- Public API: `click.prompt(..., max_attempts=None)`
- Behaviours tested: interactive retry loop; abort semantics; default and empty-input handling; argument validation; confirmation interplay
- Validate: `harbor run -p submission/variants/click-prompt-max-attempts -a oracle -k 1 -o out/oracle --no-delete -y`

