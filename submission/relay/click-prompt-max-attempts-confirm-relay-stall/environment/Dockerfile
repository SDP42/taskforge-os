# https://github.com/pallets/click.git at 8.5.1 (cf19179e8e2fd54c601378cec9e0d21bb12b6fb1) — the unmodified starting state for this task
FROM python:3.12-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends git less \
 && rm -rf /var/lib/apt/lists/*
RUN git clone --filter=blob:none https://github.com/pallets/click.git /app \
 && cd /app \
 && git checkout --quiet --detach cf19179e8e2fd54c601378cec9e0d21bb12b6fb1
WORKDIR /app
RUN pip install --no-cache-dir -e . "pytest==9.0.2"
# Relay leg 2: the previous agent's unfinished work (the baton) is applied and committed, tagged relay-baton.
RUN echo 'ZGlmZiAtLWdpdCBhL3NyYy9jbGljay90ZXJtdWkucHkgYi9zcmMvY2xpY2svdGVybXVpLnB5CmluZGV4IDhmZTAwODUuLmRmNjhjNjQgMTAwNjQ0Ci0tLSBhL3NyYy9jbGljay90ZXJtdWkucHkKKysrIGIvc3JjL2NsaWNrL3Rlcm11aS5weQpAQCAtMTQ2LDYgKzE0Niw3IEBAIGRlZiBwcm9tcHQoCiAgICAgcHJvbXB0X3N1ZmZpeDogc3RyID0gIjogIiwKICAgICBzaG93X2RlZmF1bHQ6IGJvb2wgfCBzdHIgPSBUcnVlLAogICAgIGVycjogYm9vbCA9IEZhbHNlLAorICAgIG1heF9hdHRlbXB0czogaW50IHwgTm9uZSA9IE5vbmUsCiAgICAgc2hvd19jaG9pY2VzOiBib29sID0gVHJ1ZSwKICkgLT4gc3RyOiAuLi4KIApAQCAtMTYxLDYgKzE2Miw3IEBAIGRlZiBwcm9tcHQoCiAgICAgcHJvbXB0X3N1ZmZpeDogc3RyID0gIjogIiwKICAgICBzaG93X2RlZmF1bHQ6IGJvb2wgfCBzdHIgPSBUcnVlLAogICAgIGVycjogYm9vbCA9IEZhbHNlLAorICAgIG1heF9hdHRlbXB0czogaW50IHwgTm9uZSA9IE5vbmUsCiAgICAgc2hvd19jaG9pY2VzOiBib29sID0gVHJ1ZSwKICkgLT4gVjogLi4uCiAKQEAgLTE3NSw2ICsxNzcsNyBAQCBkZWYgcHJvbXB0KAogICAgIHByb21wdF9zdWZmaXg6IHN0ciA9ICI6ICIsCiAgICAgc2hvd19kZWZhdWx0OiBib29sIHwgc3RyID0gVHJ1ZSwKICAgICBlcnI6IGJvb2wgPSBGYWxzZSwKKyAgICBtYXhfYXR0ZW1wdHM6IGludCB8IE5vbmUgPSBOb25lLAogICAgIHNob3dfY2hvaWNlczogYm9vbCA9IFRydWUsCiApIC0+IFY6CiAgICAgIiIiUHJvbXB0cyBhIHVzZXIgZm9yIGlucHV0LiAgVGhpcyBpcyBhIGNvbnZlbmllbmNlIGZ1bmN0aW9uIHRoYXQgY2FuCg==' | base64 -d > /tmp/baton.patch \
 && git apply --whitespace=nowarn /tmp/baton.patch && rm /tmp/baton.patch \
 && git add -A && git -c user.name=taskforge-relay -c user.email=relay@taskforge.local commit -q -m 'relay: leg 1 (baton)' && git tag relay-baton
