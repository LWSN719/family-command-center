/* Icon names the API sends, resolved to components here.

   Two vocabularies arrive from the backend and neither is a lucide name by
   contract:

     achievement.icon   achievement_app/catalog.py ("footprints", "fire")
     weather.icon       integration_app/wmo.py ("cloud-sun", "sun-dim")

   Mapping them in one table keeps the lookup out of every component, and
   gives each one a deliberate fallback -- a badge whose icon is misspelled
   should still draw a medal rather than a hole.
*/
import {
    Award,
    ChevronsUp,
    CircleHelp,
    Cloud,
    CloudDrizzle,
    CloudFog,
    CloudHail,
    CloudLightning,
    CloudRain,
    CloudRainWind,
    CloudSnow,
    CloudSun,
    CloudSunRain,
    Crown,
    Flame,
    Footprints,
    Gem,
    Medal,
    Recycle,
    Rocket,
    Sparkles,
    Sun,
    SunDim,
    ThumbsUp,
    Utensils,
    Vault,
} from "lucide-react";

export const ACHIEVEMENT_ICONS = {
    // Anything the catalog names that is not below falls back to this.
    default: Award,
    footprints: Footprints,
    "thumbs-up": ThumbsUp,
    medal: Medal,
    crown: Crown,
    recycle: Recycle,
    utensils: Utensils,
    sparkles: Sparkles,
    gem: Gem,
    "treasure-chest": Vault,
    "chevrons-up": ChevronsUp,
    rocket: Rocket,
    flame: Flame,
    fire: Flame,
};

export const WEATHER_ICONS = {
    default: CircleHelp,
    sun: Sun,
    "sun-dim": SunDim,
    "cloud-sun": CloudSun,
    cloud: Cloud,
    "cloud-fog": CloudFog,
    "cloud-drizzle": CloudDrizzle,
    "cloud-hail": CloudHail,
    "cloud-rain": CloudRain,
    // wmo.py's own name; lucide calls the heavier version this.
    "cloud-rain-heavy": CloudRainWind,
    "cloud-snow": CloudSnow,
    "cloud-sun-rain": CloudSunRain,
    "cloud-lightning": CloudLightning,
    "circle-help": CircleHelp,
};

/* The two helpers below are for code that is NOT in a render path --
   the maps themselves are what components index into, because a lookup
   written as a call reads to the React lint rules as a component being
   built during render. */
export function achievementIcon(name) {
    return ACHIEVEMENT_ICONS[name] ?? ACHIEVEMENT_ICONS.default;
}

export function weatherIcon(name) {
    return WEATHER_ICONS[name] ?? WEATHER_ICONS.default;
}
