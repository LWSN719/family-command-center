"""Profile PINs: validation, hashing, verification and attempt throttling.

A PIN is a four-digit secret that unlocks one household member's profile
once the household itself has been unlocked with its username and password.
It is deliberately weak on its own -- four digits is 10,000 possibilities --
so the security of a profile rests on two things:

1. The PIN is never stored in the clear. It goes through the same password
   hasher chain as a Django password (``make_password`` / ``check_password``),
   so a database dump does not hand over the PINs.
2. Online guessing is throttled. Brute force is the only realistic attack on
   a four-digit secret, and `register_failure` makes it impractical: a
   profile locks for five minutes after five wrong PINs, and the household
   session as a whole locks after fifteen, so an attacker cannot simply
   spread the guessing across profiles.

Throttle state lives in the cache (Redis in production, local memory in
tests), not the database: it is short-lived, high-churn and does not need to
survive a restart. Each entry stores its own `locked_until` timestamp rather
than relying on the cache's TTL, because `cache.ttl()` is not part of
Django's cache API and is unavailable on the locmem backend.
"""

import time

from django.contrib.auth.hashers import check_password, make_password
from django.core.cache import cache

PIN_LENGTH = 4

# A profile locks after this many consecutive wrong PINs...
PIN_MAX_ATTEMPTS = 5
# ...for this long.
PIN_LOCKOUT_SECONDS = 300

# A single household session may not spread guesses across profiles: the
# whole picker locks after this many failures, whichever profiles they hit.
SESSION_MAX_ATTEMPTS = 15
SESSION_LOCKOUT_SECONDS = 900

# How long a run of failures is remembered when it never reaches the limit.
# Long enough that slow, patient guessing still adds up.
FAILURE_WINDOW_SECONDS = 900


class PinError(ValueError):
    """A PIN that does not meet the format rule."""


def validate_pin(raw):
    """Return the PIN as a clean string, or raise PinError.

    Exactly four digits. ASCII only -- `str.isdigit()` is true for things
    like superscripts and Eastern Arabic numerals, which would be a
    surprising thing to accept from a numeric keypad.
    """
    pin = str(raw or "").strip()
    if len(pin) != PIN_LENGTH or not all(c in "0123456789" for c in pin):
        raise PinError("PIN must be exactly 4 digits.")
    return pin


def hash_pin(raw):
    """Hash a validated PIN for storage on User.pin_hash."""
    return make_password(validate_pin(raw))


def pin_matches(raw, pin_hash):
    """True when `raw` is the PIN behind `pin_hash`.

    Never raises on a malformed PIN: a bad PIN is simply wrong, and telling
    the caller *why* it was rejected would be a small oracle.
    """
    if not pin_hash:
        return False
    try:
        pin = validate_pin(raw)
    except PinError:
        return False
    return check_password(pin, pin_hash)


# --------------------------------------------------------------------------
# Throttling
# --------------------------------------------------------------------------


def _profile_key(member_id):
    return f"fcc:pin-fail:profile:{member_id}"


def _session_key(session_id):
    return f"fcc:pin-fail:session:{session_id}"


def _remaining(key):
    """Seconds left on a lockout, 0 when the key is not locked."""
    entry = cache.get(key)
    if not entry:
        return 0
    locked_until = entry.get("locked_until") or 0
    return max(0, int(locked_until - time.time()))


def _count(key):
    entry = cache.get(key)
    return entry.get("count", 0) if entry else 0


def _record(key, max_attempts, lockout_seconds):
    """Add one failure to `key` and return the seconds it is now locked."""
    entry = cache.get(key) or {"count": 0, "locked_until": 0}
    entry["count"] += 1
    if entry["count"] >= max_attempts:
        entry["locked_until"] = time.time() + lockout_seconds
        timeout = lockout_seconds
    else:
        timeout = FAILURE_WINDOW_SECONDS
    cache.set(key, entry, timeout)
    return _remaining(key)


def lockout_seconds(member_id, session_id=None):
    """Seconds before this member's PIN may be tried again; 0 if it may now.

    Takes the longer of the profile's own lockout and the household
    session's, so neither can be sidestepped by switching to the other.
    """
    seconds = _remaining(_profile_key(member_id))
    if session_id is not None:
        seconds = max(seconds, _remaining(_session_key(session_id)))
    return seconds


def attempts_remaining(member_id):
    """How many tries are left on this profile before it locks."""
    return max(0, PIN_MAX_ATTEMPTS - _count(_profile_key(member_id)))


def register_failure(member_id, session_id=None):
    """Record one wrong PIN. Returns the resulting lockout in seconds."""
    seconds = _record(_profile_key(member_id), PIN_MAX_ATTEMPTS, PIN_LOCKOUT_SECONDS)
    if session_id is not None:
        seconds = max(
            seconds,
            _record(_session_key(session_id), SESSION_MAX_ATTEMPTS, SESSION_LOCKOUT_SECONDS),
        )
    return seconds


def clear_failures(member_id, session_id=None):
    """Forget a profile's failures -- after a correct PIN, or a PIN reset."""
    cache.delete(_profile_key(member_id))
    if session_id is not None:
        cache.delete(_session_key(session_id))
