import { daysBetween } from "./dates";

export interface AthleteQuote {
  text: string;
  athlete: string;
  sport: string;
  /** Medals, titles, and records, for users curious about who said the quote. */
  highlights: string[];
  /** The athlete's Wikipedia article, for reading further. */
  moreInfoUrl: string;
}

/** Widely published lines from athletes, shown one per day above today's plan. */
export const ATHLETE_QUOTES: AthleteQuote[] = [
  {
    text: "I've failed over and over and over again in my life. And that is why I succeed.",
    athlete: "Michael Jordan",
    sport: "Basketball",
    highlights: [
      "6 NBA championships with the Chicago Bulls, and Finals MVP all 6 times",
      "5 regular-season MVP awards and 10 scoring titles",
      "2 Olympic gold medals (1984, 1992)",
      "Highest career scoring average in NBA regular-season history (30.1 points per game)",
    ],
    moreInfoUrl: "https://en.wikipedia.org/wiki/Michael_Jordan",
  },
  {
    text: "You miss 100% of the shots you don't take.",
    athlete: "Wayne Gretzky",
    sport: "Hockey",
    highlights: [
      "4 Stanley Cups with the Edmonton Oilers",
      "9 Hart Trophies as the NHL's most valuable player",
      "NHL career records for points (2,857) and assists (1,963)",
    ],
    moreInfoUrl: "https://en.wikipedia.org/wiki/Wayne_Gretzky",
  },
  {
    text: "Champions keep playing until they get it right.",
    athlete: "Billie Jean King",
    sport: "Tennis",
    highlights: [
      "39 Grand Slam titles: 12 singles, 16 women's doubles, 11 mixed doubles",
      "20 Wimbledon titles across singles and doubles",
      "Beat Bobby Riggs in the 1973 \"Battle of the Sexes\" and founded the Women's Tennis Association",
    ],
    moreInfoUrl: "https://en.wikipedia.org/wiki/Billie_Jean_King",
  },
  {
    text: "Don't count the days, make the days count.",
    athlete: "Muhammad Ali",
    sport: "Boxing",
    highlights: [
      "Olympic gold medal at the 1960 Rome Games",
      "First boxer to win the world heavyweight title three times",
      "Professional record of 56 wins and 5 losses",
    ],
    moreInfoUrl: "https://en.wikipedia.org/wiki/Muhammad_Ali",
  },
  {
    text: "Age is no barrier. It's a limitation you put on your mind.",
    athlete: "Jackie Joyner-Kersee",
    sport: "Track and field",
    highlights: [
      "3 Olympic gold medals and 6 Olympic medals in all, in the heptathlon and long jump",
      "Heptathlon world record of 7,291 points, set in 1988 and still standing",
    ],
    moreInfoUrl: "https://en.wikipedia.org/wiki/Jackie_Joyner-Kersee",
  },
  {
    text: "Set your goals high, and don't stop till you get there.",
    athlete: "Bo Jackson",
    sport: "Baseball and football",
    highlights: [
      "Won the 1985 Heisman Trophy as college football's best player",
      "First athlete named an All-Star in two major American sports: baseball and football",
      "MVP of the 1989 MLB All-Star Game",
    ],
    moreInfoUrl: "https://en.wikipedia.org/wiki/Bo_Jackson",
  },
  {
    text: "If you fail to prepare, you're prepared to fail.",
    athlete: "Mark Spitz",
    sport: "Swimming",
    highlights: [
      "7 gold medals at the 1972 Munich Olympics, every one in world-record time",
      "9 Olympic gold medals in all",
      "Held the record for most golds at a single Games for 36 years, until Michael Phelps in 2008",
    ],
    moreInfoUrl: "https://en.wikipedia.org/wiki/Mark_Spitz",
  },
  {
    text: "The more difficult the victory, the greater the happiness in winning.",
    athlete: "Pelé",
    sport: "Soccer",
    highlights: [
      "The only player to win 3 World Cups (1958, 1962, 1970)",
      "77 goals in 92 games for Brazil",
    ],
    moreInfoUrl: "https://en.wikipedia.org/wiki/Pel%C3%A9",
  },
  {
    text: "Everything negative — pressure, challenges — is all an opportunity for me to rise.",
    athlete: "Kobe Bryant",
    sport: "Basketball",
    highlights: [
      "5 NBA championships with the Los Angeles Lakers",
      "2 Olympic gold medals (2008, 2012) and the 2008 NBA MVP award",
      "Scored 81 points in one game in 2006, the second-most in NBA history",
    ],
    moreInfoUrl: "https://en.wikipedia.org/wiki/Kobe_Bryant",
  },
];

/** A fixed starting day, so the quote for a given date is the same on every device. */
const ROTATION_START = "2026-01-01";

/** The quote for a YYYY-MM-DD date; it changes each day and cycles through the whole list. */
export function quoteForDate(date: string): AthleteQuote {
  const count = ATHLETE_QUOTES.length;
  const index = ((daysBetween(ROTATION_START, date) % count) + count) % count;
  return ATHLETE_QUOTES[index];
}
