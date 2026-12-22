import time

from django.contrib.auth.hashers import check_password, make_password
from django.core.cache import cache


PIN_LENGTH = 4

PIN_MAX_ATTEMPTS = 5
PIN_LOCKOUT_SECONDS = 300

SESSION_MAX_ATTEMPTS = 15
SESSION_LOCKOUT_SECONDS = 900

FAILURE_WINDOW_SECONDS = 900


class PinError(ValueError):
    pass


def validate_pin(raw):
    pin = str(raw or "").strip()

    if len(pin) != PIN_LENGTH:
        raise PinError("PIN must be exactly 4 digits.")

    for character in pin:
        if character not in "0123456789":
            raise PinError("PIN must be exactly 4 digits.")

    return pin


def hash_pin(raw):
    pin = validate_pin(raw)

    return make_password(pin)


def pin_matches(raw, pin_hash):
    if not pin_hash:
        return False

    try:
        pin = validate_pin(raw)
    except PinError:
        return False

    return check_password(pin, pin_hash)


def _profile_key(member_id):
    return f"fcc:pin-fail:profile:{member_id}"


def _session_key(session_id):
    return f"fcc:pin-fail:session:{session_id}"


def _remaining(key):
    entry = cache.get(key)

    if not entry:
        return 0

    locked_until = entry.get("locked_until") or 0
    remaining = int(locked_until - time.time())

    return max(0, remaining)


def _count(key):
    entry = cache.get(key)

    if not entry:
        return 0

    return entry.get("count", 0)


def _record(key, max_attempts, lockout_seconds):
    entry = cache.get(key)

    if not entry:
        entry = {
            "count": 0,
            "locked_until": 0
        }

    entry["count"] += 1

    if entry["count"] >= max_attempts:
        entry["locked_until"] = time.time() + lockout_seconds
        timeout = lockout_seconds
    else:
        timeout = FAILURE_WINDOW_SECONDS

    cache.set(key, entry, timeout)

    return _remaining(key)


def lockout_seconds(member_id, session_id=None):
    profile_seconds = _remaining(_profile_key(member_id))

    if session_id is not None:
        session_seconds = _remaining(_session_key(session_id))
        return max(profile_seconds, session_seconds)

    return profile_seconds


def attempts_remaining(member_id):
    failed_attempts = _count(_profile_key(member_id))

    return max(0, PIN_MAX_ATTEMPTS - failed_attempts)


def register_failure(member_id, session_id=None):
    profile_seconds = _record(
        _profile_key(member_id),
        PIN_MAX_ATTEMPTS,
        PIN_LOCKOUT_SECONDS
    )

    if session_id is not None:
        session_seconds = _record(
            _session_key(session_id),
            SESSION_MAX_ATTEMPTS,
            SESSION_LOCKOUT_SECONDS
        )

        return max(profile_seconds, session_seconds)

    return profile_seconds


def clear_failures(member_id, session_id=None):
    cache.delete(_profile_key(member_id))

    if session_id is not None:
        cache.delete(_session_key(session_id))