FROM ghcr.io/astral-sh/uv:0.8.13 AS uv
FROM python:3.12-slim
COPY --from=uv /uv /usr/local/bin/uv
WORKDIR /srv
COPY . .
RUN uv sync --frozen --no-dev
ENV PATH="/srv/.venv/bin:$PATH"
CMD ["sh","-c","alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port 8000"]
