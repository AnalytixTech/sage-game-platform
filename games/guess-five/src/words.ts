/**
 * Answer words for Guess Five, written for this game: common, family-friendly five-letter words.
 * The everyday list feeds Easy, the trickier one (rarer words, doubled letters) feeds Hard, and
 * Medium draws from both. Any five-letter word in the word list may be guessed.
 */

const split = (lines: string[]) => lines.join(' ').split(' ');

/** Everyday words. */
export const GUESS_FIVE_EASY_WORDS: readonly string[] = split([
  'about above actor admit adopt adult after again agree ahead alarm album alert alike alive allow',
  'alone along angle angry apple apply apron arena argue arise arrow aside avoid awake award aware',
  'basic beach beard beast begin being below bench berry birth black blade blame blank blast blend',
  'bless blind block bloom board bonus boost booth brain brand brave bread break brick bride brief',
  'bring broad brown brush build bunch burst buyer cabin cable camel candy canoe cargo carry catch',
  'cause chain chair chalk charm chart chase cheap check cheek cheer chess chest chief child chill',
  'choir claim class clean clear clerk click cliff climb clock close cloth cloud clown coach coast',
  'color comet couch count court cover crack craft crane crash crawl cream crisp crowd crown crumb',
  'curve cycle daily dance delay depth diary ditch dough draft drain drama dream dress drift drink',
  'drive eager eagle early earth eight elbow empty enjoy enter equal error event every exact extra',
  'fable faith false fancy feast fence fever field fifth fifty final flame flash fleet float flock',
  'flood floor flour fluid focus force forty found frame fresh front frost fruit funny giant given',
  'glass globe glove goose grace grade grain grand grape graph grass great green greet group guard',
  'guess guest guide habit happy heart heavy hello hobby honey horse hotel house human humor hurry',
  'ideal image index inner input issue jelly jewel joint judge juice kayak knife knock label large',
  'laser later laugh layer learn lemon level light limit linen lodge lucky lunch magic major maple',
  'march match mayor medal metal meter minor model money month motor mouse mouth movie music nerve',
  'never night noble noise north novel nurse ocean offer often olive onion opera orbit order other',
  'otter outer owner paint panda panel paper party pasta patch peace peach pearl pedal penny phone',
  'photo piano piece pilot pinch pizza place plain plane plant plate point polar porch pouch power',
  'press price pride prize proof proud puppy queen quick quiet quilt radio raise range rapid reach',
  'ready relax reply rider ridge right river roast robin robot rocky round route royal ruler salad',
  'sauce scale scarf scene scout serve seven shade shape share shark sharp sheep shelf shell shine',
  'shirt shore short shout sight skate skill slice slide smart smile snack snake solar solid sound',
  'south space spare spark speak speed spell spend spice spoon sport spray squad stack staff stage',
  'stair stamp stand start state steam steel stick stone stool storm story stove straw study sugar',
  'sunny super swing table taste teach thank theme thick thing think third three throw thumb tiger',
  'toast today tooth topic torch total touch tower track trade trail train treat trend trial tribe',
  'trick truck trust truth tulip twice uncle under unity upper usual valid value video visit vital',
  'voice wagon watch water whale wheat wheel while white whole world worry write young youth zebra',
]);

/** Trickier words: less common, or with doubled letters. */
export const GUESS_FIVE_HARD_WORDS: readonly string[] = split([
  'abbey adorn affix agile aisle algae amber ample anvil aroma attic awoke bayou bevel bliss blurb',
  'bongo brawn briar brine broth buggy bulky bushy cacao cadet caper cello chime chirp cider civil',
  'cocoa comma coral covet crimp crypt cubic cumin dandy decoy dingo ditty dowdy dwarf eerie elfin',
  'embed epoch erupt ethic evoke fauna feign femur fiery fizzy fjord flail flair flank flint flora',
  'flume folly forge foyer frond fudge fungi furry fuzzy gauge gawky gecko geese gizmo gloom glyph',
  'gnome gourd gravy grove gruff guava guppy gusto haiku hasty hazel heron hippo hoist humid husky',
  'hyena icing igloo inlet irony ivory jazzy jiffy jolly joust jumpy kebab khaki kiosk kitty knack',
  'knelt koala krill lanky latch lilac llama lofty lunar lyric mambo mango manor marsh mauve mirth',
  'mocha mogul moose mossy motto mound murky myrrh naive nanny nerdy nifty nomad notch nudge nylon',
  'oaken oasis ochre oddly onset optic outdo oxide ozone paddy pansy parka pecan perch pesky petal',
  'piggy pique pixel plaid plaza plume plumb poppy prawn primp prism prong proxy psalm pulpy pupil',
  'quail qualm quart quash quirk quota radar raven rebus regal relic remix rhino rhyme rivet roomy',
  'rouge rumba rusty saucy savvy scamp scone scuba sedan sepia shrug siege sieve skimp skunk slosh',
  'sloth smock snoop snowy soggy sonic spiel spiky spoof spree squid stash stoic stomp sumac swamp',
  'swirl tabby taffy talon tango tapir tardy tawny tease tempo tepid thyme tiara titan topaz totem',
  'trout tuber tulle tunic twang twirl udder umbra unzip usher vapor vault vigor vinyl viola vivid',
  'vouch waltz weave wedge whiff whisk wince wispy witty woken wordy wrath wreck wrist yacht yearn',
  'yeast yodel yummy zesty zippy',
]);
