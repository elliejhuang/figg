/**
 * Grocery amounts the way they're bought (Ellie, Dec 29: "it shouldn't show in grams, it should show in like the
 * buyable amount"). A plan adds up grams, and nobody buys 660 g of bell pepper: they buy 5.
 *
 * Only for showing. The list keeps what the plan said, and recipes and voice mode stay in grams.
 */
import { formatMeasure, normalizeUnit, parseQuantity, toBase, unitFamily } from "./units";

/** A package and what it holds, in grams (or ml). The size is only said where it's a standard one. */
type Size = [holds: number, says?: string];
type Rule = { match: RegExp } & (
  | { kind: "each"; grams: number; word?: string } // sold one by one: "5", "3 heads"
  | { kind: "weight"; step: number } // sold by the pound
  | { kind: "pack"; word: string; sizes: Size[]; piece?: number } // `piece`: what one bagel or egg weighs
);

const each = (match: RegExp, grams: number, word?: string): Rule => ({ match, kind: "each", grams, word });
const pack = (match: RegExp, word: string, sizes: Size[], piece?: number): Rule => ({ match, kind: "pack", word, sizes, piece });
const pounds = (match: RegExp, step = 0.5): Rule => ({ match, kind: "weight", step });

const FROZEN: Rule[] = [
  pack(/nugget|cutlet|tender|patty|patties|fries|tots|waffle|dumpling|potsticker|gyoza|pizza/, "bag", [[600]]),
  pack(/berry|berries|fruit|mango|cherry|cherries|pineapple|peach/, "bag", [[454, "16 oz"], [1361, "48 oz"]]),
  pounds(/salmon|shrimp|cod|tilapia|fish|chicken|beef|turkey|pork/),
  pack(/./, "bag", [[340, "12 oz"]]),
];

/**
 * First match wins, so what's made from a food comes before the food: peanut butter before butter, broth before
 * chicken. Whole produce has to end the name, so "apple chips" isn't counted in apples.
 */
const RULES: Rule[] = [
  // Jars, bottles, cans and boxes.
  pack(/seasoning (mix|packet)|(taco|ranch) seasoning/, "packet", [[28]]),
  pack(/\b(powder|cinnamon|paprika|cumin|oregano|cayenne|turmeric|nutmeg|seasoning|chil[il]i flakes|spice|saffron|salt|(black|white|ground) pepper)\b/, "jar", [[60]]),
  pack(/protein powder/, "tub", [[900]]),
  pack(/(peanut|almond|nut|cashew) butter$|\bjam\b|jelly|preserves|pickles?$|olives$|pesto|capers|kimchi|sauerkraut|salsa/, "jar", [[454]]),
  pack(/marinara|pasta sauce|vodka sauce|alfredo/, "jar", [[680, "24 oz"]]),
  pack(/soy sauce|tamari|vinegar|\boil$|ketchup|mustard|mayo|sriracha|hot sauce|bbq sauce|dressing|honey|syrup|(lemon|lime) juice|teriyaki|worcestershire|fish sauce|vanilla extract|cooking spray/, "bottle", [[350]]),
  pack(/broth|stock$/, "carton", [[946, "32 oz"]]),
  pack(/coconut milk/, "can", [[400]]),
  pack(/tomato paste/, "can", [[170, "6 oz"]]),
  pack(/(tomato sauce|passata|(crushed|diced|canned|stewed) tomato(es)?)/, "can", [[411, "15 oz"], [794, "28 oz"]]),
  pack(/\btuna\b(?! steak)|sardine/, "can", [[113]]),
  pack(/pumpkin puree/, "can", [[425, "15 oz"]]),
  pack(/\blentils?$|dried .*beans?$/, "bag", [[454, "1 lb"]]),
  pack(/(black|kidney|pinto|white|cannellini|garbanzo|navy|butter|refried) beans?$|chickpeas?$/, "can", [[255, "15 oz"]]),

  // Dairy, eggs and tofu.
  pack(/egg whites?$/, "carton", [[473, "16 oz"], [946, "32 oz"]]),
  pack(/^((extra[- ])?large |medium |brown |cage-free |free-range |organic |fresh |whole )*eggs?$/, "dozen", [[600]], 50),
  pack(/cottage cheese|ricotta/, "tub", [[454, "16 oz"], [680, "24 oz"]]),
  pack(/yogurt|skyr/, "tub", [[907, "32 oz"]]),
  pack(/sour cream|cream cheese|hummus|guacamole/, "tub", [[227, "8 oz"], [454, "16 oz"]]),
  pack(/reddi|whipped cream/, "can", [[184]]),
  pack(/\bmilk$|kefir|(orange|apple) juice|creamer/, "carton", [[946, "32 oz"], [1893, "64 oz"]]),
  pack(/\bbutter$/, "box", [[454, "1 lb"]]),
  pack(/cheese$|cheddar|mozzarella|parmesan|feta|gouda|swiss|provolone|gruy[eè]re|goat cheese/, "pack", [[227, "8 oz"]]),
  pack(/tofu|tempeh/, "block", [[397, "14 oz"]]),

  // Bread and snacks.
  pack(/english muffins?$/, "pack", [[342]], 57),
  pack(/bagels?$/, "pack", [[510]], 85),
  pack(/\bbuns?$/, "pack", [[400]], 50),
  pack(/pitas?$|sandwich thins?$/, "pack", [[360]], 60),
  pack(/tortillas?$|wraps?$/, "pack", [[360]], 45),
  pack(/\b(bread|sourdough|brioche)$/, "loaf", [[600]], 30),
  pack(/rice cakes?$/, "pack", [[126]], 9),
  pack(/graham cracker|crackers?$|cheez-it|granola|cereal/, "box", [[350]]),
  pack(/chocolate chips/, "bag", [[340, "12 oz"]]),
  pack(/chips$|pretzel|popcorn|croutons|marshmallow/, "bag", [[227]]),
  pack(/almonds?$|walnuts?$|pecans?$|cashews?$|pistachios?$|peanuts?$|seeds?$|raisins$|cranberries$|\bnuts$/, "bag", [[227]]),

  // Dry goods.
  pack(/\boats$|oatmeal/, "canister", [[510, "18 oz"]]),
  pack(/bread ?crumbs?|panko|cornstarch|baking soda/, "box", [[227]]),
  pack(/flour$|cornmeal|sugar$|polenta/, "bag", [[907, "2 lb"], [2268, "5 lb"]]),
  pack(/cauliflower rice/, "bag", [[340, "12 oz"]]),
  pack(/\brice$|quinoa|farro|barley|bulgur|couscous/, "bag", [[454, "1 lb"], [907, "2 lb"]]),
  pack(/pasta$|spaghetti|penne|macaroni|linguine|fettuccine|rigatoni|orzo|noodles?$/, "box", [[454, "1 lb"]]),

  // Meat and fish.
  pack(/sausage links?$/, "pack", [[340, "12 oz"]], 34),
  pack(/bacon|pepperoni/, "pack", [[340, "12 oz"]], 28),
  pounds(/\bdeli\b|prosciutto|salami/, 0.25),
  pounds(/chicken|beef|turkey|pork|lamb|steak|bison|veal|sausage|chorizo|salmon|shrimp|\bcod\b|tilapia|halibut|fish|scallops/),

  // Produce sold in a pack or a bunch.
  pack(/spinach|mixed greens|spring mix|arugula|baby kale|salad mix/, "tub", [[142, "5 oz"], [454, "16 oz"]]),
  pack(/(cherry|grape) tomato(es)?$/, "pint", [[283]]),
  pack(/strawberr(y|ies)$/, "container", [[454, "16 oz"]]),
  pack(/(rasp|black)berr(y|ies)$/, "container", [[170, "6 oz"]]),
  pack(/blueberr(y|ies)$|mixed berries$/, "pint", [[312]]),
  pack(/baby carrots$/, "bag", [[454, "1 lb"]]),
  pack(/carrots?$/, "bag", [[454, "1 lb"], [907, "2 lb"]]),
  pack(/mushrooms?$/, "pack", [[227, "8 oz"]]),
  pack(/(snap|snow) peas$|brussels sprouts$|bean sprouts$|edamame$/, "bag", [[340, "12 oz"]]),
  pounds(/green beans?$|grapes$|cherries$/),
  each(/(green onions?|scallions?|spring onions?)$/, 100, "bunch"),
  each(/(parsley|cilantro|basil|mint|dill|chives?|thyme|rosemary|sage)$/, 30, "bunch"),
  each(/asparagus$/, 400, "bunch"),
  each(/(kale|chard|collard greens)$/, 200, "bunch"),
  each(/celery$/, 400, "bunch"),
  each(/(broccoli|cauliflower)( florets| crowns?)?$/, 350, "head"),
  each(/(romaine|lettuce)( hearts?)?$/, 300, "head"),
  each(/cabbage$/, 900, "head"),
  each(/bok choy$/, 200, "head"),
  each(/garlic( cloves?)?$/, 50, "head"),
  each(/ginger$/, 60, "piece"),

  // Produce sold one by one, at what a grocery-store one gives you once it's trimmed.
  each(/bell peppers?$|capsicums?$/, 150),
  each(/jalape[nñ]os?$|serranos?$/, 14),
  each(/sweet potato(es)?$/, 200),
  each(/potato(es)?$/, 175),
  each(/(onions?)$/, 150),
  each(/shallots?$/, 40),
  each(/leeks?$/, 90),
  each(/mini cucumbers?$/, 85),
  each(/cucumbers?$/, 300),
  each(/(zucchinis?|summer squash)$/, 200),
  each(/eggplants?$/, 450),
  each(/butternut squash$/, 900),
  each(/tomato(es)?$/, 125),
  each(/avocados?$/, 150),
  each(/clementines?$|mandarins?$|tangerines?$/, 75),
  each(/apples?$/, 180),
  each(/bananas?$/, 118),
  each(/lemons?$/, 84),
  each(/limes?$/, 67),
  each(/oranges?$/, 131),
  each(/pears?$/, 178),
  each(/(peach(es)?|nectarines?)$/, 150),
  each(/kiwis?$/, 75),
  each(/mango(es|s)?$/, 200),
];

/** What a plan can come up short by before it's worth buying another one. */
const SHORT = 0.05;
/** How many times its dry weight rice and pasta come to once cooked. */
const COOKED = 2.7;
const DRY_GOODS = /rice$|pasta$|quinoa|farro|barley|bulgur|couscous|spaghetti|penne|noodles?$|lentils?$/;

const enough = (need: number, one: number) => Math.max(1, Math.ceil((need * (1 - SHORT)) / one));
const PLURAL: Record<string, string> = { dozen: "dozen", box: "boxes", bunch: "bunches", loaf: "loaves" };
const counted = (n: number, word: string) => `${n} ${n === 1 ? word : (PLURAL[word] ?? `${word}s`)}`;

/** The name on the list ends with its amount: "red bell pepper, 660 g". Commas in the name or in brackets stay put. */
export function splitGrocery(text: string): { name: string; amount: string } {
  const m = text.match(/^(.*\S),\s*((?:about |~)?[\d½¼¾⅓⅔][^,()]*(?:\([^()]*\))?[^,()]*)$/);
  // "milk, 2%" is which milk, not how much.
  if (!m || /^\S*\d\s*%/.test(m[2])) return { name: text, amount: "" };
  return { name: m[1], amount: m[2].trim() };
}

type Amount = { quantity: number; unit: string | null; rest: string };
function readAmount(text: string): Amount | null {
  const s = text.replace(/^(about |~)/, "");
  const { value, length } = parseQuantity(s);
  if (value === null || !(value > 0)) return null;
  const after = s.slice(length).trim();
  const word = after.match(/^([a-z]+)\.?(?=\s|$)/i);
  const unit = word ? normalizeUnit(word[1]) : null;
  return { quantity: value, unit, rest: unit && word ? after.slice(word[0].length).trim() : after };
}

/** "raw" and "dry" are for the recipe; the shop only sells it one way. */
const shopName = (name: string) => name.replace(/,\s*(raw|dry|uncooked|cooked)\b/gi, "").replace(/\s*\(cooked weight\)/i, "").trim();

/** One line of the plan's list as a name and what to buy. Anything not in grams or a plain count is left as it came. */
export function buyable(item: { name: string; quantity: number | null; unit: string | null; detail?: string | null }): { name: string; amount: string } {
  const split = item.quantity === null ? splitGrocery(item.name) : { name: item.name, amount: "" };
  const written = item.quantity === null ? split.amount : formatMeasure(item.quantity, item.unit);
  const name = shopName(split.name);
  const read: Amount | null = item.quantity === null ? readAmount(split.amount) : { quantity: item.quantity, unit: item.unit, rest: "" };
  const asIs = { name, amount: written };
  // "Oikos Pro yogurt cups, 4 cups" is four of them, not a pint and a half.
  if (!read || (read.unit === "cup" && /\bcups?\b/i.test(name))) return asIs;

  // What the food is: no brackets, and nothing after a comma ("strawberries, frozen").
  const food = name.toLowerCase().replace(/\([^)]*\)/g, " ").split(",")[0].replace(/\s+/g, " ").trim();
  const frozen = /\bfrozen\b/i.test(name) || /^frozen$/i.test(item.detail?.trim() ?? "");
  const rule = (frozen ? FROZEN : RULES).find((r) => r.match.test(food));

  const family = unitFamily(read.unit);
  let need = toBase(read.quantity, read.unit);

  if (family === "count") {
    // Already bought this way ("2 heads", "4 cups"), unless it comes in packs: 2 eggs is a dozen.
    if (rule?.kind !== "pack" || !rule.piece || !(read.rest === "" && [null, "piece", "link", "slice"].includes(read.unit))) return asIs;
    need = read.quantity * rule.piece;
  }
  if (need === null) return asIs;

  // "470 g cooked (about 170 g dry)", or cooked with nothing said about dry.
  const dry = read.rest.match(/([\d.]+)\s*g\s+(?:dry|uncooked|raw)/i);
  if (dry) need = Number(dry[1]);
  else if (/\bcooked\b/i.test(`${split.name} ${read.rest}`) && DRY_GOODS.test(food)) need /= COOKED;

  // Claude's own count, "860 g (about 4)", beats a typical weight.
  const said = read.rest.match(/\((?:about |~)?(\d+)(?:\s+[a-z ]+)?\)/i);
  const saidCount = said && !/\d\s*(g|kg|ml|l|oz|lb|lbs|cups?|tbsp|tsp)\b/i.test(said[0]) ? Number(said[1]) : null;

  // Cups and spoons say nothing about weight, so they only count where one package covers them whatever they weigh.
  const spooned = family === "volume" && read.unit !== "ml" && read.unit !== "l";
  if (spooned && !(rule?.kind === "pack" && need <= rule.sizes[0][0])) return asIs;

  if (!rule) return { name, amount: saidCount ? String(saidCount) : family === "weight" ? byWeight(need, 0.5) : written };
  if (rule.kind === "weight") return { name, amount: family === "weight" ? byWeight(need, rule.step) : written };
  if (rule.kind === "each") {
    if (rule.word) return { name: name.replace(/ florets\b/i, ""), amount: counted(enough(need, rule.grams), rule.word) };
    return { name, amount: String(saidCount ?? enough(need, rule.grams)) };
  }
  // The smallest package that covers it, or as many of the largest as it takes.
  const [holds, says] = rule.sizes.find(([g]) => enough(need, g) === 1) ?? rule.sizes[rule.sizes.length - 1];
  // For a spoonful or two any size will do, so none is named.
  return { name, amount: counted(enough(need, holds), rule.word) + (says && need > holds / 2 ? ` (${says})` : "") };
}

/** Pounds, up to the next half (or quarter at the deli). Under a quarter pound it's ounces. */
function byWeight(grams: number, step: number): string {
  if (grams < 113) return `${Math.max(1, Math.ceil(grams / 28.35 - SHORT))} oz`;
  return formatMeasure(Math.ceil((grams * (1 - SHORT)) / 453.592 / step) * step, "lb");
}

/** A new name typed over an old one keeps the amount, unless an amount was typed too. */
export function renamed(item: { name: string; quantity: number | null }, typed: string): string {
  const old = item.quantity === null ? splitGrocery(item.name).amount : "";
  return !old || splitGrocery(typed).amount ? typed : `${typed.trim()}, ${old}`;
}
