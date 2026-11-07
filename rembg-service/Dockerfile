FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HOME=/home/rembg \
    OMP_NUM_THREADS=2 \
    ORT_LOG_SEVERITY_LEVEL=3 \
    REMBG_MODEL=birefnet-general \
    PRELOAD_MODEL=true

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates git libgomp1 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --uid 10001 --shell /usr/sbin/nologin rembg \
    && mkdir -p /home/rembg/.rembg \
    && chown -R rembg:rembg /home/rembg

WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=rembg:rembg main.py ./

USER rembg
EXPOSE 8080
VOLUME ["/home/rembg/.rembg"]

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8080", "--workers", "1", "--proxy-headers"]
