# CutLab server worker — polls the Supabase job tables and runs the
# media-analysis / render lanes (server/worker.py).
#
#   docker build -t cutlab-worker server/
#   docker run --env-file .env cutlab-worker
#
# One thing this image deliberately does NOT contain: the
# `dynamic_credentials` module. It is the deployment environment's
# credential proxy (see worker.py's header) and is provided
# out-of-band — mount it in at run time:
#   docker run --env-file .env \
#     -v /path/to/dynamic_credentials.py:/app/dynamic_credentials.py \
#     cutlab-worker
FROM python:3.12-slim

# ffmpeg/ffprobe: the system binaries every media lane shells out to.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["python3", "worker.py"]
