/**
 * Old proverbs, all long in the public domain: the plain texts that cryptograms hide. One per
 * line; letters, spaces and simple punctuation only.
 */
const PROVERBS = `
A stitch in time saves nine.
Many hands make light work.
Look before you leap.
Actions speak louder than words.
All that glitters is not gold.
An apple a day keeps the doctor away.
Better late than never.
Birds of a feather flock together.
Do not count your chickens before they hatch.
Every cloud has a silver lining.
Fortune favours the bold.
Haste makes waste.
Honesty is the best policy.
The early bird catches the worm.
Where there is a will, there is a way.
Rome was not built in a day.
Practice makes perfect.
Still waters run deep.
Too many cooks spoil the broth.
Two heads are better than one.
Necessity is the mother of invention.
The pen is mightier than the sword.
When in Rome, do as the Romans do.
A journey of a thousand miles begins with a single step.
A penny saved is a penny earned.
A rolling stone gathers no moss.
A watched pot never boils.
Absence makes the heart grow fonder.
An ounce of prevention is worth a pound of cure.
Beauty is in the eye of the beholder.
Do not put all your eggs in one basket.
Easy come, easy go.
Great oaks from little acorns grow.
He who laughs last laughs longest.
If at first you do not succeed, try, try again.
It is never too late to learn.
Make hay while the sun shines.
No news is good news.
Out of sight, out of mind.
Patience is a virtue.
Slow and steady wins the race.
The best things in life are free.
There is no place like home.
Time and tide wait for no one.
Waste not, want not.
You reap what you sow.
A friend in need is a friend indeed.
Barking dogs seldom bite.
Every dog has its day.
Knowledge is power.
Little strokes fell great oaks.
One good turn deserves another.
The squeaky wheel gets the grease.
Hope for the best, prepare for the worst.
All good things come to those who wait.
Strike while the iron is hot.
Laughter is the best medicine.
Variety is the spice of life.
Early to bed and early to rise makes you healthy, wealthy and wise.
Well begun is half done.
The proof of the pudding is in the eating.
Half a loaf is better than none.
A bird in the hand is worth two in the bush.
Do not cross the bridge till you come to it.
Every little helps.
Fine feathers make fine birds.
First come, first served.
Good things come in small packages.
Home is where the heart is.
If the shoe fits, wear it.
It is better to give than to receive.
Least said, soonest mended.
Let sleeping dogs lie.
Nothing ventured, nothing gained.
Old habits die hard.
One swallow does not make a summer.
Practise what you preach.
Silence is golden.
The grass is always greener on the other side of the fence.
There is no time like the present.
Tomorrow is another day.
Two wrongs do not make a right.
Where there is smoke, there is fire.
You cannot have your cake and eat it too.
A chain is only as strong as its weakest link.
A leopard cannot change its spots.
All roads lead to Rome.
April showers bring May flowers.
Better safe than sorry.
Do not bite the hand that feeds you.
Every rose has its thorn.
Experience is the best teacher.
Forewarned is forearmed.
Great minds think alike.
It never rains but it pours.
Measure twice, cut once.
Pride goes before a fall.
Seeing is believing.
The apple does not fall far from the tree.
The more the merrier.
There is safety in numbers.
Walls have ears.
What goes up must come down.
You can lead a horse to water, but you cannot make it drink.
Out of the frying pan into the fire.
Little by little, the bird builds its nest.
A good beginning makes a good ending.
Hunger is the best sauce.
Two is company, three is a crowd.
When the cat is away, the mice will play.
Do not look a gift horse in the mouth.
An empty vessel makes the most noise.
After a storm comes a calm.
All is well that ends well.
Constant dropping wears away the stone.
The longest day must have an end.
Make haste slowly.
Learn to walk before you run.
No one is an island.
Many a true word is spoken in jest.
A cheerful heart is good medicine.
Every path has its puddle.
Many drops make a flood.
The tallest tree was once a seed.
A smooth sea never made a skilled sailor.
He who plants a tree plants a hope.
Small rain lays great dust.
A light heart lives long.
Where the river is deepest, it makes the least noise.
Do not judge a book by its cover.
The night is darkest just before the dawn.
A good name is better than riches.
Even the longest journey ends at home.
Many roads lead to the same mountain top.
`;

/** Every proverb, as written. */
export const CRYPTOGRAM_PROVERBS: readonly string[] = PROVERBS.split('\n')
  .map((line) => line.trim())
  .filter((line) => line.length > 0);
