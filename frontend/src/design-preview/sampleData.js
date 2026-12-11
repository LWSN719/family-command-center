/*
 * Static sample content for the design previews ONLY.
 *
 * Shapes loosely follow the API objects in docs/api-endpoints.md so the
 * previews show realistic content, but nothing here is fetched, stored or
 * computed. Delete this folder whenever you no longer need the previews.
 */

export const household = 'The Rivera Household'

export const members = {
  dana: { name: 'Dana', initials: 'DR', color: 'blue', role: 'parent' },
  chris: { name: 'Chris', initials: 'CR', color: 'teal', role: 'parent' },
  maya: { name: 'Maya', initials: 'MR', color: 'green', role: 'child', level: 4, xp: 230, into: 80, next: 150 },
  leo: { name: 'Leo', initials: 'LR', color: 'orange', role: 'child', level: 2, xp: 95, into: 45, next: 100 },
}

export const pendingReview = [
  {
    id: 42,
    title: 'Take out the recycling',
    description: 'Blue bin to the curb before 7am Thursday.',
    member: members.maya,
    due: 'Today, 7:00 AM',
    tag: 'recycling',
    xp: 25,
    status: 'pending_approval',
    completed: 'Done 3:12 PM',
  },
  {
    id: 43,
    title: 'Feed Biscuit and refill water',
    description: 'One scoop, morning and evening.',
    member: members.leo,
    due: 'Today, 5:00 PM',
    tag: 'pets',
    xp: 10,
    status: 'pending_approval',
    completed: 'Done 3:30 PM',
  },
]

export const todayByMember = [
  {
    member: members.maya,
    done: 2,
    total: 4,
    missions: [
      { id: 1, title: 'Unload the dishwasher', xp: 15, status: 'approved', due: '8:00 AM' },
      { id: 2, title: 'Practice piano, 20 minutes', xp: 20, status: 'assigned', due: '6:00 PM' },
      { id: 3, title: 'Fold and put away laundry', xp: 30, status: 'rejected', due: '4:00 PM', note: 'The towels are still in the basket. Almost there!' },
      { id: 4, title: 'Read before bed', xp: 10, status: 'approved', due: '8:30 PM' },
    ],
  },
  {
    member: members.leo,
    done: 1,
    total: 3,
    missions: [
      { id: 5, title: 'Make your bed', xp: 5, status: 'approved', due: '8:00 AM' },
      { id: 6, title: 'Pick up toys in the living room', xp: 10, status: 'assigned', due: '3:00 PM', overdue: true },
      { id: 7, title: 'Set the table for dinner', xp: 10, status: 'assigned', due: '5:45 PM' },
    ],
  },
]

export const agenda = [
  { time: '7:30', ampm: 'AM', title: 'School drop-off', meta: 'Lincoln Elementary', color: '#5e9a83', past: true },
  { time: '3:30', ampm: 'PM', title: 'Leo: dentist check-up', meta: 'Dr. Okafor', color: '#c9582f', past: true },
  { now: '3:42 PM' },
  { time: '4:00', ampm: 'PM', title: 'Soccer practice', meta: 'Civic Field', who: [members.maya], color: '#367593' },
  { time: '6:15', ampm: 'PM', title: 'Family dinner', meta: 'Home', color: '#76892f' },
  { time: '7:00', ampm: 'PM', title: 'Parent-teacher call', meta: 'Video call', who: [members.dana, members.chris], color: '#b26d0c' },
]

export const redemptions = [
  { id: 1, reward: 'Friday movie pick', member: members.maya, xp: 150, status: 'pending', when: '20 min ago', icon: 'Popcorn' },
  { id: 2, reward: '30 minutes of game time', member: members.leo, xp: 60, status: 'approved', when: 'Yesterday', icon: 'Gamepad2' },
]

export const shopping = [
  { text: 'Milk (2 gallons)', by: 'Dana', done: false },
  { text: 'Tortillas', by: 'Maya', done: false },
  { text: 'Bell peppers', by: 'Chris', done: true },
  { text: 'Dog food', by: 'Leo', done: false },
]

export const activity = [
  { kind: 'mission', icon: 'Check', who: 'Maya', text: 'finished', what: 'Unload the dishwasher', delta: '+15', sign: 'positive', time: '8:04 AM' },
  { kind: 'achievement', icon: 'Medal', who: 'Maya', text: 'earned', what: 'Mission Veteran', time: '8:04 AM' },
  { kind: 'reward', icon: 'Gift', who: 'Leo', text: 'redeemed', what: '30 minutes of game time', delta: '-60', sign: 'negative', time: 'Yesterday' },
  { kind: 'note', icon: 'Megaphone', who: 'Dana', text: 'posted', what: 'Grandma visits Saturday', time: 'Yesterday' },
]

export const rewards = [
  { id: 1, name: 'Friday movie pick', description: 'You choose what the family watches on Friday night.', xp: 150, icon: 'Popcorn', affordable: true, available: true, stock: null },
  { id: 2, name: '30 minutes of game time', description: 'Extra screen time, any day of the week.', xp: 60, icon: 'Gamepad2', affordable: true, available: true, stock: null },
  { id: 3, name: 'Ice cream run', description: 'A trip to Scoops with a parent.', xp: 300, icon: 'IceCreamCone', affordable: false, available: true, stock: 2, shortfall: 70 },
  { id: 4, name: 'Bike ride to the lake', description: 'Saturday morning ride and a picnic.', xp: 200, icon: 'Bike', affordable: false, available: false, stock: 0 },
]

export const achievements = [
  { name: 'First Steps', description: 'Complete your first mission.', icon: 'Footprints', tier: 'bronze', earned: true, date: 'Sep 2' },
  { name: 'Mission Veteran', description: 'Complete 25 missions.', icon: 'Medal', tier: 'silver', earned: true, date: 'Today' },
  { name: 'Recycling Champion', description: 'Complete 10 recycling missions.', icon: 'Recycle', tier: 'silver', earned: false, current: 7, target: 10 },
  { name: 'On a Roll', description: 'Missions 3 days in a row.', icon: 'Flame', tier: 'bronze', earned: true, date: 'Nov 18' },
  { name: 'Mission Legend', description: 'Complete 100 missions.', icon: 'Crown', tier: 'gold', earned: false, current: 31, target: 100 },
  { name: 'Level Ten', description: 'Reach level 10.', icon: 'Rocket', tier: 'gold', earned: false, current: 4, target: 10 },
]

export const week = [
  { name: 'Mon', num: 8, events: [{ time: '6:00 PM', title: 'Swim lessons', color: '#367593' }] },
  { name: 'Tue', num: 9, events: [] },
  { name: 'Wed', num: 10, events: [{ time: '7:30 PM', title: 'Book club', color: '#b26d0c' }] },
  {
    name: 'Thu',
    num: 11,
    today: true,
    events: [
      { time: '3:30 PM', title: 'Dentist: Leo', color: '#c9582f' },
      { time: '4:00 PM', title: 'Soccer practice', color: '#367593' },
      { time: '7:00 PM', title: 'Parent-teacher call', color: '#b26d0c' },
    ],
  },
  { name: 'Fri', num: 12, events: [{ time: '6:30 PM', title: 'Movie night', color: '#76892f' }] },
  { name: 'Sat', num: 13, weekend: true, events: [{ allDay: true, title: 'Grandma visits', color: '#c9582f' }] },
  { name: 'Sun', num: 14, weekend: true, events: [{ time: '10:00 AM', title: 'Farmers market', color: '#5e9a83' }] },
]

export const notes = [
  { title: 'Grandma visits Saturday', body: 'She lands at 11. Please tidy the guest room by Friday night and clear the hallway.', color: 'yellow', pinned: true, by: members.dana, when: '2h ago', until: 'Until Sat' },
  { title: 'Wi-Fi password changed', body: 'New one is on the fridge.', color: 'blue', by: members.chris, when: 'Yesterday' },
  { title: 'Soccer carpool', body: 'Tue and Thu: the Parks pick up.\nFri: we drive.', color: 'green', by: members.dana, when: 'Mon' },
  { title: 'Leo lost a tooth!', body: 'Tooth fairy rate is still one dollar. Do not let Maya tell him otherwise.', color: 'pink', by: members.chris, when: 'Sun' },
  { title: 'Recycling day moved', body: 'Pickup is Thursday this week because of the holiday.', color: '', by: members.dana, when: 'Sun', until: 'Until Fri' },
]

export const meals = [
  { name: 'Mon', num: 8, slots: ['Oatmeal and berries', 'Turkey wraps', 'Lentil soup', 'Apple slices'] },
  { name: 'Tue', num: 9, slots: ['Yogurt and granola', 'Leftover soup', 'Spaghetti and meatballs', ''] },
  { name: 'Wed', num: 10, slots: ['Scrambled eggs', 'PB&J', 'Taco night', 'Popcorn'] },
  { name: 'Thu', num: 11, today: true, slots: ['Banana pancakes', 'Pasta salad', 'Sheet-pan chicken fajitas', 'Carrots and hummus'] },
  { name: 'Fri', num: 12, slots: ['Cereal', 'Grilled cheese', 'Homemade pizza', ''] },
]

export const ledger = [
  { date: 'Dec 11', what: 'Unload the dishwasher', source: 'Mission', delta: 15 },
  { date: 'Dec 10', what: 'Friday movie pick', source: 'Redemption', delta: -150 },
  { date: 'Dec 10', what: 'Helped a neighbor shovel snow', source: 'Bonus from Dana', delta: 50 },
  { date: 'Dec 9', what: 'Take out the recycling', source: 'Mission', delta: 25 },
]
