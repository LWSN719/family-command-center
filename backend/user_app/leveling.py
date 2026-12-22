FIRST_LEVEL_WIDTH = 100
LEVEL_WIDTH = 150


def level_floor(level):
    if level <= 1:
        return 0

    return FIRST_LEVEL_WIDTH + LEVEL_WIDTH * (level - 2)


def level_for_xp(xp):
    xp = max(0, int(xp or 0))

    if xp < FIRST_LEVEL_WIDTH:
        return 1

    remaining_xp = xp - FIRST_LEVEL_WIDTH
    additional_levels = remaining_xp // LEVEL_WIDTH

    return 2 + additional_levels


def progress_for_xp(xp):
    xp = max(0, int(xp or 0))

    level = level_for_xp(xp)
    floor = level_floor(level)

    if level == 1:
        width = FIRST_LEVEL_WIDTH
    else:
        width = LEVEL_WIDTH

    xp_into_level = xp - floor

    return {
        "level": level,
        "xp_into_level": xp_into_level,
        "xp_for_next_level": width,
    }