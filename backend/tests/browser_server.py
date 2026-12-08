"""Run a restartable E2E backend in a unique schema of the test database."""

import os
import subprocess
import sys
import time
from urllib.request import urlopen
from uuid import uuid4

from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url


def main():
    url = make_url(os.environ["TEST_DATABASE_URL"])
    if url.drivername != "postgresql+psycopg" or url.database != "retail_test":
        raise SystemExit("E2E requires dedicated PostgreSQL retail_test")
    schema = "browser_" + uuid4().hex
    engine = create_engine(url)
    with engine.begin() as db:
        db.execute(text(f"CREATE SCHEMA {schema}"))
    env = {
        **os.environ,
        "DATABASE_URL": url.update_query_dict(
            {"options": f"-csearch_path={schema}"}
        ).render_as_string(hide_password=False),
    }
    child = None
    try:
        subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], env=env, check=True)
        while True:
            child = subprocess.Popen(
                [sys.executable, "-m", "uvicorn", "app.main:app", "--port", "8011"], env=env
            )
            for _ in range(100):
                if child.poll() is not None:
                    raise RuntimeError("E2E server stopped during startup")
                try:
                    with urlopen("http://127.0.0.1:8011/health", timeout=1) as response:
                        if response.status == 200:
                            break
                except OSError:
                    time.sleep(0.15)
            else:
                raise RuntimeError("No healthy E2E backend")
            print("RETAIL_READY", flush=True)
            command = sys.stdin.readline().strip()
            child.terminate()
            child.wait(timeout=15)
            if command != "restart":
                break
    finally:
        if child and child.poll() is None:
            child.terminate()
            child.wait(timeout=15)
        with engine.begin() as db:
            db.execute(text(f"DROP SCHEMA {schema} CASCADE"))
        engine.dispose()


if __name__ == "__main__":
    main()
