export const ITEMS = {
  recipe_book: {
    id: "recipe_book",
    name: "Survival Recipe Book",
    icon: "📖",
    type: "book",
    desc: "Your soggy school-trip field guide. Open to learn tool, house & raft recipes!",
  },
  axe: { id: "axe", name: "Wooden Axe", icon: "🪓", type: "tool", desc: "Chop full-grown island trees for lots of Wood." },
  pickaxe: { id: "pickaxe", name: "Stone Breaker", icon: "⛏️", type: "tool", desc: "Break boulders & mine glowing Cave Crystals." },
  hammer: { id: "hammer", name: "Builder Hammer", icon: "🔨", type: "tool", desc: "Build custom walls, doors, roofs & beds." },
  fishing_rod: { id: "fishing_rod", name: "Bamboo Rod", icon: "🎣", type: "tool", desc: "Catch Island Fish along the shore." },

  wood: { id: "wood", name: "Wood", icon: "🪵", type: "resource", desc: "Timber from branches and trees." },
  stone: { id: "stone", name: "Stone", icon: "🪨", type: "resource", desc: "Pebbles and broken rocks." },
  berry: { id: "berry", name: "Wild Berries", icon: "🍓", type: "consumable", hunger: 12, thirst: 8, health: 4, desc: "Small recovery (+12 Hunger, +8 Thirst)." },
  coconut: { id: "coconut", name: "Coconut", icon: "🥥", type: "consumable", hunger: 8, thirst: 26, health: 5, desc: "Cool coconut water (+26 Thirst)." },
  raw_meat: { id: "raw_meat", name: "Raw Rabbit", icon: "🥩", type: "resource", desc: "Cook on a Campfire for big recovery!" },
  cooked_meat: { id: "cooked_meat", name: "Roasted Rabbit", icon: "🍖", type: "consumable", hunger: 65, thirst: 0, health: 35, desc: "Big recovery meal (+65 Hunger, +35 Health)!" },
  fish: { id: "fish", name: "Island Fish", icon: "🐟", type: "resource", desc: "Cook on a Campfire." },
  grilled_fish: { id: "grilled_fish", name: "Grilled Fish", icon: "🍣", type: "consumable", hunger: 45, thirst: 0, health: 22, desc: "Warm campfire fish (+45 Hunger, +22 Health)." },
  crystal: { id: "crystal", name: "Cave Crystal", icon: "💎", type: "resource", desc: "Rare stone found in the Coastal Cave." },
  sail_cloth: { id: "sail_cloth", name: "Pirate Sail Cloth", icon: "🏴‍☠️", type: "resource", desc: "Heavy ship canvas dropped by Night Pirates for your Escape Boat!" },
  boat_hull: { id: "boat_hull", name: "Pirate Boat Timber", icon: "⚓", type: "resource", desc: "Reinforced sea hull planks dropped by Night Pirates!" },
  raft_kit: { id: "raft_kit", name: "Escape Boat Kit", icon: "⛵", type: "quest", desc: "Take this to the East Shore Dock to escape the island!" },
};

export const CRAFTING_RECIPES = [
  {
    id: "craft_axe",
    result: "axe",
    count: 1,
    category: "Tools",
    stepHint: "Step 1: Collect loose sticks & shore stones by hand.",
    ingredients: { wood: 3, stone: 1 },
  },
  {
    id: "craft_pickaxe",
    result: "pickaxe",
    count: 1,
    category: "Tools",
    stepHint: "Chop trees with your Axe, then craft the Stone Breaker.",
    ingredients: { wood: 3, stone: 3 },
  },
  {
    id: "craft_hammer",
    result: "hammer",
    count: 1,
    category: "Tools",
    stepHint: "Unlocks cozy custom house construction.",
    ingredients: { wood: 2, stone: 2 },
  },
  {
    id: "craft_fishing_rod",
    result: "fishing_rod",
    count: 1,
    category: "Tools",
    stepHint: "Fish at the shoreline.",
    ingredients: { wood: 4 },
  },
  {
    id: "craft_cooked_meat",
    result: "cooked_meat",
    count: 1,
    category: "Cook (Near Fire)",
    requiresFire: true,
    stepHint: "Hunt rabbits & cook near a Campfire for big recovery!",
    ingredients: { raw_meat: 1, wood: 1 },
  },
  {
    id: "craft_grilled_fish",
    result: "grilled_fish",
    count: 1,
    category: "Cook (Near Fire)",
    requiresFire: true,
    stepHint: "Cook caught fish near a Campfire.",
    ingredients: { fish: 1, wood: 1 },
  },
  {
    id: "craft_raft_kit",
    result: "raft_kit",
    count: 1,
    category: "Escape",
    stepHint: "Defeat Night Pirates for Sail Cloth & Boat Timber + mine 1 Cave Crystal!",
    ingredients: { wood: 12, stone: 4, sail_cloth: 2, boat_hull: 2, crystal: 1 },
  },
];

export const BUILDING_PIECES = [
  { id: "floor", name: "Wood Floor", icon: "🟫", cost: { wood: 2 }, desc: "2.5m snap-grid timber floor." },
  { id: "wall", name: "Wood Wall", icon: "🧱", cost: { wood: 3 }, desc: "Solid wooden wall to block night mobs." },
  { id: "door_wall", name: "Door Wall", icon: "🚪", cost: { wood: 3 }, desc: "Walk-through framed cabin doorway." },
  { id: "window_wall", name: "Window Wall", icon: "🪟", cost: { wood: 3 }, desc: "Cozy wooden wall with warm window." },
  { id: "roof", name: "Terracotta Roof", icon: "🔺", cost: { wood: 3 }, desc: "Pitched shingle roof tile." },
  { id: "campfire", name: "Campfire", icon: "🔥", cost: { wood: 3, stone: 3 }, desc: "Cook rabbit meat & scare shadows." },
  { id: "bed", name: "Cozy Bed", icon: "🛏️", cost: { wood: 5 }, desc: "Press E at night to sleep safely until dawn!" },
];

export const STORY_QUESTS = [
  {
    id: "gather_hand",
    title: "1. First Tools",
    desc: "Break saplings & pick pebbles by hand. Open Recipe Book (📖) to craft an Axe!",
    goalText: "Craft a Wooden Axe (3 Wood, 1 Stone)",
  },
  {
    id: "stone_shelter",
    title: "2. Stone Breaker & Shelter",
    desc: "Chop trees, craft a Stone Breaker (⛏️), build walls & a Cozy Bed before nightfall!",
    goalText: "Craft Stone Breaker & Place a Bed",
  },
  {
    id: "hunt_cook",
    title: "3. Hunt & Survive the Night",
    desc: "Hunt a Rabbit, cook it at a Campfire, and sleep in your Bed when night mobs prowl.",
    goalText: "Cook 1 Roasted Rabbit or Survive Night",
  },
  {
    id: "escape_raft",
    title: "4. Hunt Pirates & Escape",
    desc: "Night Pirates raid after dusk! They are tough—defeat them for Sail Cloth & Boat Timber, grab 1 Cave Crystal, and escape at East Dock!",
    goalText: "2 Sail Cloth, 2 Boat Timber, 1 Crystal -> East Dock",
  },
];
