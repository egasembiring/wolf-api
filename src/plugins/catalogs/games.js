import { randomInt } from "node:crypto";
import { createHttpError } from "../shared/provider.js";

const choose = (items) => items[randomInt(items.length)];
const endpoint = (name, description, params, execute) => ({
  name,
  category: "games",
  description,
  method: ["GET", "POST"],
  params,
  execute
});

const truths = [
  "What hobby would you like to try this year?",
  "What small thing made you happy recently?",
  "Which skill would you like to learn next?",
  "What is your favorite way to spend a free afternoon?",
  "What is one kind thing someone did for you?",
  "Which place would you like to visit someday?"
];
const dares = [
  "Share a photo of something blue near you.",
  "Send a kind message to someone you appreciate.",
  "Describe your day using only three emojis.",
  "Say one thing you are grateful for today.",
  "Share the last song you enjoyed listening to.",
  "Use a cheerful greeting in your next message."
];
const words = ["garden", "planet", "sunrise", "lantern", "journey", "puzzle", "breeze", "comet"];
const riddles = [
  { question: "What has a face and two hands but no arms or legs?", answer: "A clock" },
  { question: "What gets wetter the more it dries?", answer: "A towel" },
  { question: "What has many keys but cannot open a lock?", answer: "A piano" },
  { question: "What can travel around the world while staying in one corner?", answer: "A stamp" },
  { question: "What has one eye but cannot see?", answer: "A needle" }
];
const trivia = [
  { question: "How many sides does a hexagon have?", answer: "Six" },
  { question: "Which planet is known for its prominent rings?", answer: "Saturn" },
  { question: "What is the largest ocean on Earth?", answer: "The Pacific Ocean" },
  { question: "How many hearts does an octopus have?", answer: "Three" },
  { question: "Which gas do plants absorb from the atmosphere?", answer: "Carbon dioxide" }
];
const capitals = [
  { country: "Indonesia", capital: "Jakarta" },
  { country: "Japan", capital: "Tokyo" },
  { country: "France", capital: "Paris" },
  { country: "Canada", capital: "Ottawa" },
  { country: "Kenya", capital: "Nairobi" },
  { country: "Brazil", capital: "Brasília" }
];
const emojiPuzzles = [
  { clue: "🌧️ + 🌈", answer: "Rainbow" },
  { clue: "🐝 + 🍯", answer: "Honey" },
  { clue: "🌙 + 💡", answer: "Moonlight" },
  { clue: "📚 + 🐛", answer: "Bookworm" },
  { clue: "⭐ + 🐟", answer: "Starfish" }
];
const morseCards = [
  { rank: "A", suit: "spades" }, { rank: "K", suit: "hearts" },
  { rank: "Q", suit: "diamonds" }, { rank: "J", suit: "clubs" },
  { rank: "10", suit: "spades" }, { rank: "9", suit: "hearts" }
];
const fortunes = [
  "A small step today can make tomorrow easier.",
  "A new idea may arrive when you take a quiet break.",
  "Patience will help turn a good plan into a great one.",
  "A kind word can brighten more than one day.",
  "Curiosity is a useful companion on your next adventure."
];
const compliments = [
  "You make thoughtful conversations better.",
  "Your curiosity is a strength.",
  "You bring a calm, positive energy.",
  "You have a knack for making people feel welcome.",
  "Your effort matters, even when progress is gradual."
];
const choices = ["heads", "tails"];
const eightBallAnswers = [
  "It looks promising.",
  "The timing may not be right yet.",
  "Consider asking again after you have more information.",
  "The signs point toward yes.",
  "A different approach could help."
];
const wouldYouRather = [
  ["Explore a rainforest", "Explore a coral reef"],
  ["Learn to play an instrument", "Learn a new language"],
  ["Travel by train", "Travel by ship"],
  ["Have a tiny library", "Have a tiny garden"],
  ["Watch the sunrise", "Watch the sunset"]
];
const oddOneOutSets = [
  { items: ["Mercury", "Venus", "Earth", "Sirius"], answer: "Sirius (a star)" },
  { items: ["Violin", "Cello", "Flute", "Viola"], answer: "Flute (a woodwind instrument)" },
  { items: ["Triangle", "Square", "Circle", "Pentagon"], answer: "Circle (no straight sides)" },
  { items: ["Oak", "Pine", "Maple", "Rose"], answer: "Rose (a flowering shrub)" }
];

export default [
  endpoint("coinflip", "Flip a fair coin.", {}, async () => ({ result: choose(choices) })),
  endpoint("dice", "Roll one or more dice with a configurable number of sides.", {
    sides: { type: "number", min: 2, max: 100 },
    count: { type: "number", min: 1, max: 10 }
  }, async (_req, _res, { input }) => {
    const sides = input.sides ?? 6;
    const count = input.count ?? 1;
    return { sides, rolls: Array.from({ length: count }, () => randomInt(1, sides + 1)) };
  }),
  endpoint("rock-paper-scissors", "Play a round of rock-paper-scissors against a random opponent.", {
    choice: { type: "string", required: true, enum: ["rock", "paper", "scissors"] }
  }, async (_req, _res, { input }) => {
    const opponent = choose(["rock", "paper", "scissors"]);
    const result = input.choice === opponent
      ? "draw"
      : (input.choice === "rock" && opponent === "scissors") ||
        (input.choice === "paper" && opponent === "rock") ||
        (input.choice === "scissors" && opponent === "paper")
        ? "win"
        : "lose";
    return { player: input.choice, opponent, result };
  }),
  endpoint("magic-8ball", "Get a light-hearted answer to a yes-or-no question.", {
    question: { type: "string", required: true }
  }, async (_req, _res, { input }) => ({
    question: input.question,
    answer: choose(eightBallAnswers),
    entertainment_only: true
  })),
  endpoint("pick", "Choose one item from a comma-separated list.", {
    items: { type: "string", required: true }
  }, async (_req, _res, { input }) => {
    const items = input.items.split(",").map((item) => item.trim()).filter(Boolean);
    if (items.length < 2 || items.length > 100) {
      throw createHttpError("Provide between 2 and 100 comma-separated items");
    }
    return { choice: choose(items), total_options: items.length };
  }),
  endpoint("math-quiz", "Generate a simple arithmetic question and answer.", {}, async () => {
    const left = randomInt(2, 21);
    const right = randomInt(2, 21);
    const operation = choose(["+", "-", "×"]);
    const answer = operation === "+" ? left + right : operation === "-" ? left - right : left * right;
    return { question: `${left} ${operation} ${right} = ?`, answer };
  }),
  endpoint("number-quiz", "Create a number-guessing round with a hidden target.", {
    min: { type: "number", min: 0, max: 1_000_000 },
    max: { type: "number", min: 1, max: 1_000_000 }
  }, async (_req, _res, { input }) => {
    const min = input.min ?? 1;
    const max = input.max ?? 100;
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || max <= min) {
      throw createHttpError("'max' must be a whole number greater than 'min'");
    }
    return { min, max, target: randomInt(min, max + 1), instruction: "Guess the hidden integer." };
  }),
  endpoint("word-scramble", "Create a word-scramble puzzle.", {}, async () => {
    const answer = choose(words);
    const scrambled = answer.split("");
    for (let index = scrambled.length - 1; index > 0; index--) {
      const swapIndex = randomInt(index + 1);
      [scrambled[index], scrambled[swapIndex]] = [scrambled[swapIndex], scrambled[index]];
    }
    return { puzzle: scrambled.join(""), answer };
  }),
  endpoint("word-guess", "Choose a simple word-guessing prompt and reveal its answer for bot-side game handling.", {}, async () => {
    const answer = choose(words);
    return { hint: `The word has ${answer.length} letters.`, answer, length: answer.length };
  }),
  endpoint("riddle", "Return an original, family-friendly riddle with its answer.", {}, async () => choose(riddles)),
  endpoint("trivia", "Return a short general-knowledge quiz question and answer.", {}, async () => choose(trivia)),
  endpoint("capital-quiz", "Return a country-capital quiz question and answer.", {}, async () => {
    const item = choose(capitals);
    return { question: `What is the capital of ${item.country}?`, answer: item.capital };
  }),
  endpoint("true-false", "Create a simple true-or-false science or geography question.", {}, async () => {
    const item = choose([
      { statement: "Earth orbits the Sun.", answer: true },
      { statement: "A triangle has four sides.", answer: false },
      { statement: "Water freezes at 0°C at standard pressure.", answer: true },
      { statement: "The Pacific Ocean is smaller than the Arctic Ocean.", answer: false }
    ]);
    return { ...item, answer: item.answer ? "True" : "False" };
  }),
  endpoint("would-you-rather", "Return a harmless would-you-rather prompt.", {}, async () => {
    const [option_a, option_b] = choose(wouldYouRather);
    return { option_a, option_b };
  }),
  endpoint("truth", "Return a light, optional truth prompt.", {}, async () => ({ prompt: choose(truths) })),
  endpoint("dare", "Return a safe, non-invasive dare prompt.", {}, async () => ({ prompt: choose(dares) })),
  endpoint("compliment", "Return a positive, general-purpose compliment.", {}, async () => ({ compliment: choose(compliments) })),
  endpoint("fortune", "Return an original, light-hearted fortune.", {}, async () => ({ fortune: choose(fortunes), entertainment_only: true })),
  endpoint("love-meter", "Generate a playful random compatibility score; it is not a real assessment.", {
    first: { type: "string", required: true },
    second: { type: "string", required: true }
  }, async (_req, _res, { input }) => ({
    pair: [input.first, input.second],
    score: randomInt(0, 101),
    entertainment_only: true
  })),
  endpoint("emoji-quiz", "Return an emoji clue and answer for a guessing game.", {}, async () => choose(emojiPuzzles)),
  endpoint("color-guess", "Generate a color guessing round with a hex answer.", {}, async () => {
    const hex = randomInt(0x1000000).toString(16).padStart(6, "0").toUpperCase();
    return { clue: `Guess the color represented by #${hex}.`, answer: `#${hex}` };
  }),
  endpoint("team-split", "Shuffle a list of names into balanced teams.", {
    names: { type: "string", required: true },
    teams: { type: "number", min: 2, max: 20 }
  }, async (_req, _res, { input }) => {
    const names = input.names.split(",").map((name) => name.trim()).filter(Boolean);
    const teamCount = input.teams ?? 2;
    if (names.length < teamCount || names.length > 100) {
      throw createHttpError("Provide at least one name per team and no more than 100 names");
    }
    for (let index = names.length - 1; index > 0; index--) {
      const swapIndex = randomInt(index + 1);
      [names[index], names[swapIndex]] = [names[swapIndex], names[index]];
    }
    const teams = Array.from({ length: teamCount }, () => []);
    names.forEach((name, index) => teams[index % teamCount].push(name));
    return { teams };
  }),
  endpoint("random-letter", "Pick a random English letter.", {}, async () => ({
    letter: String.fromCharCode(65 + randomInt(26))
  })),
  endpoint("playing-card", "Draw one card from a standard 52-card deck.", {}, async () => choose(morseCards)),
  endpoint("odd-one-out", "Return a simple odd-one-out puzzle and answer.", {}, async () => choose(oddOneOutSets))
];
