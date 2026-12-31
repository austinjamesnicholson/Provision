/* Recognizable grocery icons for current and newly created items. */
const ITEM_ICON_RULES = [
  [/strawberr/i,'🍓'],[/blueberr|cranberr/i,'🫐'],[/banana/i,'🍌'],[/grape/i,'🍇'],
  [/cuties|orange|mandarin/i,'🍊'],[/apple/i,'🍎'],[/kiwi/i,'🥝'],[/potato/i,'🥔'],
  [/carrot/i,'🥕'],[/tomato|ketchup/i,'🍅'],[/lemon|lime/i,'🍋'],[/plum/i,'🍑'],
  [/avocado/i,'🥑'],[/garlic/i,'🧄'],[/ginger/i,'🫚'],[/pickle/i,'🥒'],
  [/muffin|cupcake/i,'🧁'],[/croissant/i,'🥐'],[/bagel/i,'🥯'],[/uncrustable|sandwich|lunchable/i,'🥪'],
  [/pork|steak|beef/i,'🥩'],[/chicken|poultry/i,'🍗'],[/fish|seafood/i,'🐟'],
  [/yogurt/i,'🥣'],[/egg/i,'🥚'],[/butter/i,'🧈'],[/cheese|cheddar|parmesan|feta|cheezit/i,'🧀'],
  [/milk|creamer/i,'🥛'],[/cookie|pop.tart/i,'🍪'],[/energy drink|coke|sour|perrier|soda/i,'🥤'],
  [/capri.sun|juice/i,'🧃'],[/dog food|dog training|toothbrush treat|chew stick|cereal, dogs/i,'🐾'],
  [/goldfish|chip|dorito/i,'🥨'],[/pretzel/i,'🥨'],[/popcorn|boom.chicka.pop/i,'🍿'],
  [/mac & cheese|lasagna|pasta/i,'🍝'],[/oatmeal|cereal|granola/i,'🥣'],[/protein bar|barebell/i,'🍫'],
  [/fruit snack/i,'🍬'],[/pudding/i,'🍮'],[/jam|soy sauce|ranch dressing|syrup|sauce/i,'🫙'],
  [/sugar|flour/i,'🧁'],[/vanilla extract|olive oil/i,'🫙'],[/chocolate/i,'🍫'],[/rice/i,'🍚'],
  [/salt|pepper|seasoning|powder/i,'🧂'],[/coffee/i,'☕'],[/ice cream/i,'🍨'],[/pizza/i,'🍕'],
  [/dinner|meal/i,'🍽️'],[/trash bag|ziplock/i,'🛍️'],[/paper towel|toilet paper/i,'🧻'],
  [/cleaner|folex|bleach|detergent|dish soap/i,'🧽'],[/mouthwash|deodorant|deoderant|conditioner|shampoo/i,'🧴'],
  [/q-tips|band.aid/i,'🩹'],[/excedrin|ibuprofen|neosporin|medicine|emergen/i,'💊'],
  [/batter/i,'🔋']
];
function suggestedItemIcon(name,sectionName,sectionEmoji){
  const match=ITEM_ICON_RULES.find(([pattern])=>pattern.test(String(name||'')));
  if(match)return match[1];
  const group=String(sectionName||'').toLowerCase();
  if(/pharmacy|medicine/.test(group))return '💊';
  if(/home supplies|cleaning/.test(group))return '🧽';
  if(/dog|pet/.test(group))return '🐾';
  return sectionEmoji&&sectionEmoji!=='•'?sectionEmoji:'🛍️';
}
