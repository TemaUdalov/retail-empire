from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

Positive = Annotated[int, Field(gt=0, le=10000, strict=True)]
Money = Annotated[int, Field(gt=0, le=100_000_000, strict=True)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Line(Input):
    product_id: Positive
    qty: Positive


class Basket(Input):
    items: list[Line] = Field(min_length=1, max_length=24)

    @model_validator(mode="after")
    def distinct(self):
        if len({item.product_id for item in self.items}) != len(self.items):
            raise ValueError("Товар повторяется в корзине")
        return self


class Amount(Input):
    amount: Money


class Price(Input):
    price: Money


class RuleInput(Input):
    product_id: Positive
    threshold: Positive
    batch: Positive
    active: bool = True


class Simulation(Input):
    days: int = Field(ge=1, le=30, strict=True)
    seed: int | None = None


class Confirm(Input):
    confirm: Literal[True]


class NewStore(Input):
    name: str = Field(min_length=1, max_length=60, pattern=r"\S")


class Result(BaseModel):
    message: str
    id: int | None = None
    summary: dict[str, int] | None = None
