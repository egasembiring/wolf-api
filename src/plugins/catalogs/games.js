import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { createHttpError, fetchJson } from "../shared/provider.js";

const choose = (items) => items[randomInt(items.length)];
const shuffle = (items) => {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapIndex = randomInt(index + 1);
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
};
const quizChoices = (answer, pool) => shuffle([
  answer,
  ...shuffle([...new Set(pool.filter((item) => item !== answer))]).slice(0, 3)
]);
const endpoint = (name, description, params, execute) => ({
  name,
  category: "games",
  description,
  method: ["GET", "POST"],
  params,
  execute
});
const werewolfGames = new Map();
const WEREWOLF_TTL_MS = 2 * 60 * 60 * 1000;
const WEREWOLF_MAX_GAMES = 1000;
const classicGames = new Map();
const CLASSIC_GAME_TTL_MS = 2 * 60 * 60 * 1000;
const CLASSIC_GAME_MAX = 1000;
const hangmanWords = [
  "lantern", "journey", "puzzle", "planet", "garden", "breeze",
  "comet", "harbor", "candle", "forest", "orange", "rocket",
  "window", "silver", "bridge", "camera", "coffee", "dragon"
];
const ticTacToeWins = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
];
const tokenDigest = (token) => createHash("sha256").update(token).digest();
const tokenMatches = (token, digest) => {
  if (typeof token !== "string" || token.length < 32) return false;
  return timingSafeEqual(tokenDigest(token), digest);
};
const findGame = (gameId) => {
  const now = Date.now();
  for (const [id, game] of werewolfGames) {
    if (now - game.updatedAt > WEREWOLF_TTL_MS) werewolfGames.delete(id);
  }
  const game = werewolfGames.get(gameId);
  if (!game) throw createHttpError("Werewolf game was not found or has expired", 404);
  game.updatedAt = now;
  return game;
};
const findPlayer = (game, name) =>
  game.players.find((player) => player.name.toLocaleLowerCase() === name.toLocaleLowerCase());
const playerForToken = (game, token) => game.players.find((player) => tokenMatches(token, player.tokenDigest));
const requirePlayer = (game, token) => {
  const player = playerForToken(game, token);
  if (!player) throw createHttpError("A valid player token is required", 401);
  return player;
};
const requireModerator = (game, token) => {
  if (!tokenMatches(token, game.moderatorDigest)) {
    throw createHttpError("A valid moderator token is required", 401);
  }
};
const werewolfState = (game) => ({
  game_id: game.id,
  phase: game.phase,
  day: game.day,
  winner: game.winner,
  players: game.players.map(({ name, alive }) => ({ name, alive })),
  events: [...game.events]
});
const checkWerewolfWinner = (game) => {
  const living = game.players.filter((player) => player.alive);
  const wolves = living.filter((player) => player.role === "werewolf").length;
  const villagers = living.length - wolves;
  if (wolves === 0) return "villagers";
  if (wolves >= villagers) return "werewolves";
  return null;
};
const addWerewolfEvent = (game, event) => {
  game.events.push(event);
  if (game.events.length > 25) game.events.shift();
};
const werewolfEndpoint = (name, description, params, execute) => ({
  ...endpoint(name, description, params, execute),
  method: ["POST"],
  timeout: 10_000
});
const postGameEndpoint = (name, description, params, execute) => ({
  ...endpoint(name, description, params, execute),
  method: ["POST"],
  timeout: 10_000
});
const pruneClassicGames = () => {
  const now = Date.now();
  for (const [id, game] of classicGames) {
    if (now - game.updatedAt > CLASSIC_GAME_TTL_MS) classicGames.delete(id);
  }
};
const saveClassicGame = (game) => {
  pruneClassicGames();
  if (classicGames.size >= CLASSIC_GAME_MAX) {
    const oldest = [...classicGames.entries()].sort((a, b) => a[1].updatedAt - b[1].updatedAt)[0];
    if (oldest) classicGames.delete(oldest[0]);
  }
  classicGames.set(game.id, game);
};
const findClassicGame = (gameId) => {
  pruneClassicGames();
  const game = classicGames.get(gameId);
  if (!game) throw createHttpError("Game was not found or has expired", 404);
  return game;
};
const requireClassicPlayer = (game, token) => {
  const index = game.players.findIndex((player) => tokenMatches(token, player.tokenDigest));
  if (index < 0) throw createHttpError("A valid player token is required", 401);
  game.updatedAt = Date.now();
  return index;
};
const ticTacToeState = (game) => ({
  game_id: game.id,
  board: [...game.board],
  players: game.players.map(({ name, mark }) => ({ name, mark })),
  next: game.status === "active" ? game.players[game.turn].name : null,
  status: game.status,
  winner: game.winner
});
const hangmanState = (game) => ({
  game_id: game.id,
  masked_word: [...game.answer].map((letter) => game.guesses.has(letter) ? letter : "_").join(" "),
  guessed_letters: [...game.guesses].sort(),
  wrong_guesses: game.wrongGuesses,
  attempts_remaining: game.maxWrong - game.wrongGuesses.length,
  status: game.status,
  ...(game.status === "active" ? {} : { answer: game.answer })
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
const flagQuestions = [
  { country: "Indonesia", flag: "🇮🇩" }, { country: "Japan", flag: "🇯🇵" },
  { country: "South Korea", flag: "🇰🇷" }, { country: "India", flag: "🇮🇳" },
  { country: "Egypt", flag: "🇪🇬" }, { country: "Brazil", flag: "🇧🇷" },
  { country: "Canada", flag: "🇨🇦" }, { country: "Kenya", flag: "🇰🇪" },
  { country: "France", flag: "🇫🇷" }, { country: "Australia", flag: "🇦🇺" },
  { country: "Turkey", flag: "🇹🇷" }, { country: "Mexico", flag: "🇲🇽" },
  { country: "Nigeria", flag: "🇳🇬" }, { country: "Thailand", flag: "🇹🇭" }
];
const elements = [
  { name: "Hydrogen", symbol: "H" }, { name: "Oxygen", symbol: "O" },
  { name: "Carbon", symbol: "C" }, { name: "Iron", symbol: "Fe" },
  { name: "Gold", symbol: "Au" }, { name: "Silver", symbol: "Ag" },
  { name: "Sodium", symbol: "Na" }, { name: "Potassium", symbol: "K" },
  { name: "Copper", symbol: "Cu" }, { name: "Helium", symbol: "He" },
  { name: "Mercury", symbol: "Hg" }, { name: "Calcium", symbol: "Ca" },
  { name: "Nitrogen", symbol: "N" }, { name: "Chlorine", symbol: "Cl" }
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
  endpoint("flag-quiz", "Create a multiple-choice country flag quiz.", {}, async () => {
    const item = choose(flagQuestions);
    return {
      question: "Which country does this flag represent?",
      flag: item.flag,
      choices: quizChoices(item.country, flagQuestions.map(({ country }) => country)),
      answer: item.country
    };
  }),
  endpoint("chemistry-quiz", "Create a multiple-choice periodic-table symbol quiz.", {}, async () => {
    const item = choose(elements);
    return {
      question: `Which element has the chemical symbol ${item.symbol}?`,
      choices: quizChoices(item.name, elements.map(({ name }) => name)),
      answer: item.name
    };
  }),
  endpoint("image-quiz", "Create a multiple-choice image guessing game using freely licensed Wikimedia Commons files.", {
    query: { type: "string", required: true }
  }, async (_req, _res, { input, signal }) => {
    const query = input.query.trim();
    if (!query || query.length > 100) throw createHttpError("Query must be 1 to 100 characters");
    const url = new URL("https://commons.wikimedia.org/w/api.php");
    for (const [key, value] of Object.entries({
      action: "query",
      generator: "search",
      gsrsearch: query,
      gsrnamespace: 6,
      gsrlimit: 20,
      prop: "imageinfo",
      iiprop: "url|extmetadata",
      iiurlwidth: 640,
      format: "json",
      origin: "*"
    })) url.searchParams.set(key, String(value));

    const data = await fetchJson(url, {
      signal,
      headers: { "User-Agent": "WolfAPI/2.0 (Wikimedia Commons image quiz)" },
      source: "Wikimedia Commons"
    });
    const images = Object.values(data.query?.pages ?? {}).map((page) => {
      const imageInfo = page.imageinfo?.[0];
      const title = page.title?.replace(/^File:/i, "").replace(/\.[^.]+$/, "").trim();
      const imageUrl = imageInfo?.thumburl ?? imageInfo?.url;
      let parsedUrl;
      let sourceUrl;
      try {
        parsedUrl = new URL(imageUrl);
        sourceUrl = new URL(imageInfo?.descriptionurl);
      } catch {
        return null;
      }
      const license = imageInfo?.extmetadata?.LicenseShortName?.value?.replace(/<[^>]*>/g, "").trim();
      if (
        !title ||
        !license ||
        parsedUrl.protocol !== "https:" ||
        !["upload.wikimedia.org", "commons.wikimedia.org"].includes(parsedUrl.hostname) ||
        sourceUrl.protocol !== "https:" ||
        sourceUrl.hostname !== "commons.wikimedia.org"
      ) return null;
      return {
        title,
        image_url: parsedUrl.toString(),
        source_url: sourceUrl.toString(),
        license,
        attribution: imageInfo.extmetadata?.Artist?.value?.replace(/<[^>]*>/g, "").trim() || null
      };
    }).filter(Boolean);
    const distinctImages = [...new Map(images.map((image) => [image.title.toLocaleLowerCase(), image])).values()];
    if (distinctImages.length < 4) {
      throw createHttpError("Not enough freely licensed image results were found", 404);
    }

    const [image, ...distractors] = shuffle(distinctImages).slice(0, 4);
    return {
      question: "Which title matches this image?",
      query,
      image_url: image.image_url,
      choices: shuffle([image.title, ...distractors.map(({ title }) => title)]),
      answer: image.title,
      license: image.license,
      attribution: image.attribution,
      source_url: image.source_url,
      source: "Wikimedia Commons"
    };
  }),
  endpoint("song-quiz", "Create a music guessing round with an official Apple Music preview URL.", {
    query: { type: "string", required: true }
  }, async (_req, _res, { input, signal }) => {
    const query = input.query.trim();
    if (!query || query.length > 100) throw createHttpError("Query must be 1 to 100 characters");
    const url = new URL("https://itunes.apple.com/search");
    url.searchParams.set("term", query);
    url.searchParams.set("entity", "song");
    url.searchParams.set("limit", "25");
    const data = await fetchJson(url, { signal, source: "Apple iTunes" });
    if (!Array.isArray(data.results)) throw createHttpError("Apple iTunes returned invalid search results", 502);
    const tracks = data.results.filter((track) => {
      if (!track.trackName || !track.artistName || typeof track.previewUrl !== "string") return false;
      try {
        const preview = new URL(track.previewUrl);
        return preview.protocol === "https:" && preview.hostname === "audio-ssl.itunes.apple.com";
      } catch {
        return false;
      }
    });
    if (tracks.length < 2) throw createHttpError("No matching tracks with previews were found", 404);

    const track = choose(tracks);
    const choices = quizChoices(track.trackName, tracks.map(({ trackName }) => trackName));
    if (choices.length < 2) throw createHttpError("Not enough distinct tracks were found", 404);
    return {
      question: "Play the preview and guess the track title.",
      preview_url: track.previewUrl,
      choices,
      answer: { title: track.trackName, artist: track.artistName },
      source: "Apple iTunes"
    };
  }),
  postGameEndpoint("tic-tac-toe-create", "Start a two-player tic-tac-toe match and issue private player tokens.", {
    player1: { type: "string", required: true },
    player2: { type: "string", required: true }
  }, async (_req, _res, { input }) => {
    const names = [input.player1.trim(), input.player2.trim()];
    if (names.some((name) => !name || [...name].length > 32)) {
      throw createHttpError("Player names must be 1 to 32 characters long");
    }
    if (names[0].toLocaleLowerCase() === names[1].toLocaleLowerCase()) {
      throw createHttpError("Players must have different names");
    }

    const assignments = names.map((name, index) => {
      const token = randomBytes(32).toString("base64url");
      return {
        player: { name, mark: index === 0 ? "X" : "O", tokenDigest: tokenDigest(token) },
        assignment: { name, mark: index === 0 ? "X" : "O", player_token: token }
      };
    });
    const game = {
      id: randomBytes(16).toString("base64url"),
      players: assignments.map(({ player }) => player),
      board: Array(9).fill(null),
      turn: 0,
      moves: 0,
      status: "active",
      winner: null,
      updatedAt: Date.now()
    };
    saveClassicGame(game);
    return {
      game_id: game.id,
      assignments: assignments.map(({ assignment }) => assignment),
      state: ticTacToeState(game)
    };
  }),
  postGameEndpoint("tic-tac-toe-move", "Submit a validated move using a player's private token.", {
    game_id: { type: "string", required: true },
    token: { type: "string", required: true },
    position: { type: "number", required: true, min: 0, max: 8 }
  }, async (_req, _res, { input }) => {
    const game = findClassicGame(input.game_id);
    const playerIndex = requireClassicPlayer(game, input.token);
    if (game.status !== "active") throw createHttpError("This match has already ended", 409);
    if (playerIndex !== game.turn) throw createHttpError("Wait for your turn", 409);
    if (!Number.isSafeInteger(input.position)) throw createHttpError("Position must be an integer from 0 to 8");
    if (game.board[input.position] !== null) throw createHttpError("That board position is already occupied", 409);

    game.board[input.position] = game.players[playerIndex].mark;
    game.moves += 1;
    const hasWon = ticTacToeWins.some((line) => line.every((position) =>
      game.board[position] === game.players[playerIndex].mark
    ));
    if (hasWon) {
      game.status = "won";
      game.winner = game.players[playerIndex].name;
    } else if (game.moves === 9) {
      game.status = "draw";
    } else {
      game.turn = 1 - game.turn;
    }
    return { accepted: true, state: ticTacToeState(game) };
  }),
  postGameEndpoint("tic-tac-toe-state", "Read a match board after authenticating as either player.", {
    game_id: { type: "string", required: true },
    token: { type: "string", required: true }
  }, async (_req, _res, { input }) => {
    const game = findClassicGame(input.game_id);
    requireClassicPlayer(game, input.token);
    return ticTacToeState(game);
  }),
  postGameEndpoint("hangman-create", "Start a Hangman round with a random word and private player token.", {}, async () => {
    const token = randomBytes(32).toString("base64url");
    const game = {
      id: randomBytes(16).toString("base64url"),
      players: [{ tokenDigest: tokenDigest(token) }],
      answer: choose(hangmanWords),
      guesses: new Set(),
      wrongGuesses: [],
      maxWrong: 6,
      status: "active",
      updatedAt: Date.now()
    };
    saveClassicGame(game);
    return {
      game_id: game.id,
      player_token: token,
      max_wrong_guesses: game.maxWrong,
      state: hangmanState(game)
    };
  }),
  postGameEndpoint("hangman-guess", "Submit one letter to a private-token Hangman round.", {
    game_id: { type: "string", required: true },
    token: { type: "string", required: true },
    letter: { type: "string", required: true }
  }, async (_req, _res, { input }) => {
    const game = findClassicGame(input.game_id);
    requireClassicPlayer(game, input.token);
    if (game.status !== "active") throw createHttpError("This round has already ended", 409);
    const letter = input.letter.toLowerCase();
    if (!/^[a-z]$/.test(letter)) throw createHttpError("Guess exactly one letter from A to Z");
    if (game.guesses.has(letter)) throw createHttpError("That letter was already guessed", 409);

    game.guesses.add(letter);
    if (game.answer.includes(letter)) {
      if ([...game.answer].every((character) => game.guesses.has(character))) game.status = "won";
    } else {
      game.wrongGuesses.push(letter);
      if (game.wrongGuesses.length >= game.maxWrong) game.status = "lost";
    }
    return { accepted: true, state: hangmanState(game) };
  }),
  postGameEndpoint("hangman-state", "Read a Hangman round without revealing its answer before the game ends.", {
    game_id: { type: "string", required: true },
    token: { type: "string", required: true }
  }, async (_req, _res, { input }) => {
    const game = findClassicGame(input.game_id);
    requireClassicPlayer(game, input.token);
    return hangmanState(game);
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
  endpoint("odd-one-out", "Return a simple odd-one-out puzzle and answer.", {}, async () => choose(oddOneOutSets)),
  werewolfEndpoint("werewolf-create", "Create a private-token Werewolf game and return role assignments for the bot to DM privately.", {
    players: { type: "string", required: true },
    wolves: { type: "number", min: 1, max: 17 }
  }, async (_req, _res, { input }) => {
    if (input.players.length > 1200) throw createHttpError("Player list must be 1200 characters or fewer");
    const names = input.players.split(",").map((name) => name.trim());
    if (names.length < 6 || names.length > 20 || names.some((name) => !name || [...name].length > 32)) {
      throw createHttpError("Provide 6 to 20 player names, each 1 to 32 characters long");
    }
    if (new Set(names.map((name) => name.toLocaleLowerCase())).size !== names.length) {
      throw createHttpError("Player names must be unique");
    }

    const wolfCount = input.wolves ?? Math.max(1, Math.floor(names.length / 6));
    if (!Number.isSafeInteger(wolfCount) || wolfCount < 1 || wolfCount > names.length - 2) {
      throw createHttpError("Wolf count must leave at least two non-wolf players");
    }

    const roles = [
      ...Array.from({ length: wolfCount }, () => "werewolf"),
      "seer",
      "doctor",
      ...Array.from({ length: names.length - wolfCount - 2 }, () => "villager")
    ];
    for (let index = roles.length - 1; index > 0; index--) {
      const swapIndex = randomInt(index + 1);
      [roles[index], roles[swapIndex]] = [roles[swapIndex], roles[index]];
    }

    const assignments = names.map((name, index) => {
      const token = randomBytes(32).toString("base64url");
      return {
        player: { name, role: roles[index], tokenDigest: tokenDigest(token), alive: true },
        assignment: { name, role: roles[index], player_token: token }
      };
    });
    const moderatorToken = randomBytes(32).toString("base64url");
    const game = {
      id: randomBytes(16).toString("base64url"),
      moderatorDigest: tokenDigest(moderatorToken),
      players: assignments.map(({ player }) => player),
      phase: "night",
      day: 1,
      winner: null,
      nightActions: new Map(),
      votes: new Map(),
      events: [],
      updatedAt: Date.now()
    };

    if (werewolfGames.size >= WEREWOLF_MAX_GAMES) {
      const oldest = [...werewolfGames.entries()].sort((a, b) => a[1].updatedAt - b[1].updatedAt)[0];
      if (oldest) werewolfGames.delete(oldest[0]);
    }
    werewolfGames.set(game.id, game);
    return {
      game_id: game.id,
      moderator_token: moderatorToken,
      phase: game.phase,
      day: game.day,
      assignments: assignments.map(({ assignment }) => assignment),
      state: werewolfState(game)
    };
  }),
  werewolfEndpoint("werewolf-action", "Submit a Werewolf night action using the player's private token.", {
    game_id: { type: "string", required: true },
    token: { type: "string", required: true },
    action: { type: "string", required: true, enum: ["kill", "protect", "inspect", "skip"] },
    target: { type: "string" }
  }, async (_req, _res, { input }) => {
    const game = findGame(input.game_id);
    if (game.phase !== "night") throw createHttpError("Night actions are only accepted during the night phase", 409);
    const player = requirePlayer(game, input.token);
    if (!player.alive) throw createHttpError("Eliminated players cannot submit actions", 409);
    if (input.action === "skip") {
      if (!["werewolf", "seer", "doctor"].includes(player.role)) {
        throw createHttpError("This role has no night action to skip", 403);
      }
      game.nightActions.set(player.name, { action: "skip" });
      return { accepted: true, action: "skip" };
    }

    const requiredAction = {
      werewolf: "kill",
      doctor: "protect",
      seer: "inspect"
    }[player.role];
    if (input.action !== requiredAction) {
      throw createHttpError(`Role '${player.role}' cannot use action '${input.action}'`, 403);
    }

    const target = findPlayer(game, input.target || "");
    if (!target || !target.alive) throw createHttpError("Target must be a living player in this game");
    if (target.name === player.name && player.role === "seer") {
      throw createHttpError("The seer cannot inspect themself");
    }
    if (player.role === "werewolf" && target.role === "werewolf") {
      throw createHttpError("Werewolves cannot target another werewolf");
    }

    game.nightActions.set(player.name, { action: input.action, target: target.name });
    if (player.role === "seer") {
      return {
        accepted: true,
        investigation: {
          target: target.name,
          result: target.role === "werewolf" ? "werewolf" : "not-werewolf"
        }
      };
    }
    return { accepted: true, action: input.action, target: target.name };
  }),
  werewolfEndpoint("werewolf-vote", "Submit or update a living player's daytime elimination vote.", {
    game_id: { type: "string", required: true },
    token: { type: "string", required: true },
    target: { type: "string", required: true }
  }, async (_req, _res, { input }) => {
    const game = findGame(input.game_id);
    if (game.phase !== "day") throw createHttpError("Votes are only accepted during the day phase", 409);
    const player = requirePlayer(game, input.token);
    if (!player.alive) throw createHttpError("Eliminated players cannot vote", 409);
    if (input.target.toLocaleLowerCase() === "abstain") {
      game.votes.set(player.name, null);
      return { accepted: true, vote: "abstain" };
    }
    const target = findPlayer(game, input.target);
    if (!target || !target.alive) throw createHttpError("Vote target must be a living player in this game");
    game.votes.set(player.name, target.name);
    return { accepted: true, vote: target.name };
  }),
  werewolfEndpoint("werewolf-advance", "Advance the Werewolf phase as the moderator and resolve night actions or votes.", {
    game_id: { type: "string", required: true },
    token: { type: "string", required: true },
    force: { type: "boolean" }
  }, async (_req, _res, { input }) => {
    const game = findGame(input.game_id);
    requireModerator(game, input.token);
    if (game.phase === "ended") throw createHttpError("This game has already ended", 409);
    const force = input.force ?? false;

    if (game.phase === "night") {
      const requiredPlayers = game.players.filter((player) =>
        player.alive && ["werewolf", "seer", "doctor"].includes(player.role)
      );
      const missing = requiredPlayers.filter((player) => !game.nightActions.has(player.name));
      if (!force && missing.length > 0) {
        throw createHttpError(`${missing.length} night action(s) are still pending`, 409);
      }

      const killCounts = new Map();
      for (const player of game.players.filter((item) => item.alive && item.role === "werewolf")) {
        const action = game.nightActions.get(player.name);
        if (action?.action === "kill") {
          killCounts.set(action.target, (killCounts.get(action.target) ?? 0) + 1);
        }
      }
      const highestVoteCount = Math.max(0, ...killCounts.values());
      const targets = [...killCounts].filter(([, count]) => count === highestVoteCount);
      const selectedTarget = highestVoteCount > 0 && targets.length === 1 ? targets[0][0] : null;
      const protectedPlayer = game.players.find((player) =>
        player.alive &&
        player.role === "doctor" &&
        game.nightActions.get(player.name)?.action === "protect"
      );
      let eliminated = null;
      if (selectedTarget && selectedTarget !== protectedPlayer?.name) {
        const victim = findPlayer(game, selectedTarget);
        if (victim?.alive) {
          victim.alive = false;
          eliminated = victim.name;
        }
      }
      game.nightActions.clear();
      addWerewolfEvent(game, { phase: "night", eliminated });
      game.winner = checkWerewolfWinner(game);
      game.phase = game.winner ? "ended" : "day";
      return werewolfState(game);
    }

    const livingPlayers = game.players.filter((player) => player.alive);
    const missingVotes = livingPlayers.filter((player) => !game.votes.has(player.name));
    if (!force && missingVotes.length > 0) {
      throw createHttpError(`${missingVotes.length} vote(s) are still pending`, 409);
    }
    const voteCounts = new Map();
    for (const target of game.votes.values()) {
      if (target) voteCounts.set(target, (voteCounts.get(target) ?? 0) + 1);
    }
    const highestVoteCount = Math.max(0, ...voteCounts.values());
    const targets = [...voteCounts].filter(([, count]) => count === highestVoteCount);
    const selectedTarget = highestVoteCount > 0 && targets.length === 1 ? targets[0][0] : null;
    let eliminated = null;
    if (selectedTarget) {
      const victim = findPlayer(game, selectedTarget);
      if (victim?.alive) {
        victim.alive = false;
        eliminated = victim.name;
      }
    }
    game.votes.clear();
    addWerewolfEvent(game, { phase: "day", eliminated });
    game.winner = checkWerewolfWinner(game);
    game.phase = game.winner ? "ended" : "night";
    if (!game.winner) game.day++;
    return werewolfState(game);
  }),
  werewolfEndpoint("werewolf-state", "Read public Werewolf game state without exposing secret roles.", {
    game_id: { type: "string", required: true },
    token: { type: "string", required: true }
  }, async (_req, _res, { input }) => {
    const game = findGame(input.game_id);
    if (!tokenMatches(input.token, game.moderatorDigest) && !playerForToken(game, input.token)) {
      throw createHttpError("A valid game token is required", 401);
    }
    return werewolfState(game);
  }),
  werewolfEndpoint("werewolf-role", "Read the caller's own private Werewolf role.", {
    game_id: { type: "string", required: true },
    token: { type: "string", required: true }
  }, async (_req, _res, { input }) => {
    const game = findGame(input.game_id);
    const player = requirePlayer(game, input.token);
    return {
      player: player.name,
      role: player.role,
      team: player.role === "werewolf" ? "werewolves" : "villagers",
      wolf_teammates: player.role === "werewolf"
        ? game.players.filter((item) => item.role === "werewolf" && item.name !== player.name).map((item) => item.name)
        : []
    };
  }),
  werewolfEndpoint("werewolf-end", "End a Werewolf game early using the moderator token.", {
    game_id: { type: "string", required: true },
    token: { type: "string", required: true }
  }, async (_req, _res, { input }) => {
    const game = findGame(input.game_id);
    requireModerator(game, input.token);
    game.phase = "ended";
    game.winner = null;
    addWerewolfEvent(game, { phase: "ended", reason: "moderator" });
    return werewolfState(game);
  })
];
