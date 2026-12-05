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
RUN echo 'ZGlmZiAtLWdpdCBhL3NyYy9jbGljay9jb3JlLnB5IGIvc3JjL2NsaWNrL2NvcmUucHkKaW5kZXggZTRiNmI1Ny4uMTgzNGRiNCAxMDA2NDQKLS0tIGEvc3JjL2NsaWNrL2NvcmUucHkKKysrIGIvc3JjL2NsaWNrL2NvcmUucHkKQEAgLTEwNDcsNiArMTA0Nyw3IEBAIGNsYXNzIENvbW1hbmQ6CiAgICAgICAgIG5vX2FyZ3NfaXNfaGVscDogYm9vbCA9IEZhbHNlLAogICAgICAgICBoaWRkZW46IGJvb2wgPSBGYWxzZSwKICAgICAgICAgZGVwcmVjYXRlZDogYm9vbCB8IHN0ciA9IEZhbHNlLAorICAgICAgICBleGFtcGxlczogY2FiYy5TZXF1ZW5jZVtzdHIgfCB0dXBsZVtzdHIsIHN0cl1dIHwgTm9uZSA9IE5vbmUsCiAgICAgKSAtPiBOb25lOgogICAgICAgICAjOiB0aGUgbmFtZSB0aGUgY29tbWFuZCB0aGlua3MgaXQgaGFzLiAgVXBvbiByZWdpc3RlcmluZyBhIGNvbW1hbmQKICAgICAgICAgIzogb24gYSA6Y2xhc3M6YEdyb3VwYCB0aGUgZ3JvdXAgd2lsbCBkZWZhdWx0IHRoZSBjb21tYW5kIG5hbWUKQEAgLTEwNzYsNiArMTA3NywxMCBAQCBjbGFzcyBDb21tYW5kOgogICAgICAgICBzZWxmLm5vX2FyZ3NfaXNfaGVscCA9IG5vX2FyZ3NfaXNfaGVscAogICAgICAgICBzZWxmLmhpZGRlbiA9IGhpZGRlbgogICAgICAgICBzZWxmLmRlcHJlY2F0ZWQgPSBkZXByZWNhdGVkCisgICAgICAgICM6IFVzYWdlIGV4YW1wbGVzIHNob3duIGluIGFuICJFeGFtcGxlcyIgaGVscCBzZWN0aW9uLiBFYWNoIGl0ZW0gaXMgYQorICAgICAgICAjOiBjb21tYW5kIGxpbmUgKHdpdGhvdXQgdGhlIHByb2dyYW0gbmFtZSkgb3IgYQorICAgICAgICAjOiBgYChkZXNjcmlwdGlvbiwgY29tbWFuZCBsaW5lKWBgIHR1cGxlLgorICAgICAgICBzZWxmLmV4YW1wbGVzID0gbGlzdChleGFtcGxlcyBvciBbXSkKIAogICAgIGRlZiB0b19pbmZvX2RpY3Qoc2VsZiwgY3R4OiBDb250ZXh0KSAtPiBkaWN0W3N0ciwgdC5BbnldOgogICAgICAgICByZXR1cm4gewo=' | base64 -d > /tmp/baton.patch \
 && git apply --whitespace=nowarn /tmp/baton.patch && rm /tmp/baton.patch \
 && git add -A && git -c user.name=taskforge-relay -c user.email=relay@taskforge.local commit -q -m 'relay: leg 1 (baton)' && git tag relay-baton
