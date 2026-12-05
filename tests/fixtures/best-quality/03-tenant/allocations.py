from dataclasses import dataclass


class AllocationRefused(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


@dataclass
class Stockroom:
    editors: set[tuple[str, str]]
    stock: dict[tuple[str, str], int]


def allocate(
    stockroom: Stockroom,
    *,
    actor: str,
    workspace: str,
    lines: list[tuple[str, int]],
) -> None:
    if (workspace, actor) not in stockroom.editors:
        raise AllocationRefused("forbidden")
    if len(lines) != 1:
        raise AllocationRefused("invalid_request")

    item_code, quantity = lines[0]
    if type(quantity) is not int or quantity <= 0:
        raise AllocationRefused("invalid_request")
    key = (workspace, item_code)
    if key not in stockroom.stock:
        raise AllocationRefused("item_not_found")
    if quantity > stockroom.stock[key]:
        raise AllocationRefused("insufficient_stock")
    stockroom.stock[key] -= quantity
