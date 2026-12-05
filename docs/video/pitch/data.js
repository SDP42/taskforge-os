window.TF = {
 "repo": "pallets/click 8.5.1",
 "tasks": 11,
 "families": 10,
 "familyNames": [
  "changed-error-behaviour",
  "command-dispatch",
  "configuration-sources",
  "environment-behaviour",
  "exit-status",
  "help-output",
  "interactive-input",
  "new-param-type",
  "option-interaction",
  "shell-completion"
 ],
 "taskIds": [
  "click-bytesize-param-type-1024",
  "click-duration-param-type-seconds",
  "click-choice-suggestions-06",
  "click-option-conflicts-env",
  "click-command-examples-prompt",
  "click-prompt-max-attempts-confirm",
  "click-command-aliases-icase",
  "click-no-color-force-color",
  "click-envvar-separator-strip",
  "click-completion-deprecated-hide",
  "click-interrupt-exit-code"
 ],
 "baseline": 2434,
 "mutants": [
  109,
  109
 ],
 "batch": "b8630939aa67c65d36123d9c7e620dba7f114c4d923e77a1f5426a321b6b9f54",
 "repeat": true,
 "harbor": [
  22,
  22
 ],
 "sweep": [
  22,
  22
 ],
 "gates": [
  13,
  13
 ],
 "oneshot": [
  {
   "model": "nvidia/nemotron-3-ultra-550b-a55b:free",
   "solved": 4,
   "graded": 11,
   "mean": 0.464,
   "caught": [
    "click-choice-suggestions-06"
   ]
  },
  {
   "model": "nvidia/nemotron-3.5-super-vl:free",
   "solved": 5,
   "graded": 11,
   "mean": 0.527,
   "caught": [
    "click-bytesize-param-type-1024",
    "click-choice-suggestions-06",
    "click-duration-param-type-seconds",
    "click-interrupt-exit-code"
   ]
  }
 ],
 "local": {
  "model": "qwen2.5-coder 1.5B (local, CPU)",
  "solved": 0,
  "tasks": 11
 },
 "caughtPerfect": 5,
 "hook": {
  "task": "click-choice-suggestions-06",
  "model": "nvidia/nemotron-3-ultra-550b-a55b:free",
  "passed": 11,
  "total": 11,
  "broken": "test_light_imports"
 },
 "codeblue": [
  18,
  21
 ],
 "radar": [
  11,
  11,
  11,
  11
 ],
 "relay": [
  10,
  10
 ],
 "apps": 61,
 "spaces": 8
};
