"""Limits password guessing per account and client address.

Counting per account alone would let anyone lock a user out by guessing wrong on purpose,
so each client address gets its own allowance for each account.

State is in memory, which is enough because the app runs as a single process.
"""

import threading
import time

from fastapi import HTTPException, status

MAX_ATTEMPTS = 10
WINDOW_SECONDS = 15 * 60
_PRUNE_ABOVE = 5000

_lock = threading.Lock()
# (role, account, client address) -> (count, window end)
_attempts: dict[tuple[str, str, str], tuple[int, float]] = {}


def register_attempt(role: str, account: str, client: str) -> None:
    """Count a sign-in attempt, raising 429 once this client is over the limit for the account.

    Attempts are counted before the password is checked so parallel guesses cannot slip
    through, and for unknown accounts too so the limit does not reveal which ones exist.
    """
    now = time.monotonic()
    key = (role, account, client)
    with _lock:
        if len(_attempts) > _PRUNE_ABOVE:
            for stale in [k for k, (_, end) in _attempts.items() if end <= now]:
                del _attempts[stale]
        count, window_end = _attempts.get(key, (0, 0.0))
        if window_end <= now:
            count, window_end = 0, now + WINDOW_SECONDS
        if count >= MAX_ATTEMPTS:
            retry_after = int(window_end - now) + 1
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=(
                    "Too many sign-in attempts. Try again in "
                    f"{-(-retry_after // 60)} minute(s)."
                ),
                headers={"Retry-After": str(retry_after)},
            )
        _attempts[key] = (count + 1, window_end)


def clear_attempts(role: str, account: str, client: str) -> None:
    """Forget one client's attempts after it signs in."""
    with _lock:
        _attempts.pop((role, account, client), None)


def clear_account(role: str, account: str) -> None:
    """Forget every client's attempts, for when the account gets a new password."""
    with _lock:
        for key in [k for k in _attempts if k[:2] == (role, account)]:
            del _attempts[key]


def reset_all() -> None:
    with _lock:
        _attempts.clear()
