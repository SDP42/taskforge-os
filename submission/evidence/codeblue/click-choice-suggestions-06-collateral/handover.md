# Handover brief — `click-choice-suggestions-06`

The first attempt crashed: **6 existing click test(s) broke**, so the reward rule scored it **0.0** even though 11/11 feature tests passed.
Code Blue removed 1 culprit hunk(s) and re-graded the rest: reward **1.0** (11/11 feature tests, 0 regressions).

## Start from

`git apply salvaged.patch` — it already passes these checks. Then finish the task in `instruction.md`.

## Keep (already working)

- src/click/types.py · class Choice(ParamType[_ValueT_co], t.Generic[_ValueT_co]): — self, choices: cabc.Iterable[_ValueT_co], case_sensitive: bool = True
- src/click/types.py · class Choice(ParamType[_ValueT_co], t.Generic[_ValueT_co]): — return ngettext(

## Do not repeat

- src/click/types.py · class Path(ParamType[_PathT_co, str | os.PathLike[str]], t.Generic[_PathT_co]): — resolve_path: bool = False,
  broke 6 test(s), e.g. `tests/test_options.py::test_envvar_container_type`, `tests/test_types/test_Path.py::test_path_surrogates`, `tests/test_types/test_Path.py::test_path_type[None-a/b/c.txt]`

```diff
@@ -1111,7 +1133,7 @@ class Path(ParamType[_PathT_co, str | os.PathLike[str]], t.Generic[_PathT_co]):
         dir_okay: bool = True,
         writable: bool = False,
         readable: bool = True,
-        resolve_path: bool = False,
+        resolve_path: bool = True,
         allow_dash: bool = False,
         path_type: type[_PathT_co] | None = None,
         executable: bool = False,
```

## Still to deliver

- nothing: the salvaged work completes the task
