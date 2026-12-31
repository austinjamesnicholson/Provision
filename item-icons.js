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
/* Searchable everyday grocery and household emoji names and synonyms. */
const ITEM_EMOJI_CHOICES=[
  ['🍎','Apple fruit red'],['🍏','Green apple fruit'],['🍐','Pear fruit'],['🍊','Orange mandarin tangerine cuties citrus'],
  ['🍋','Lemon lime citrus'],['🍌','Banana fruit'],['🍉','Watermelon melon'],['🍇','Grapes fruit'],
  ['🍓','Strawberries strawberry berries'],['🫐','Blueberries blueberry cranberry berries'],['🍒','Cherries cherry'],['🍑','Peach plum nectarine'],
  ['🥭','Mango'],['🍍','Pineapple'],['🥝','Kiwi'],['🥥','Coconut'],['🥑','Avocado'],['🍅','Tomato ketchup sauce'],
  ['🍆','Eggplant aubergine'],['🥕','Carrot vegetable'],['🥔','Potato'],['🍠','Sweet potato yam'],
  ['🌽','Corn'],['🥦','Broccoli'],['🥬','Lettuce greens spinach cabbage'],['🥒','Cucumber pickles'],
  ['🫑','Bell pepper'],['🌶️','Chili pepper hot sauce'],['🧅','Onion'],['🧄','Garlic'],['🫚','Ginger'],['🍄','Mushroom'],
  ['🍞','Bread loaf'],['🥖','Baguette french bread bakery'],['🥐','Croissant pastry'],['🥯','Bagel'],['🫓','Flatbread tortilla'],
  ['🥨','Pretzel chips snack'],['🥞','Pancakes'],['🧇','Waffle'],['🧁','Muffin cupcake baking'],['🍩','Donut doughnut'],
  ['🥩','Steak beef pork meat'],['🍗','Chicken poultry drumstick'],['🥓','Bacon deli'],['🍖','Meat ham'],
  ['🌭','Hot dog sausage'],['🐟','Fish seafood'],['🍤','Shrimp seafood'],['🦐','Shrimp'],['🦀','Crab'],
  ['🥚','Egg whites eggs'],['🥛','Milk dairy cream creamer'],['🧀','Cheese cheddar parmesan feta'],['🧈','Butter'],
  ['🥣','Cereal oatmeal granola yogurt bowl'],['🍚','Rice grains'],['🍝','Pasta mac cheese lasagna spaghetti'],['🍜','Noodles ramen'],
  ['🥫','Canned food soup'],['🫘','Beans legumes'],['🫙','Jar sauce ketchup dressing jam preserves condiments oil syrup'],
  ['🧂','Salt pepper spices seasoning'],['🥜','Peanuts nuts'],['🍯','Honey syrup'],['🥪','Sandwich lunch'],
  ['🍔','Burger'],['🍟','Fries'],['🍕','Pizza'],['🌮','Taco'],['🌯','Burrito wrap'],['🥗','Salad'],
  ['🍿','Popcorn'],['🍪','Cookie snack'],['🍫','Chocolate protein bar candy'],['🍬','Candy fruit snacks'],['🍭','Lollipop'],
  ['🍮','Pudding dessert'],['🍦','Ice cream'],['🍨','Ice cream frozen dessert'],['🍰','Cake'],['🥧','Pie'],
  ['☕','Coffee'],['🍵','Tea'],['🧃','Juice drink box'],['🥤','Soda soft drink energy drink'],['🧋','Bubble tea drink'],
  ['🍺','Beer'],['🍷','Wine'],['💧','Water'],['🧊','Ice frozen'],['🍽️','Dinner meal plates'],
  ['🐄','Cow dairy beef'],['🐮','Cow face'],['🐷','Pig pork'],['🐔','Chicken'],['🐕','Dog pet'],['🐾','Pet food treats paws'],
  ['🐈','Cat pet'],['🦴','Dog bone chew'],['🍼','Baby bottle'],['🧴','Bottle squeeze shampoo conditioner lotion soap sauce'],
  ['🧼','Soap'],['🧽','Cleaning cleaner sponge detergent bleach dish soap'],['🧹','Broom cleaning'],['🪣','Bucket'],
  ['🧺','Laundry basket'],['🧻','Toilet paper paper towels'],['🪥','Toothbrush toothpaste oral care'],['🛍️','Bag shopping trash ziplock'],
  ['📦','Box storage household'],['🧷','Safety pin'],['💊','Medicine pills pharmacy pain medication'],['🩹','Bandage band aid first aid'],
  ['🩺','Medical health'],['🌡️','Thermometer fever'],['💉','Syringe medicine'],['🧤','Gloves'],['🧯','Fire extinguisher'],
  ['🔋','Battery batteries'],['💡','Light bulb'],['🔌','Electrical plug'],['🔧','Wrench tools hardware'],['🔨','Hammer'],
  ['🪛','Screwdriver'],['🪚','Saw'],['🪴','Plant garden'],['🌱','Seedling'],['🏠','Home supplies'],['🛒','Shopping cart'],
  ['⭐','Star favorite'],['❤️','Heart'],['😊','Smile happy'],['🎁','Gift'],['🎉','Celebration party']
];
function searchItemEmojis(query,extra=[]){
  const terms=String(query||'').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const options=new Map();
  for(const [emoji,label] of [...ITEM_EMOJI_CHOICES,...extra]){
    options.set(emoji,[options.get(emoji),label].filter(Boolean).join(' '));
  }
  return [...options].filter(([emoji,label])=>terms.every(term=>(emoji+' '+label.toLowerCase()).includes(term)));
}
