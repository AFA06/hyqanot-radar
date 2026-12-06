"""Rounding that matches JavaScript's Math.round, so our numbers equal the frontend's.

Python's round() rounds halves to even (round(0.5) == 0); Math.round rounds halves up.
"""

from __future__ import annotations

import math


def js_round(x: float) -> int:
    return math.floor(x + 0.5)


def round1(x: float) -> float:
    return math.floor(x * 10 + 0.5) / 10


def clean(x: float | int | None) -> float | int | None:
    """Render 50.0 as 50 so JSON numbers look like the frontend's (value is unchanged)."""
    if isinstance(x, float) and x.is_integer():
        return int(x)
    return x
