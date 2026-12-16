/**
 * Hangman's answer words, by category: everyday, family-friendly words written for this game.
 * Lowercase a to z only.
 */
export const HANGMAN_CATEGORIES = {
  animals: {
    name: 'Animals',
    words: 'zebra tiger otter camel horse sheep goat moose eagle robin parrot turtle rabbit monkey donkey beaver badger ferret giraffe hamster leopard lobster penguin dolphin gorilla buffalo cheetah raccoon squirrel elephant kangaroo antelope flamingo hedgehog tortoise crocodile butterfly chipmunk mole crab frog lion bear duck swan wolf seal hare lamb puppy kitten',
  },
  food: {
    name: 'Food and drink',
    words: 'bread toast pasta pizza salad sugar honey jelly bagel candy cocoa juice lemonade noodle muffin waffle pancake cookie biscuit cracker cheese butter yogurt omelet sandwich porridge pudding custard popcorn pretzel crumpet dumpling rice soup cake stew bean corn milk egg pie tea jam',
  },
  fruit: {
    name: 'Fruit and vegetables',
    words: 'apple mango lemon melon peach grape guava olive onion pepper carrot potato tomato radish turnip celery garlic cabbage spinach lettuce avocado apricot banana cherry orange papaya pumpkin coconut pineapple broccoli cucumber zucchini blueberry raspberry plum pear kiwi lime date fig leek kale yam',
  },
  nature: {
    name: 'Nature',
    words: 'river ocean beach cliff stone cloud storm field grass flower forest valley canyon desert island meadow pebble rainbow thunder volcano glacier lagoon prairie sunrise sunset waterfall mountain blossom seaweed hill lake pond tree leaf moss wave rock sand dune reef',
  },
  home: {
    name: 'Around the house',
    words: 'table chair couch shelf clock lamp mirror pillow blanket curtain carpet window ladder bucket basket kettle teapot saucer spoon plate bowl cupboard drawer doormat bathtub fridge toaster blender candle broom towel stairs garden fence roof door sofa rug',
  },
  sports: {
    name: 'Sports and games',
    words: 'tennis soccer hockey rugby boxing karate cricket golf chess darts bowling cycling rowing sailing surfing skating skiing archery fencing netball baseball football swimming running jogging hiking diving dominoes puzzle marble frisbee racket helmet goal team race medal relay',
  },
  music: {
    name: 'Music',
    words: 'piano drum flute guitar violin cello banjo harp tuba trumpet trombone clarinet bagpipe ukulele cymbal tambourine xylophone melody rhythm chorus anthem ballad concert singer band song tune note choir opera lyric tempo beat',
  },
  jobs: {
    name: 'Jobs',
    words: 'baker nurse doctor farmer pilot sailor tailor teacher dentist plumber painter builder actor author editor writer judge lawyer chef cook potter barber butcher grocer jeweller cashier engineer scientist gardener mechanic librarian architect firefighter carpenter postman',
  },
  travel: {
    name: 'Travel and transport',
    words: 'train plane ferry yacht canoe kayak truck lorry wagon tractor scooter bicycle rocket subway trolley airport station harbour ticket luggage suitcase passport compass journey voyage holiday map road bus taxi cab van car ship boat',
  },
  clothing: {
    name: 'Clothes',
    words: 'shirt skirt dress jacket sweater jumper scarf glove mitten sock shoe boot sandal slipper trousers shorts pyjamas apron belt cap hat hood coat vest tie cardigan raincoat overalls bracelet necklace',
  },
  science: {
    name: 'Science and space',
    words: 'atom magnet planet comet orbit galaxy meteor rocket laser prism lens gravity energy oxygen carbon fossil crystal battery circuit engine robot molecule telescope microscope experiment satellite moon star sun',
  },
  school: {
    name: 'At school',
    words: 'pencil eraser ruler crayon marker paper notebook lesson spelling reading history science maths library teacher student homework playground backpack chalk desk book class quiz test exam',
  },
} as const;

export type HangmanCategory = keyof typeof HANGMAN_CATEGORIES;

export const HANGMAN_CATEGORY_IDS = Object.keys(HANGMAN_CATEGORIES) as HangmanCategory[];

/** Every answer as [word, category], without duplicates (the first category listed keeps a word). */
export const HANGMAN_WORDS: ReadonlyArray<readonly [string, HangmanCategory]> = (() => {
  const seen = new Set<string>();
  const out: Array<readonly [string, HangmanCategory]> = [];
  for (const id of HANGMAN_CATEGORY_IDS) {
    for (const word of HANGMAN_CATEGORIES[id].words.split(/\s+/)) {
      if (!word || seen.has(word)) continue;
      seen.add(word);
      out.push([word, id] as const);
    }
  }
  return out;
})();
