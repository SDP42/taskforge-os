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
RUN echo 'ZGlmZiAtLWdpdCBhL3NyYy9jbGljay90eXBlcy5weSBiL3NyYy9jbGljay90eXBlcy5weQppbmRleCBiNmU5OGE5Li45ODJhNDQ2IDEwMDY0NAotLS0gYS9zcmMvY2xpY2svdHlwZXMucHkKKysrIGIvc3JjL2NsaWNrL3R5cGVzLnB5CkBAIC0zNzMsMTAgKzM3MywxNCBAQCBjbGFzcyBDaG9pY2UoUGFyYW1UeXBlW19WYWx1ZVRfY29dLCB0LkdlbmVyaWNbX1ZhbHVlVF9jb10pOgogICAgIGNhc2Vfc2Vuc2l0aXZlOiBib29sCiAKICAgICBkZWYgX19pbml0X18oCi0gICAgICAgIHNlbGYsIGNob2ljZXM6IGNhYmMuSXRlcmFibGVbX1ZhbHVlVF9jb10sIGNhc2Vfc2Vuc2l0aXZlOiBib29sID0gVHJ1ZQorICAgICAgICBzZWxmLAorICAgICAgICBjaG9pY2VzOiBjYWJjLkl0ZXJhYmxlW19WYWx1ZVRfY29dLAorICAgICAgICBjYXNlX3NlbnNpdGl2ZTogYm9vbCA9IFRydWUsCisgICAgICAgIHN1Z2dlc3Q6IGJvb2wgPSBGYWxzZSwKICAgICApIC0+IE5vbmU6CiAgICAgICAgIHNlbGYuY2hvaWNlcyA9IHR1cGxlKGNob2ljZXMpCiAgICAgICAgIHNlbGYuY2FzZV9zZW5zaXRpdmUgPSBjYXNlX3NlbnNpdGl2ZQorICAgICAgICBzZWxmLnN1Z2dlc3QgPSBzdWdnZXN0CiAKICAgICBkZWYgdG9faW5mb19kaWN0KHNlbGYpIC0+IENob2ljZUluZm9EaWN0W19WYWx1ZVRfY29dOgogICAgICAgICByZXR1cm4gewo=' | base64 -d > /tmp/baton.patch \
 && git apply --whitespace=nowarn /tmp/baton.patch && rm /tmp/baton.patch \
 && git add -A && git -c user.name=taskforge-relay -c user.email=relay@taskforge.local commit -q -m 'relay: leg 1 (baton)' && git tag relay-baton
