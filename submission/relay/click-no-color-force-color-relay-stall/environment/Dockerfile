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
RUN echo 'ZGlmZiAtLWdpdCBhL3NyYy9jbGljay9nbG9iYWxzLnB5IGIvc3JjL2NsaWNrL2dsb2JhbHMucHkKaW5kZXggYTJmOTE3Mi4uNDY2NGI3NiAxMDA2NDQKLS0tIGEvc3JjL2NsaWNrL2dsb2JhbHMucHkKKysrIGIvc3JjL2NsaWNrL2dsb2JhbHMucHkKQEAgLTEsNSArMSw2IEBACiBmcm9tIF9fZnV0dXJlX18gaW1wb3J0IGFubm90YXRpb25zCiAKK2ltcG9ydCBvcwogaW1wb3J0IHR5cGluZyBhcyB0CiBmcm9tIHRocmVhZGluZyBpbXBvcnQgbG9jYWwKIAo=' | base64 -d > /tmp/baton.patch \
 && git apply --whitespace=nowarn /tmp/baton.patch && rm /tmp/baton.patch \
 && git add -A && git -c user.name=taskforge-relay -c user.email=relay@taskforge.local commit -q -m 'relay: leg 1 (baton)' && git tag relay-baton
