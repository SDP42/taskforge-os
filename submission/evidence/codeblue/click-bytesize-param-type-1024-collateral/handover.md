# Handover brief — `click-bytesize-param-type-1024`

The first attempt crashed: **6 existing click test(s) broke**, so the reward rule scored it **0.0** even though 24/24 feature tests passed.
Code Blue removed 1 culprit hunk(s) and re-graded the rest: reward **1.0** (24/24 feature tests, 0 regressions).

## Start from

`git apply salvaged.patch` — it already passes these checks. Then finish the task in `instruction.md`.

## Keep (already working)

- src/click/__init__.py · from .termui import secho as secho — from .types import ByteSize as ByteSize
- src/click/types.py · class UUIDParameterType(ParamType[uuid.UUID]): — _BYTE_UNITS = {

## Do not repeat

- src/click/types.py · class File(ParamType[t.IO[t.Any]]): — if ctx is not None:
  broke 6 test(s), e.g. `tests/test_arguments.py::test_file_args`, `tests/test_arguments.py::test_file_atomics`, `tests/test_basic.py::test_file_option`

```diff
@@ -998,7 +1099,7 @@ class File(ParamType[t.IO[t.Any]]):
                     value, self.mode, self.encoding, self.errors, atomic=self.atomic
                 )
 
-                if ctx is not None:
+                if ctx is None:
                     ctx.call_on_close(lf.close_intelligently)
 
                 return t.cast("t.IO[t.Any]", lf)
```

## Still to deliver

- nothing: the salvaged work completes the task
