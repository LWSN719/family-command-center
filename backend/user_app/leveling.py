"""XP -> level math.

Level 1 starts at 0 XP, level 2 at 100 XP, and every level after that is
LEVEL_WIDTH XP wide. Lifetime XP (never spent XP) drives the level, so
redeeming a reward can never cost a member a level they already earned.
"""

FIRST_LEVEL_WIDTH = 100
LEVEL_WIDTH = 150


def level_floor(level):
    """Lifetime XP required to reach `level`."""
    if level <= 1:
        return 0
    return FIRST_LEVEL_WIDTH + LEVEL_WIDTH * (level - 2)


def level_for_xp(xp):
    """The level a member with `xp` lifetime XP has reached."""
    xp = max(0, int(xp or 0))
    if xp < FIRST_LEVEL_WIDTH:
        return 1
    return 2 + (xp - FIRST_LEVEL_WIDTH) // LEVEL_WIDTH


def progress_for_xp(xp):
    """Level plus progress into it, as the API reports it."""
    xp = max(0, int(xp or 0))
    level = level_for_xp(xp)
    floor = level_floor(level)
    width = FIRST_LEVEL_WIDTH if level == 1 else LEVEL_WIDTH
    return {
        "level": level,
        "xp_into_level": xp - floor,
        "xp_for_next_level": width,
    }
