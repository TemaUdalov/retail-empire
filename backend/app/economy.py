class BusinessError(Exception):
    def __init__(self, message: str, status: int = 409):
        self.message = message
        self.status = status


def require(condition: bool, message: str, status: int = 409) -> None:
    if not condition:
        raise BusinessError(message, status)


def line_total(quantity: int, price: int) -> int:
    return quantity * price


def finance(revenue: int, cost_sold: int, sales: int, purchases: int, development: int) -> dict:
    return {
        "gross": revenue - cost_sold,
        "average": (revenue + sales // 2) // sales if sales else 0,
        "net_flow": revenue - purchases - development,
    }


def next_multiplier(
    previous: float, requested: int, total: int, expected: float, samples: int
) -> float:
    if samples < 12 or total <= 0 or expected <= 0:
        return previous
    target = requested / total / expected
    return round(min(2.0, max(0.5, previous * 0.8 + target * 0.2)), 4)


def needs_order(active: bool, qty: int, threshold: int) -> bool:
    return active and qty < threshold


def development(level: int, day: int, balance: int) -> dict:
    upgrade = level == 1
    cost, funding, min_day = (500_000, 0, 3) if upgrade else (700_000, 500_000, 5)
    return {
        "cost": cost,
        "funding": funding,
        "min_day": min_day,
        "ready": day >= min_day and balance >= cost + funding,
    }
