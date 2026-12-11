/*
 * Icon lookup for the previews: sample data names an icon by string, the
 * same way the API does (reward.icon, achievement.icon, weather icon).
 *
 * The API sends Lucide names in kebab-case ("popcorn", "cloud-sun"). When
 * you build the real thing, you can map those the same way, or use
 * lucide-react's DynamicIcon: import { DynamicIcon } from 'lucide-react/dynamic'
 */
import {
  Bike,
  Check,
  Crown,
  Flame,
  Footprints,
  Gamepad2,
  Gift,
  IceCreamCone,
  Medal,
  Megaphone,
  Popcorn,
  Recycle,
  Rocket,
} from 'lucide-react'

export const ICONS = {
  Bike,
  Check,
  Crown,
  Flame,
  Footprints,
  Gamepad2,
  Gift,
  IceCreamCone,
  Medal,
  Megaphone,
  Popcorn,
  Recycle,
  Rocket,
}
