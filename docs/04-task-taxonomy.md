# 04 · Task Taxonomy

| Axis | Values |
|---|---|
| **Line** | excavation (implement from spec) · mutation (bug fix) · blueprint (new feature) |
| **Skill** | arithmetic · boundary-conditions · control-flow · data-structures · date-time · string-processing · statistics · validation · aggregation · sorting |
| **Department** | sales · marketing · hr · finance · operations · support |
| **Difficulty** | easy (< 0.33) · medium (< 0.66) · hard |

## Mutation operators (L2)

| Operator | Example | Realistic bug class |
|---|---|---|
| `cmp_flip` | `>=` → `>` | boundary / off-by-one |
| `arith_swap` | `+` → `-`, `*` → `/` | wrong formula |
| `const_shift` | `100` → `101`, `0` → `1` | magic-number mistakes |
| `bool_negate` | `if x` → `if not x` | inverted condition |
| `logic_swap` | `and` → `or` | wrong compound predicate |
| `return_none` | `return x` → `return None` | missing return |
| `slice_shift` | `[:n]` → `[:n-1]` | off-by-one slicing |

## Blueprint catalogue (L3, parametric)

| Department | Blueprint | Parameters |
|---|---|---|
| Sales | discount codes | kind, value, min order, expiry |
| Sales | bulk-pricing tiers | tier breakpoints, rates |
| Marketing | UTM link builder | required params, casing rule |
| Marketing | budget pacing alert | threshold %, window |
| HR | overtime pay | weekly hours limit, multiplier |
| HR | probation check | probation months |
| Finance | late fee policy | grace days, flat/percent, cap |
| Finance | currency rounding | decimals, mode |
| Operations | reorder alert | safety stock, lead time |
| Support | SLA escalation | priority → hours map |
