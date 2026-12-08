import os

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql+psycopg://localhost/retail")
engine = create_engine(DATABASE_URL, pool_pre_ping=True)
Sessions = sessionmaker(engine, expire_on_commit=False)


def session() -> Session:
    return Sessions()
