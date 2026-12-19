FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    PATH="/srv/app/.venv/bin:$PATH" \
    TF_CPP_MIN_LOG_LEVEL=2 \
    KERAS_BACKEND=tensorflow \
    BTD_PROJECT_ROOT=/srv/app \
    BTD_MODELS_DIR=/srv/app/artifacts/models \
    BTD_HOST=0.0.0.0 \
    BTD_PORT=5000

WORKDIR /srv/app

COPY --from=ghcr.io/astral-sh/uv:0.14 /uv /uvx /bin/

# Dependencies first for better layer caching.
COPY pyproject.toml uv.lock .python-version README.md ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --locked --no-dev --no-install-project

COPY src ./src
COPY app ./app
COPY configs ./configs
COPY run.py ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --locked --no-dev --no-editable

# Trained models are mounted or copied into artifacts/models.
RUN mkdir -p artifacts/models \
    && useradd --create-home --uid 10001 appuser \
    && chown -R appuser:appuser /srv/app
USER appuser

EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD python -c "import os,urllib.request; urllib.request.urlopen('http://127.0.0.1:%s/health' % os.environ.get('BTD_PORT','5000'), timeout=3)"

CMD ["python", "run.py"]
