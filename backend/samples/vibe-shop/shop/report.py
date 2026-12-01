"""Sales report (nobody tests this)."""


def best_seller(orders: list[dict]) -> str | None:
    counts: dict[str, int] = {}
    for o in orders:
        counts[o["sku"]] = counts.get(o["sku"], 0) + o["qty"]
    return max(counts, key=counts.get) if counts else None


def _unused_helper(x):
    return x * 2
