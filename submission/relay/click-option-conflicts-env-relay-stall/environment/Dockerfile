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
RUN echo 'ZGlmZiAtLWdpdCBhL3NyYy9jbGljay9jb3JlLnB5IGIvc3JjL2NsaWNrL2NvcmUucHkKaW5kZXggZTRiNmI1Ny4uYjQ3MTJmZSAxMDA2NDQKLS0tIGEvc3JjL2NsaWNrL2NvcmUucHkKKysrIGIvc3JjL2NsaWNrL2NvcmUucHkKQEAgLTI5OTksNiArMjk5OSw3IEBAIGNsYXNzIE9wdGlvbihQYXJhbWV0ZXIpOgogICAgICAgICBzaG93X2Nob2ljZXM6IGJvb2wgPSBUcnVlLAogICAgICAgICBzaG93X2VudnZhcjogYm9vbCA9IEZhbHNlLAogICAgICAgICBkZXByZWNhdGVkOiBib29sIHwgc3RyID0gRmFsc2UsCisgICAgICAgIGNvbmZsaWN0c193aXRoOiBjYWJjLlNlcXVlbmNlW3N0cl0gfCBzdHIgfCBOb25lID0gTm9uZSwKICAgICAgICAgKiphdHRyczogdC5BbnksCiAgICAgKSAtPiBOb25lOgogICAgICAgICBzdXBlcigpLl9faW5pdF9fKApAQCAtMzA1NCw2ICszMDU1LDEzIEBAIGNsYXNzIE9wdGlvbihQYXJhbWV0ZXIpOgogICAgICAgICBzZWxmLnNob3dfY2hvaWNlcyA9IHNob3dfY2hvaWNlcwogICAgICAgICBzZWxmLnNob3dfZW52dmFyID0gc2hvd19lbnZ2YXIKIAorICAgICAgICBpZiBpc2luc3RhbmNlKGNvbmZsaWN0c193aXRoLCBzdHIpOgorICAgICAgICAgICAgY29uZmxpY3RzX3dpdGggPSAoY29uZmxpY3RzX3dpdGgsKQorCisgICAgICAgICM6IE5hbWVzIG9mIHBhcmFtZXRlcnMgdGhhdCBjYW5ub3QgYmUgZ2l2ZW4gb24gdGhlIGNvbW1hbmQgbGluZSB0b2dldGhlcgorICAgICAgICAjOiB3aXRoIHRoaXMgb3B0aW9uLgorICAgICAgICBzZWxmLmNvbmZsaWN0c193aXRoOiB0dXBsZVtzdHIsIC4uLl0gPSB0dXBsZShjb25mbGljdHNfd2l0aCBvciAoKSkKKwogICAgICAgICAjIFBoYXNlIDU6IHZhbGlkYXRlLiBSYWlzZXMgb24gaWxsZWdhbCBrd2FyZyBjb21iaW5hdGlvbnMuCiAgICAgICAgIHNlbGYuX3ZhbGlkYXRlKHByb21wdCwgZGVwcmVjYXRlZCkKIAo=' | base64 -d > /tmp/baton.patch \
 && git apply --whitespace=nowarn /tmp/baton.patch && rm /tmp/baton.patch \
 && git add -A && git -c user.name=taskforge-relay -c user.email=relay@taskforge.local commit -q -m 'relay: leg 1 (baton)' && git tag relay-baton
