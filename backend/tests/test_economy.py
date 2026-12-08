import pytest
from app.economy import development, finance, line_total, needs_order, next_multiplier


@pytest.mark.parametrize(
    "quantity,price,result", [(3, 3400, 10200), (7, 5599, 39193), (10000, 100000000, 1000000000000)]
)
def test_snapshot_line_amount(quantity, price, result):
    assert line_total(quantity, price) == result


def test_financial_definitions():
    assert finance(30001, 18000, 3, 24000, 2000) == {
        "gross": 12001,
        "average": 10000,
        "net_flow": 4001,
    }
    assert finance(0, 0, 0, 0, 0)["average"] == 0


@pytest.mark.parametrize(
    "previous,requested,total,expected,n,result",
    [
        (1, 40, 100, 0.2, 12, 1.2),
        (1, 40, 100, 0.2, 11, 1),
        (1, 0, 0, 0.2, 12, 1),
        (0.5, 0, 100, 0.2, 12, 0.5),
        (2, 100, 100, 0.1, 12, 2),
        (1, 1, 10, 0, 15, 1),
    ],
)
def test_demand(previous, requested, total, expected, n, result):
    assert next_multiplier(previous, requested, total, expected, n) == result


@pytest.mark.parametrize(
    "active,qty,expected", [(True, 4, True), (True, 5, False), (False, 0, False)]
)
def test_threshold(active, qty, expected):
    assert needs_order(active, qty, 5) == expected


@pytest.mark.parametrize(
    "level,day,cash,ready",
    [
        (1, 2, 500000, False),
        (1, 3, 499999, False),
        (1, 3, 500000, True),
        (2, 5, 1199999, False),
        (2, 5, 1200000, True),
    ],
)
def test_growth_conditions(level, day, cash, ready):
    assert development(level, day, cash)["ready"] is ready
