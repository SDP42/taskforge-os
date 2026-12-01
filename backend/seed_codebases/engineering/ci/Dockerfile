FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY devops ./devops
EXPOSE 8000
CMD ["python", "-m", "devops.release"]
