import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.openapi.docs import get_swagger_ui_html
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from starlette.concurrency import run_in_threadpool

from .api import router
from .db import Sessions
from .economy import BusinessError
from .trading import bootstrap


def initialize() -> None:
    with Sessions.begin() as db:
        bootstrap(db)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await run_in_threadpool(initialize)
    yield


app = FastAPI(
    title="Retail Empire", version="1.0.0", lifespan=lifespan, docs_url=None, redoc_url=None
)
app.include_router(router)
app.mount(
    "/assets/swagger",
    StaticFiles(directory=Path(__file__).parent / "static" / "swagger"),
    name="swagger",
)


@app.get("/docs", include_in_schema=False)
def swagger():
    return get_swagger_ui_html(
        openapi_url="/openapi.json",
        title="Retail Empire · API",
        swagger_js_url="/assets/swagger/swagger-ui-bundle.js",
        swagger_css_url="/assets/swagger/swagger-ui.css",
        swagger_favicon_url="/assets/swagger/market.svg",
        swagger_ui_parameters={"validatorUrl": None},
    )


@app.exception_handler(BusinessError)
async def business_error(request: Request, exc: BusinessError):
    return JSONResponse({"message": exc.message}, status_code=exc.status)


@app.exception_handler(RequestValidationError)
async def invalid(request: Request, exc: RequestValidationError):
    names = ", ".join(".".join(map(str, e["loc"][1:])) for e in exc.errors())
    return JSONResponse({"message": f"Проверьте введённые значения ({names})"}, status_code=422)


@app.exception_handler(SQLAlchemyError)
def storage_error(request: Request, exc: SQLAlchemyError):
    logging.getLogger(__name__).exception("Database error", exc_info=exc)
    return JSONResponse(
        {"message": "Не удалось завершить запрос к базе данных. Повторите попытку."},
        status_code=503,
    )


@app.get("/health")
def health() -> dict[str, str]:
    with Sessions() as db:
        db.execute(text("SELECT 1"))
    return {"status": "ok"}
