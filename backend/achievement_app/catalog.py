"""The fixed badge catalog.

The MVP defines achievements in code and seeds them into the database with a
data migration, so each badge has a stable id for /api/achievements/{id}/
while the criteria stay reviewable in version control.

Criteria types the engine understands:

  mission_count   Approved missions. Optional "tag" narrows it to missions
                  carrying that tag.
  lifetime_xp     Lifetime XP earned (never decreases).
  level           Level reached.
  streak          Longest run of consecutive days with an approved mission.
"""

CATALOG = [
    {
        "slug": "first-steps",
        "name": "First Steps",
        "description": "Complete your first mission.",
        "icon": "footprints",
        "tier": "bronze",
        "criteria": {"type": "mission_count", "threshold": 1},
    },
    {
        "slug": "getting-the-hang-of-it",
        "name": "Getting the Hang of It",
        "description": "Complete 10 missions.",
        "icon": "thumbs-up",
        "tier": "bronze",
        "criteria": {"type": "mission_count", "threshold": 10},
    },
    {
        "slug": "mission-veteran",
        "name": "Mission Veteran",
        "description": "Complete 50 missions.",
        "icon": "medal",
        "tier": "silver",
        "criteria": {"type": "mission_count", "threshold": 50},
    },
    {
        "slug": "mission-legend",
        "name": "Mission Legend",
        "description": "Complete 100 missions.",
        "icon": "crown",
        "tier": "gold",
        "criteria": {"type": "mission_count", "threshold": 100},
    },
    {
        "slug": "recycling-champion",
        "name": "Recycling Champion",
        "description": "Complete 10 recycling missions.",
        "icon": "recycle",
        "tier": "silver",
        "criteria": {"type": "mission_count", "tag": "recycling", "threshold": 10},
    },
    {
        "slug": "kitchen-hand",
        "name": "Kitchen Hand",
        "description": "Complete 10 kitchen missions.",
        "icon": "utensils",
        "tier": "silver",
        "criteria": {"type": "mission_count", "tag": "kitchen", "threshold": 10},
    },
    {
        "slug": "first-hundred",
        "name": "First Hundred",
        "description": "Earn 100 XP.",
        "icon": "sparkles",
        "tier": "bronze",
        "criteria": {"type": "lifetime_xp", "threshold": 100},
    },
    {
        "slug": "xp-collector",
        "name": "XP Collector",
        "description": "Earn 500 XP.",
        "icon": "gem",
        "tier": "silver",
        "criteria": {"type": "lifetime_xp", "threshold": 500},
    },
    {
        "slug": "xp-hoarder",
        "name": "XP Hoarder",
        "description": "Earn 2000 XP.",
        "icon": "treasure-chest",
        "tier": "gold",
        "criteria": {"type": "lifetime_xp", "threshold": 2000},
    },
    {
        "slug": "level-five",
        "name": "Level Five",
        "description": "Reach level 5.",
        "icon": "chevrons-up",
        "tier": "silver",
        "criteria": {"type": "level", "threshold": 5},
    },
    {
        "slug": "level-ten",
        "name": "Level Ten",
        "description": "Reach level 10.",
        "icon": "rocket",
        "tier": "gold",
        "criteria": {"type": "level", "threshold": 10},
    },
    {
        "slug": "three-day-streak",
        "name": "On a Roll",
        "description": "Complete a mission three days running.",
        "icon": "flame",
        "tier": "bronze",
        "criteria": {"type": "streak", "threshold": 3},
    },
    {
        "slug": "seven-day-streak",
        "name": "Unstoppable",
        "description": "Complete a mission seven days running.",
        "icon": "fire",
        "tier": "gold",
        "criteria": {"type": "streak", "threshold": 7},
    },
]
