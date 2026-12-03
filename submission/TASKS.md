# Task catalogue

Generated from each package's `task.toml` (never hand-edited). Every task starts from the unmodified starting commit recorded under `base_commit`; `instruction.md` is the only file the agent sees.

## Submitted tasks (seed 42)

| Task | Family | Starting commit | F2P | P2P | Mutation score | Difficulty |
|---|---|---|---|---|---|---|
| [`click-bytesize-param-type-1024`](tasks/click-bytesize-param-type-1024/instruction.md) | new-param-type | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 24 | 2434 | 1.0 | medium |
| [`click-choice-suggestions-06`](tasks/click-choice-suggestions-06/instruction.md) | changed-error-behaviour | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 6 | 2434 | 0.8 | easy |
| [`click-command-examples-prompt`](tasks/click-command-examples-prompt/instruction.md) | help-output | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 4 | 2434 | 1.0 | medium |
| [`click-duration-param-type-seconds`](tasks/click-duration-param-type-seconds/instruction.md) | new-param-type | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 21 | 2434 | 1.0 | medium |
| [`click-option-conflicts`](tasks/click-option-conflicts/instruction.md) | option-interaction | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 5 | 2434 | 1.0 | medium |
| [`click-prompt-max-attempts`](tasks/click-prompt-max-attempts/instruction.md) | interactive-input | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 5 | 2434 | 1.0 | medium |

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

### `click-command-examples-prompt` — An "Examples" section in command help

- Commands can declare usage examples rendered in --help
- Variant: `{"prompt": "$ "}`
- Public API: `click.Command(..., examples=None)`, `Command.format_examples(ctx, formatter)`
- Behaviours tested: new help section; section ordering; no re-wrapping; string and tuple examples; examples listed in info dict when set
- Validate: `harbor run -p submission/tasks/click-command-examples-prompt -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-duration-param-type-seconds` — Add a `Duration` parameter type

- New ParamType that parses compound durations into timedelta
- Variant: `{"bare": "seconds", "weeks": true}`
- Public API: `click.Duration(min=None, max=None)`
- Behaviours tested: compound unit parsing; bare number = seconds; unit aliases; repeated-unit rule; timedelta bounds
- Validate: `harbor run -p submission/tasks/click-duration-param-type-seconds -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-option-conflicts` — Mutually exclusive options: `conflicts_with`

- Options can declare parameters they cannot be combined with
- Variant: `{"word": "together with"}`
- Public API: `click.Option(..., conflicts_with=None)`
- Behaviours tested: cross-option validation; command-line vs default/env sources; usage error exit 2; conflicts listed in info dict when set
- Validate: `harbor run -p submission/tasks/click-option-conflicts -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-prompt-max-attempts` — Limit invalid answers in `click.prompt` (`max_attempts`)

- click.prompt can give up after N invalid answers
- Variant: `{"message": "Too many invalid attempts ({count})."}`
- Public API: `click.prompt(..., max_attempts=None)`
- Behaviours tested: interactive retry loop; abort semantics; default handling; argument validation
- Validate: `harbor run -p submission/tasks/click-prompt-max-attempts -a oracle -k 1 -o out/oracle --no-delete -y`

## Additional validated variants (`python -m taskfactory sweep`)

| Task | Family | Starting commit | F2P | P2P | Mutation score | Difficulty |
|---|---|---|---|---|---|---|
| [`click-bytesize-param-type-1000`](variants/click-bytesize-param-type-1000/instruction.md) | new-param-type | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 24 | 2434 | n/a | medium |
| [`click-choice-suggestions-075`](variants/click-choice-suggestions-075/instruction.md) | changed-error-behaviour | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 6 | 2434 | n/a | easy |
| [`click-command-examples-plain`](variants/click-command-examples-plain/instruction.md) | help-output | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 4 | 2434 | n/a | medium |
| [`click-duration-param-type-minutes`](variants/click-duration-param-type-minutes/instruction.md) | new-param-type | `8.5.1` `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` | 21 | 2434 | n/a | medium |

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

### `click-command-examples-plain` — An "Examples" section in command help

- Commands can declare usage examples rendered in --help
- Variant: `{"prompt": ""}`
- Public API: `click.Command(..., examples=None)`, `Command.format_examples(ctx, formatter)`
- Behaviours tested: new help section; section ordering; no re-wrapping; string and tuple examples; examples listed in info dict when set
- Validate: `harbor run -p submission/variants/click-command-examples-plain -a oracle -k 1 -o out/oracle --no-delete -y`

### `click-duration-param-type-minutes` — Add a `Duration` parameter type

- New ParamType that parses compound durations into timedelta
- Variant: `{"bare": "minutes", "weeks": false}`
- Public API: `click.Duration(min=None, max=None)`
- Behaviours tested: compound unit parsing; bare number = minutes; unit aliases; repeated-unit rule; timedelta bounds
- Validate: `harbor run -p submission/variants/click-duration-param-type-minutes -a oracle -k 1 -o out/oracle --no-delete -y`

