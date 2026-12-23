import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { after, before, test } from "node:test";
import { loadAllPlugins, plugins, resolvePluginRoute } from "../src/function.js";

process.env.RATE_LIMIT_MAX_REQUESTS ??= "500";
const { default: app } = await import("../src/app.js");

let server;
let baseUrl;

before(async () => {
  await loadAllPlugins();
  server = app.listen(0);
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  plugins.delete("/test/signal");
  plugins.delete("/test/timeout");
  plugins.delete("/test/error");
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("legacy and catalog plugin routes are loaded and still execute", async () => {
  assert.equal(plugins.size, 258);
  assert.ok(await resolvePluginRoute("downloader", "capcut"));
  assert.ok(await resolvePluginRoute("downloader", "tiktok"));
  assert.ok(await resolvePluginRoute("downloader", "youtube-audio"));
  assert.ok(await resolvePluginRoute("maker", "brat"));
  assert.ok(await resolvePluginRoute("maker", "sticker-text-svg"));
  assert.ok(await resolvePluginRoute("maker", "meme-card"));
  assert.ok(await resolvePluginRoute("maker", "text-effect"));
  assert.ok(await resolvePluginRoute("tools", "shorturl"));
  assert.ok(await resolvePluginRoute("anime", "waifu"));
  assert.ok(await resolvePluginRoute("anime", "hug"));
  assert.ok(await resolvePluginRoute("games", "coinflip"));
  assert.ok(await resolvePluginRoute("games", "flag-quiz"));
  assert.ok(await resolvePluginRoute("games", "chemistry-quiz"));
  assert.ok(await resolvePluginRoute("games", "image-quiz"));
  assert.ok(await resolvePluginRoute("games", "song-quiz"));
  assert.ok(await resolvePluginRoute("games", "tic-tac-toe-create"));
  assert.ok(await resolvePluginRoute("games", "tic-tac-toe-move"));
  assert.ok(await resolvePluginRoute("games", "tic-tac-toe-state"));
  assert.ok(await resolvePluginRoute("games", "hangman-create"));
  assert.ok(await resolvePluginRoute("games", "hangman-guess"));
  assert.ok(await resolvePluginRoute("games", "hangman-state"));
  assert.ok(await resolvePluginRoute("games", "werewolf-create"));
  assert.ok(await resolvePluginRoute("tools", "audio-convert"));
  assert.ok(await resolvePluginRoute("tools", "tts"));
  assert.ok(await resolvePluginRoute("tools", "whatsapp-contact"));
  assert.ok(await resolvePluginRoute("tools", "whatsapp-format"));
  assert.ok(await resolvePluginRoute("tools", "whatsapp-vcard"));
  assert.ok(await resolvePluginRoute("tools", "text-style"));
  assert.ok(await resolvePluginRoute("tools", "morse-encode"));
  assert.ok(await resolvePluginRoute("info", "prayer-times"));
  assert.ok(await resolvePluginRoute("info", "quran-surah"));
  assert.ok(await resolvePluginRoute("info", "translate"));
  assert.ok(await resolvePluginRoute("search", "anime"));
  assert.ok(await resolvePluginRoute("search", "tv-shows"));
  assert.ok(await resolvePluginRoute("search", "film-finder"));
  assert.ok(await resolvePluginRoute("info", "weather"));
  assert.ok(await resolvePluginRoute("tools", "hash"));
  assert.ok(await resolvePluginRoute("tools", "base64"));
  assert.ok(await resolvePluginRoute("tools", "uuid"));

  const registryResponse = await fetch(`${baseUrl}/api/endpoints`);
  const registryBody = await registryResponse.json();
  assert.equal(registryBody.result.total, 258);
  assert.equal(registryBody.result.endpoints.games.length, 42);
  assert.equal(registryBody.result.endpoints.anime.length, 23);
  assert.equal(registryBody.result.endpoints.downloader.length, 14);
  assert.equal(registryBody.result.endpoints.maker.length, 26);
  assert.ok(registryBody.result.endpoints.info.some(({ endpoint }) => endpoint === "/info/translate"));

  const featureResponse = await fetch(`${baseUrl}/api/features/check?feature=audio%20convert`);
  const featureBody = await featureResponse.json();
  assert.equal(featureResponse.status, 200);
  assert.equal(featureBody.result.available, true);
  assert.ok(featureBody.result.matches.some(({ endpoint }) => endpoint === "/tools/audio-convert"));

  const missingFeatureResponse = await fetch(`${baseUrl}/api/features/check?feature=not-a-real-feature`);
  const missingFeatureBody = await missingFeatureResponse.json();
  assert.equal(missingFeatureResponse.status, 200);
  assert.equal(missingFeatureBody.result.available, false);
  assert.equal(missingFeatureBody.result.matchCount, 0);

  const invalidFeatureResponse = await fetch(`${baseUrl}/api/features/check`);
  assert.equal(invalidFeatureResponse.status, 400);

  const openApiResponse = await fetch(`${baseUrl}/api/openapi.json`);
  const openApi = await openApiResponse.json();
  assert.equal(openApiResponse.status, 200);
  assert.equal(openApi.openapi, "3.1.0");
  assert.equal(Object.keys(openApi.paths).length, 270);
  assert.ok(openApi.paths["/api/auth/register"].post);
  assert.deepEqual(openApi.paths["/api/auth/change-password"].post.security, [{ SessionCookie: [] }]);
  assert.deepEqual(openApi.paths["/api/keys"].post.security, [{ SessionCookie: [] }]);
  assert.deepEqual(openApi.paths["/tools/base64"].get.security, [{ ApiKeyHeader: [] }, {}]);
  assert.equal(openApi.components.securitySchemes.ApiKeyHeader.name, "x-api-key");
  assert.deepEqual(
    openApi.paths["/games/werewolf-create"].post.requestBody.content["application/json"].schema.required,
    ["players"]
  );
  assert.deepEqual(
    openApi.paths["/games/tic-tac-toe-move"].post.requestBody.content["application/json"].schema.required,
    ["game_id", "token", "position"]
  );
  assert.ok(openApi.paths["/games/image-quiz"].get.parameters.some(({ name }) => name === "query"));
  assert.ok(openApi.paths["/info/translate"].get.parameters.some((parameter) =>
    parameter.name === "from" && parameter.required
  ));
  assert.deepEqual(
    openApi.paths["/tools/audio-convert"].post.requestBody.content["application/json"].schema.properties.format.enum,
    ["mp3", "ogg", "wav", "opus"]
  );
  assert.deepEqual(
    openApi.paths["/tools/text-style"].get.parameters.find(({ name }) => name === "style").schema.enum,
    ["bold", "italic", "bold-italic", "sans", "sans-bold", "monospace"]
  );
  assert.ok(openApi.paths["/search/film-finder"].get.parameters.some(({ name }) => name === "q"));
  assert.ok(openApi.paths["/tools/tts"].get.parameters.some((parameter) =>
    parameter.name === "voice" && parameter.schema.default === "en-US"
  ));
  assert.deepEqual(
    openApi.paths["/info/quran-surah"].get.parameters.find((parameter) => parameter.name === "edition").schema.enum,
    ["id.indonesian", "id.jalalayn", "en.sahih"]
  );
  assert.ok(openApi.paths["/tools/whatsapp-contact"].get.parameters.some((parameter) =>
    parameter.name === "phone" && parameter.required
  ));
  assert.deepEqual(
    openApi.paths["/tools/whatsapp-format"].get.parameters.find((parameter) => parameter.name === "style").schema.enum,
    ["bold", "italic", "strikethrough", "monospace", "quote", "bullets", "numbered"]
  );

  const response = await fetch(`${baseUrl}/info/ping`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.status, true);

  const missingInput = await fetch(`${baseUrl}/downloader/capcut`);
  assert.equal(missingInput.status, 400);

  const plansResponse = await fetch(`${baseUrl}/api/plans`);
  const plansBody = await plansResponse.json();
  assert.equal(plansResponse.status, 200);
  assert.equal(plansBody.result.plans[0].id, "free");
  assert.equal(plansBody.result.plans[0].billingEnabled, false);
});

test("user accounts create private API keys, meter usage, and revoke keys", async () => {
  const email = `wolf-${randomUUID()}@example.com`;
  const password = "Strong-password-123";
  const postJson = (route, payload, headers = {}) => fetch(`${baseUrl}${route}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(payload)
  });

  const registration = await postJson("/api/auth/register", { email, password });
  assert.equal(registration.status, 201);
  let cookie = registration.headers.get("set-cookie").split(";")[0];
  const registrationBody = await registration.json();
  assert.equal(registrationBody.result.user.email, email);
  assert.equal("password" in registrationBody.result.user, false);

  const meResponse = await fetch(`${baseUrl}/api/auth/me`, { headers: { cookie } });
  assert.equal((await meResponse.json()).result.user.id, registrationBody.result.user.id);

  const duplicateRegistration = await postJson("/api/auth/register", { email, password });
  assert.equal(duplicateRegistration.status, 409);

  const invalidLogin = await postJson("/api/auth/login", { email, password: "wrong-password-123" });
  assert.equal(invalidLogin.status, 401);
  const login = await postJson("/api/auth/login", { email: email.toUpperCase(), password });
  assert.equal(login.status, 200);
  assert.ok(login.headers.get("set-cookie"));
  const secondSessionCookie = login.headers.get("set-cookie").split(";")[0];

  const wrongCurrentPassword = await postJson("/api/auth/change-password", {
    currentPassword: "wrong-password-123",
    newPassword: "Another-strong-password-456"
  }, { cookie });
  assert.equal(wrongCurrentPassword.status, 401);
  const changePassword = await postJson("/api/auth/change-password", {
    currentPassword: password,
    newPassword: "Another-strong-password-456"
  }, { cookie });
  assert.equal(changePassword.status, 200);
  cookie = changePassword.headers.get("set-cookie").split(";")[0];
  assert.equal((await fetch(`${baseUrl}/api/auth/me`, { headers: { cookie: secondSessionCookie } })).status, 401);
  const oldPasswordLogin = await postJson("/api/auth/login", { email, password });
  assert.equal(oldPasswordLogin.status, 401);
  assert.equal((await fetch(`${baseUrl}/api/auth/me`, { headers: { cookie } })).status, 200);

  const createdKeyResponse = await postJson("/api/keys", { label: "Test bot" }, { cookie });
  assert.equal(createdKeyResponse.status, 201);
  const createdKey = (await createdKeyResponse.json()).result;
  assert.match(createdKey.key, /^wolf_live_/);
  assert.equal(createdKey.warning.includes("shown once"), true);

  const listedKeysResponse = await fetch(`${baseUrl}/api/keys`, { headers: { cookie } });
  const listedKeys = (await listedKeysResponse.json()).result.keys;
  assert.equal(listedKeys.length, 1);
  assert.equal(listedKeys[0].label, "Test bot");
  assert.equal("key" in listedKeys[0], false);

  const previousRequireApiKey = process.env.REQUIRE_API_KEY;
  process.env.REQUIRE_API_KEY = "true";
  try {
    const missingKeyResponse = await fetch(`${baseUrl}/info/ping`);
    assert.equal(missingKeyResponse.status, 401);

    const keyedResponse = await fetch(`${baseUrl}/info/ping`, {
      headers: { "x-api-key": createdKey.key }
    });
    assert.equal(keyedResponse.status, 200);
    assert.equal(keyedResponse.headers.get("x-api-quota-remaining"), "9999");
  } finally {
    if (previousRequireApiKey === undefined) delete process.env.REQUIRE_API_KEY;
    else process.env.REQUIRE_API_KEY = previousRequireApiKey;
  }

  const usageResponse = await fetch(`${baseUrl}/api/usage`, { headers: { cookie } });
  const usage = (await usageResponse.json()).result.usage;
  assert.equal(usage.used, 1);
  assert.equal(usage.limit, 10_000);
  assert.equal(usage.keys[0].used, 1);

  const revokeResponse = await fetch(`${baseUrl}/api/keys/${createdKey.metadata.id}`, {
    method: "DELETE",
    headers: { cookie }
  });
  assert.equal(revokeResponse.status, 200);
  const revokedKeyResponse = await fetch(`${baseUrl}/info/ping`, {
    headers: { "x-api-key": createdKey.key }
  });
  assert.equal(revokedKeyResponse.status, 401);

  const logout = await postJson("/api/auth/logout", {}, { cookie });
  assert.equal(logout.status, 200);
  const loggedOut = await fetch(`${baseUrl}/api/auth/me`, { headers: { cookie } });
  assert.equal(loggedOut.status, 401);
});

test("Werewolf game enforces private roles, authorized actions, and phase resolution", async () => {
  const post = async (route, payload) => {
    const response = await fetch(`${baseUrl}/games/${route}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    });
    return { response, body: await response.json() };
  };
  const { response: createResponse, body: createBody } = await post("werewolf-create", {
    players: "Alice,Bob,Carol,Dan,Eve,Frank"
  });
  assert.equal(createResponse.status, 200);
  const game = createBody.result;
  assert.equal(game.assignments.length, 6);
  assert.equal(game.state.phase, "night");
  assert.ok(game.moderator_token);

  const assignmentByRole = (role) => game.assignments.find((player) => player.role === role);
  const wolf = assignmentByRole("werewolf");
  const seer = assignmentByRole("seer");
  const doctor = assignmentByRole("doctor");
  const villagers = game.assignments.filter((player) => player.role === "villager");
  assert.ok(wolf && seer && doctor && villagers.length >= 1);
  assert.equal(new Set(game.assignments.map((player) => player.player_token)).size, 6);

  const { body: publicBody } = await post("werewolf-state", {
    game_id: game.game_id,
    token: game.moderator_token
  });
  assert.equal(publicBody.result.players.length, 6);
  assert.ok(publicBody.result.players.every((player) => !("role" in player)));
  const { response: deniedState } = await post("werewolf-state", {
    game_id: game.game_id,
    token: "invalid-token"
  });
  assert.equal(deniedState.status, 401);

  const { body: roleBody } = await post("werewolf-role", {
    game_id: game.game_id,
    token: wolf.player_token
  });
  assert.equal(roleBody.result.role, "werewolf");

  const { response: prematureAdvance } = await post("werewolf-advance", {
    game_id: game.game_id,
    token: game.moderator_token
  });
  assert.equal(prematureAdvance.status, 409);

  const nightActions = [
    { token: wolf.player_token, action: "kill", target: villagers[0].name },
    { token: seer.player_token, action: "inspect", target: wolf.name },
    { token: doctor.player_token, action: "protect", target: seer.name }
  ];
  for (const action of nightActions) {
    const { response: actionResponse } = await post("werewolf-action", {
      game_id: game.game_id,
      ...action
    });
    assert.equal(actionResponse.status, 200);
  }

  const { response: nightAdvanceResponse, body: nightAdvanceBody } = await post("werewolf-advance", {
    game_id: game.game_id,
    token: game.moderator_token
  });
  assert.equal(nightAdvanceResponse.status, 200);
  assert.equal(nightAdvanceBody.result.phase, "day");
  assert.equal(nightAdvanceBody.result.players.find((player) => player.name === villagers[0].name).alive, false);

  const livingPlayers = game.assignments.filter((assignment) =>
    nightAdvanceBody.result.players.find((player) => player.name === assignment.name)?.alive
  );
  for (const living of livingPlayers) {
    const { response: voteResponse } = await post("werewolf-vote", {
      game_id: game.game_id,
      token: living.player_token,
      target: wolf.name
    });
    assert.equal(voteResponse.status, 200);
  }
  const { response: dayAdvanceResponse, body: dayAdvanceBody } = await post("werewolf-advance", {
    game_id: game.game_id,
    token: game.moderator_token
  });
  assert.equal(dayAdvanceResponse.status, 200);
  assert.equal(dayAdvanceBody.result.phase, "ended");
  assert.equal(dayAdvanceBody.result.winner, "villagers");
});

test("catalog endpoints provide practical WhatsApp bot utilities and games", async () => {
  const cases = [
    ["/tools/whatsapp-format?style=bold&text=Hello%20group", (body) =>
      assert.equal(body.result.formatted, "*Hello group*")],
    [`/tools/whatsapp-vcard?name=${encodeURIComponent("Alice\r\nEND:VCARD")}&phone=08123456789`, (body) => {
      assert.equal(body.result.phone_e164, "+628123456789");
      assert.deepEqual(body.result.vcard.split("\r\n"), [
        "BEGIN:VCARD",
        "VERSION:3.0",
        "FN:Alice END:VCARD",
        "TEL;TYPE=CELL:+628123456789",
        "END:VCARD"
      ]);
    }],
    ["/tools/whatsapp-contact?phone=08123456789&text=Hello%20world", (body) => {
      assert.equal(body.result.phone_e164, "+628123456789");
      assert.equal(body.result.legacy_jid, "628123456789@s.whatsapp.net");
      assert.equal(body.result.whatsapp_url, "https://wa.me/628123456789?text=Hello+world");
    }],
    ["/games/dice?sides=2&count=3", (body) => {
      assert.equal(body.result.rolls.length, 3);
      assert.ok(body.result.rolls.every((roll) => roll === 1 || roll === 2));
      assert.equal(body.result.sides, 2);
    }],
    ["/games/rock-paper-scissors?choice=rock", (body) =>
      assert.ok(["win", "lose", "draw"].includes(body.result.result))],
    ["/games/flag-quiz", (body) => {
      assert.equal(body.result.choices.length, 4);
      assert.ok(body.result.choices.includes(body.result.answer));
      assert.ok(body.result.flag);
    }],
    ["/games/chemistry-quiz", (body) => {
      assert.equal(body.result.choices.length, 4);
      assert.ok(body.result.choices.includes(body.result.answer));
    }],
    ["/tools/temperature?value=32&from=f&to=c", (body) =>
      assert.equal(body.result.value, 0)],
    ["/tools/length-convert?value=1&from=km&to=m", (body) =>
      assert.equal(body.result.value, 1000)],
    ["/tools/extract-links?text=See%20https%3A%2F%2Fexample.com%20and%20https%3A%2F%2Fexample.com", (body) =>
      assert.deepEqual(body.result.links, ["https://example.com"])],
    ["/tools/morse-encode?text=SOS", (body) =>
      assert.equal(body.result.morse, "... --- ...")],
    ["/tools/percentage?part=1&total=4", (body) =>
      assert.equal(body.result.percentage, 25)],
    ["/tools/base64url-encode?text=hello%20world", (body) =>
      assert.equal(body.result.encoded, "aGVsbG8gd29ybGQ")],
    ["/tools/bytes-format?bytes=1024", (body) =>
      assert.equal(body.result.formatted, "1 KiB")],
    ["/info/weekday?date=2026-01-01", (body) => {
      assert.equal(body.result.weekday, "Thursday");
      assert.equal(body.result.day_of_year, 1);
    }],
    ["/info/date-info?date=2024-02-29", (body) =>
      assert.equal(body.result.leap_year, true)]
  ];

  for (const [path, verify] of cases) {
    const response = await fetch(`${baseUrl}${path}`);
    const body = await response.json();
    assert.equal(response.status, 200, path);
    verify(body);
  }

  const invalidWhatsAppPhone = await fetch(`${baseUrl}/tools/whatsapp-contact?phone=not-a-phone`);
  assert.equal(invalidWhatsAppPhone.status, 400);

  const invalidDate = await fetch(`${baseUrl}/info/age?birthdate=not-a-date`);
  assert.equal(invalidDate.status, 400);
});

test("Tic-tac-toe enforces turns and Hangman hides its answer until the round ends", async () => {
  const postGame = async (route, payload) => {
    const response = await fetch(`${baseUrl}/games/${route}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    });
    return { response, body: await response.json() };
  };

  const created = await postGame("tic-tac-toe-create", {
    player1: "Alice",
    player2: "Bob"
  });
  assert.equal(created.response.status, 200);
  const game = created.body.result;
  const [alice, bob] = game.assignments.map(({ player_token }) => player_token);

  const invalidToken = await postGame("tic-tac-toe-move", {
    game_id: game.game_id,
    token: "x".repeat(32),
    position: 0
  });
  assert.equal(invalidToken.response.status, 401);

  const fractionalPosition = await postGame("tic-tac-toe-move", {
    game_id: game.game_id,
    token: alice,
    position: 0.5
  });
  assert.equal(fractionalPosition.response.status, 400);

  const outOfTurn = await postGame("tic-tac-toe-move", {
    game_id: game.game_id,
    token: bob,
    position: 0
  });
  assert.equal(outOfTurn.response.status, 409);

  const firstMove = await postGame("tic-tac-toe-move", {
    game_id: game.game_id,
    token: alice,
    position: 0
  });
  assert.equal(firstMove.response.status, 200);
  const occupiedPosition = await postGame("tic-tac-toe-move", {
    game_id: game.game_id,
    token: bob,
    position: 0
  });
  assert.equal(occupiedPosition.response.status, 409);

  for (const [token, position] of [[bob, 1], [alice, 3], [bob, 2], [alice, 6]]) {
    const move = await postGame("tic-tac-toe-move", {
      game_id: game.game_id,
      token,
      position
    });
    assert.equal(move.response.status, 200);
  }
  const finished = await postGame("tic-tac-toe-state", { game_id: game.game_id, token: bob });
  assert.equal(finished.body.result.status, "won");
  assert.equal(finished.body.result.winner, "Alice");

  const hangman = await postGame("hangman-create", {});
  assert.equal(hangman.response.status, 200);
  const round = hangman.body.result;
  assert.doesNotMatch(round.state.masked_word, /[a-z]/);
  assert.equal("answer" in round.state, false);

  const hiddenState = await postGame("hangman-state", {
    game_id: round.game_id,
    token: round.player_token
  });
  assert.equal(hiddenState.body.result.status, "active");
  assert.equal("answer" in hiddenState.body.result, false);

  const wrongGuess = await postGame("hangman-guess", {
    game_id: round.game_id,
    token: round.player_token,
    letter: "q"
  });
  assert.equal(wrongGuess.response.status, 200);
  assert.equal(wrongGuess.body.result.state.attempts_remaining, 5);
  const duplicateGuess = await postGame("hangman-guess", {
    game_id: round.game_id,
    token: round.player_token,
    letter: "q"
  });
  assert.equal(duplicateGuess.response.status, 409);
});

test("the added local tool endpoints validate and transform input", async () => {
  const cases = [
    ["/tools/url-encode?text=hello%20world", 200, (body) =>
      assert.equal(body.result.encoded, "hello%20world")],
    ["/tools/url-decode?text=hello%20world", 200, (body) =>
      assert.equal(body.result.decoded, "hello world")],
    ["/tools/html-escape?text=%3Cb%3E", 200, (body) =>
      assert.equal(body.result.escaped, "&lt;b&gt;")],
    ["/tools/json-format?text=%7B%22a%22%3A1%7D", 200, (body) =>
      assert.match(body.result.formatted, /\n  "a": 1\n/)],
    ["/tools/json-minify?text=%7B%20%22a%22%3A%201%20%7D", 200, (body) =>
      assert.equal(body.result.minified, '{"a":1}')],
    ["/tools/slugify?text=Caf%C3%A9%20au%20lait", 200, (body) =>
      assert.equal(body.result.slug, "cafe-au-lait")],
    ["/tools/word-count?text=hello%20world", 200, (body) =>
      assert.equal(body.result.words, 2)],
    ["/tools/text-transform?text=hello%20world&action=title", 200, (body) =>
      assert.equal(body.result.result, "Hello World")],
    ["/tools/text-style?text=Hello%20123%21&style=bold", 200, (body) =>
      assert.equal(body.result.formatted, String.fromCodePoint(
        0x1d407, 0x1d41e, 0x1d425, 0x1d425, 0x1d428, 32, 0x1d7cf, 0x1d7d0, 0x1d7d1, 33
      ))],
    ["/tools/text-style?text=hi&style=italic", 200, (body) =>
      assert.equal(body.result.formatted, String.fromCodePoint(0x210e, 0x1d456))],
    ["/tools/random-number?min=2&max=2", 200, (body) =>
      assert.equal(body.result.number, 2)],
    ["/tools/password?length=16", 200, (body) =>
      assert.equal(body.result.password.length, 16)],
    ["/tools/color?hex=%23abc", 200, (body) =>
      assert.equal(body.result.hex, "#AABBCC")],
    ["/tools/timestamp?value=0&unit=seconds", 200, (body) =>
      assert.equal(body.result.iso, "1970-01-01T00:00:00.000Z")],
    ["/tools/email-check?email=not-an-email", 200, (body) =>
      assert.equal(body.result.valid_syntax, false)],
    ["/tools/calculator?left=8&right=2&operation=divide", 200, (body) =>
      assert.equal(body.result.result, 4)]
  ];

  for (const [path, expectedStatus, verify] of cases) {
    const response = await fetch(`${baseUrl}${path}`);
    const body = await response.json();
    assert.equal(response.status, expectedStatus, path);
    verify(body);
  }

  const invalidStyle = await fetch(`${baseUrl}/tools/text-style?text=hello&style=unknown`);
  assert.equal(invalidStyle.status, 400);
});

test("local maker endpoints return safe image responses", async () => {
  for (const path of [
    "/maker/placeholder?text=hello&width=320&height=200",
    "/maker/gradient?from=ff0000&to=0000ff",
    "/maker/badge?label=build&value=passing"
  ]) {
    const response = await fetch(`${baseUrl}${path}`);
    const svg = await response.text();
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /image\/svg\+xml/);
    assert.match(svg, /<svg/);
  }

  const qrUrl = new URL(`${baseUrl}/maker/qrcode`);
  qrUrl.searchParams.set("text", "https://example.com");
  const qrResponse = await fetch(qrUrl);
  const qrBody = await qrResponse.json();
  assert.equal(qrResponse.status, 200);
  assert.match(qrBody.result.image_url, /^https:\/\/api\.qrserver\.com\//);

  const memeResponse = await fetch(
    `${baseUrl}/maker/meme-card?top=${encodeURIComponent("<script>")}&bottom=hello`
  );
  const memeSvg = await memeResponse.text();
  assert.equal(memeResponse.status, 200);
  assert.match(memeResponse.headers.get("content-type"), /image\/svg\+xml/);
  assert.match(memeSvg, /&lt;script&gt;/);
  assert.doesNotMatch(memeSvg, /<script>/);

  const stickerResponse = await fetch(
    `${baseUrl}/maker/sticker-text-svg?text=${encodeURIComponent("Hello 👋")}`
  );
  const stickerSvg = await stickerResponse.text();
  assert.equal(stickerResponse.status, 200);
  assert.match(stickerSvg, /width="512" height="512"/);

  const codeResponse = await fetch(
    `${baseUrl}/maker/code-card?code=${encodeURIComponent("const x = 1\nconsole.log(x)")}&language=js`
  );
  const codeSvg = await codeResponse.text();
  assert.equal(codeResponse.status, 200);
  assert.match(codeSvg, /console\.log\(x\)/);

  const effectResponse = await fetch(
    `${baseUrl}/maker/text-effect?text=${encodeURIComponent("<script>")}&style=glitch`
  );
  const effectSvg = await effectResponse.text();
  assert.equal(effectResponse.status, 200);
  assert.match(effectResponse.headers.get("content-type"), /image\/svg\+xml/);
  assert.match(effectSvg, /&lt;script&gt;/);
  assert.doesNotMatch(effectSvg, /<script>/);
  const invalidEffectStyle = await fetch(`${baseUrl}/maker/text-effect?text=hello&style=unknown`);
  assert.equal(invalidEffectStyle.status, 400);
});

test("platform download routes validate links and call only a configured Cobalt instance", async () => {
  const previousUrl = process.env.COBALT_API_URL;
  const previousKey = process.env.COBALT_API_KEY;
  const nativeFetch = globalThis.fetch;
  delete process.env.COBALT_API_URL;
  delete process.env.COBALT_API_KEY;

  try {
    const unconfigured = await fetch(
      `${baseUrl}/downloader/tiktok?url=${encodeURIComponent("https://www.tiktok.com/@demo/video/123")}`
    );
    assert.equal(unconfigured.status, 503);

    process.env.COBALT_API_URL = "https://cobalt.example";
    process.env.COBALT_API_KEY = "test-api-key";
    let requestBody;
    let authorization;
    globalThis.fetch = async (input, options) => {
      const url = new URL(String(input));
      if (url.hostname === "cobalt.example") {
        requestBody = JSON.parse(options.body);
        authorization = options.headers.Authorization;
        return new Response(JSON.stringify({
          status: "tunnel",
          url: "https://cdn.example.com/video.mp4",
          filename: "video.mp4"
        }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      return nativeFetch(input, options);
    };

    const response = await fetch(
      `${baseUrl}/downloader/tiktok?url=${encodeURIComponent("https://www.tiktok.com/@demo/video/123")}`
    );
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.result.download_url, "https://cdn.example.com/video.mp4");
    assert.equal(requestBody.downloadMode, "auto");
    assert.equal(authorization, "Api-Key test-api-key");

    const audioResponse = await fetch(
      `${baseUrl}/downloader/youtube-audio?url=${encodeURIComponent("https://youtu.be/abcdefghijk")}`
    );
    assert.equal(audioResponse.status, 200);
    assert.equal(requestBody.downloadMode, "audio");

    const convertedAudioResponse = await fetch(`${baseUrl}/tools/audio-convert`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url: "https://youtu.be/abcdefghijk", format: "opus" })
    });
    const convertedAudioBody = await convertedAudioResponse.json();
    assert.equal(convertedAudioResponse.status, 200);
    assert.equal(convertedAudioBody.result.download_url, "https://cdn.example.com/video.mp4");
    assert.equal(requestBody.downloadMode, "audio");
    assert.equal(requestBody.audioFormat, "opus");

    const unsupportedAudioUrl = await fetch(`${baseUrl}/tools/audio-convert?url=${encodeURIComponent("https://example.com/song.mp3")}`);
    assert.equal(unsupportedAudioUrl.status, 400);

    const rejected = await fetch(
      `${baseUrl}/downloader/tiktok?url=${encodeURIComponent("https://example.com/video")}`
    );
    assert.equal(rejected.status, 400);
  } finally {
    globalThis.fetch = nativeFetch;
    if (previousUrl === undefined) delete process.env.COBALT_API_URL;
    else process.env.COBALT_API_URL = previousUrl;
    if (previousKey === undefined) delete process.env.COBALT_API_KEY;
    else process.env.COBALT_API_KEY = previousKey;
  }
});

test("local utility endpoints hash, encode text, and generate UUIDs", async () => {
  const hashResponse = await fetch(
    `${baseUrl}/tools/hash?text=hello&algorithm=sha256`
  );
  const hashBody = await hashResponse.json();
  assert.equal(hashResponse.status, 200);
  assert.equal(
    hashBody.result.digest,
    "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
  );

  const base64Response = await fetch(
    `${baseUrl}/tools/base64?text=Hello&action=encode`
  );
  assert.equal((await base64Response.json()).result.result, "SGVsbG8=");

  const invalidBase64 = await fetch(
    `${baseUrl}/tools/base64?text=${encodeURIComponent("%%%")}&action=decode`
  );
  assert.equal(invalidBase64.status, 400);

  const uuidResponse = await fetch(`${baseUrl}/tools/uuid?count=3`);
  const uuidBody = await uuidResponse.json();
  assert.equal(uuidBody.result.uuids.length, 3);
  assert.ok(uuidBody.result.uuids.every((uuid) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(uuid)
  ));
});

test("public provider integrations validate and normalize provider data", async () => {
  const nativeFetch = globalThis.fetch;
  let translationPair;
  let filmFinderPayload;
  globalThis.fetch = async (input, options) => {
    const url = new URL(String(input));
    if (url.hostname === "commons.wikimedia.org") {
      return new Response(JSON.stringify({
        query: {
          pages: Object.fromEntries(["Cat 1", "Cat 2", "Cat 3", "Cat 4"].map((title, index) => [
            String(index + 1),
            {
              title: `File:${title}.jpg`,
              imageinfo: [{
                thumburl: `https://upload.wikimedia.org/wikipedia/commons/${index}/cat.jpg`,
                descriptionurl: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(title)}.jpg`,
                extmetadata: {
                  LicenseShortName: { value: "CC BY-SA 4.0" },
                  Artist: { value: "<a href=\"https://example.com\">Example Artist</a>" }
                }
              }]
            }
          ]))
        }
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "filmfinder.ai") {
      filmFinderPayload = JSON.parse(options.body);
      return new Response(JSON.stringify({
        recommendations: [{ title: "Arrival", reason: "Thoughtful science fiction." }]
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "api.mymemory.translated.net") {
      translationPair = url.searchParams.get("langpair");
      return new Response(JSON.stringify({
        responseStatus: 200,
        responseData: { translatedText: "Halo dunia" }
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "api.open-meteo.com") {
      return new Response(JSON.stringify({
        latitude: -6.2,
        longitude: 106.8,
        timezone: "Asia/Jakarta",
        current: {
          time: "2026-12-19T12:00",
          temperature_2m: 30.1,
          weather_code: 1
        },
        current_units: {
          temperature_2m: "°C",
          weather_code: "wmo code"
        }
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "api.waifu.pics") {
      return new Response(JSON.stringify({
        url: "https://i.waifu.pics/example.webp"
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "api.aladhan.com") {
      return new Response(JSON.stringify({
        code: 200,
        data: {
          date: { readable: "19 Dec 2026" },
          meta: { timezone: "Asia/Jakarta" },
          timings: { Fajr: "04:10", Dhuhr: "11:45" }
        }
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "api.alquran.cloud") {
      return new Response(JSON.stringify({
        code: 200,
        data: [
          {
            number: 1,
            name: "الفاتحة",
            englishName: "Al-Faatiha",
            englishNameTranslation: "The Opening",
            revelationType: "Meccan",
            numberOfAyahs: 2,
            ayahs: [
              { numberInSurah: 1, text: "بِسْمِ اللَّهِ" },
              { numberInSurah: 2, text: "الْحَمْدُ لِلَّهِ" }
            ]
          },
          {
            edition: { identifier: "id.jalalayn" },
            ayahs: [
              { numberInSurah: 1, text: "Dengan nama Allah." },
              { numberInSurah: 2, text: "Segala puji bagi Allah." }
            ]
          }
        ]
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "api.tvmaze.com") {
      return new Response(JSON.stringify([{
        score: 0.9,
        show: {
          id: 42,
          name: "Example Series",
          type: "Scripted",
          language: "English",
          genres: ["Drama"],
          status: "Ended",
          premiered: "2020-01-01",
          rating: { average: 8.5 },
          image: { medium: "https://example.com/series.jpg" },
          officialSite: "https://example.com/series",
          url: "https://www.tvmaze.com/shows/42/example-series",
          summary: "<p>A <b>test</b> &amp; example.</p>"
        }
      }]), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "itunes.apple.com") {
      return new Response(JSON.stringify({
        resultCount: 4,
        results: [
          { trackName: "Track One", artistName: "Artist A", previewUrl: "https://audio-ssl.itunes.apple.com/one.mp3" },
          { trackName: "Track Two", artistName: "Artist B", previewUrl: "https://audio-ssl.itunes.apple.com/two.mp3" },
          { trackName: "Track Three", artistName: "Artist C", previewUrl: "https://audio-ssl.itunes.apple.com/three.mp3" },
          { trackName: "Track Four", artistName: "Artist D", previewUrl: "https://audio-ssl.itunes.apple.com/four.mp3" }
        ]
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "api.jikan.moe") {
      return new Response(JSON.stringify({
        data: [{
          mal_id: 1,
          title: "Cowboy Bebop",
          type: "TV",
          year: 1998,
          images: { jpg: { image_url: "https://example.com/anime.jpg" } },
          url: "https://myanimelist.net/anime/1"
        }],
        pagination: { items: { total: 1 } }
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "catfact.ninja") {
      return new Response(JSON.stringify({ fact: "Cats nap.", length: 10 }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "dog.ceo") {
      return new Response(JSON.stringify({
        status: "success",
        message: "https://images.dog.ceo/breeds/example.jpg"
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "nagerholidays.com" && url.pathname.includes("/Countries/")) {
      return new Response(JSON.stringify({ countryCode: "ID", name: "Indonesia" }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "nagerholidays.com") {
      return new Response(JSON.stringify([{ date: "2026-01-01", name: "New Year" }]), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "open.er-api.com") {
      return new Response(JSON.stringify({
        result: "success",
        rates: { IDR: 16000 },
        time_last_update_utc: "Fri, 19 Dec 2026 00:00:01 +0000"
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "api.wheretheiss.at") {
      return new Response(JSON.stringify({
        latitude: 10,
        longitude: 20,
        altitude: 420,
        velocity: 27000,
        visibility: "daylight",
        timestamp: 1
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "api.sunrise-sunset.org") {
      return new Response(JSON.stringify({
        status: "OK",
        results: { sunrise: "2026-12-19T05:00:00+00:00", sunset: "2026-12-19T18:00:00+00:00" }
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "v2.jokeapi.dev") {
      return new Response(JSON.stringify({
        error: false,
        category: "Misc",
        joke: "A harmless joke."
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "dummyjson.com" && url.pathname.endsWith("/random")) {
      return new Response(JSON.stringify({ quote: "Keep it simple.", author: "Test" }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "dummyjson.com") {
      return new Response(JSON.stringify({
        total: 1,
        quotes: [{ quote: "Keep it simple.", author: "Test" }]
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "api.github.com") {
      return new Response(JSON.stringify({
        total_count: 1,
        items: [{
          full_name: "octocat/hello",
          description: "Test repository",
          html_url: "https://github.com/octocat/hello",
          stargazers_count: 1,
          language: "JavaScript"
        }]
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "en.wikipedia.org") {
      return new Response(JSON.stringify({
        query: {
          searchinfo: { totalhits: 1 },
          search: [{ title: "Node.js", snippet: "Runtime &amp; JavaScript", pageid: 1 }]
        }
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "openlibrary.org") {
      return new Response(JSON.stringify({
        numFound: 1,
        docs: [{
          key: "/works/OL1W",
          title: "Example Book",
          author_name: ["Example Author"],
          first_publish_year: 2000,
          edition_count: 1
        }]
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "pokeapi.co") {
      return new Response(JSON.stringify({
        id: 25,
        name: "pikachu",
        height: 4,
        weight: 60,
        base_experience: 112,
        sprites: { front_default: "https://example.com/pikachu.png" },
        types: [{ type: { name: "electric" } }],
        abilities: [{ ability: { name: "static" } }],
        stats: [{ stat: { name: "speed" }, base_stat: 90 }]
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    return nativeFetch(input, options);
  };

  try {
    const weatherUrl = new URL(`${baseUrl}/info/weather`);
    weatherUrl.searchParams.set("latitude", "-6.2");
    weatherUrl.searchParams.set("longitude", "106.8");
    const weatherResponse = await nativeFetch(weatherUrl);
    const weatherBody = await weatherResponse.json();
    assert.equal(weatherResponse.status, 200);
    assert.equal(weatherBody.result.current.temperature_2m, 30.1);
    assert.equal(weatherBody.result.attribution.name, "Open-Meteo");

    const cases = [
      ["/anime/waifu", (body) =>
        assert.equal(body.result.image_url, "https://i.waifu.pics/example.webp")],
      ["/anime/hug", (body) => {
        assert.equal(body.result.action, "hug");
        assert.equal(body.result.image_url, "https://i.waifu.pics/example.webp");
      }],
      ["/info/prayer-times?city=Jakarta&country=Indonesia", (body) => {
        assert.equal(body.result.timezone, "Asia/Jakarta");
        assert.equal(body.result.timings.Fajr, "04:10");
      }],
      ["/info/quran-surah?chapter=1&edition=id.jalalayn", (body) => {
        assert.equal(body.result.chapter.name, "Al-Faatiha");
        assert.equal(body.result.edition, "id.jalalayn");
        assert.equal(body.result.ayahs[1].arabic, "الْحَمْدُ لِلَّهِ");
        assert.equal(body.result.ayahs[1].text, "Segala puji bagi Allah.");
      }],
      ["/info/translate?text=Hello%20world&from=en&to=id", (body) => {
        assert.equal(body.result.translated_text, "Halo dunia");
        assert.equal(body.result.from, "en");
        assert.equal(body.result.to, "id");
      }],
      ["/info/catfact", (body) =>
        assert.equal(body.result.fact, "Cats nap.")],
      ["/info/dog", (body) =>
        assert.equal(body.result.image_url, "https://images.dog.ceo/breeds/example.jpg")],
      ["/info/country?code=ID", (body) =>
        assert.equal(body.result.country.name, "Indonesia")],
      ["/info/holidays?country=ID&year=2026", (body) =>
        assert.equal(body.result.total, 1)],
      ["/info/exchange?base=USD&target=IDR", (body) =>
        assert.equal(body.result.rate, 16000)],
      ["/info/iss", (body) =>
        assert.equal(body.result.latitude, 10)],
      ["/info/sunrise?latitude=-6.2&longitude=106.8", (body) =>
        assert.equal(body.result.times.sunrise, "2026-12-19T05:00:00+00:00")],
      ["/info/joke", (body) =>
        assert.equal(body.result.safe_mode, true)],
      ["/info/quote", (body) =>
        assert.equal(body.result.author, "Test")],
      ["/search/github?q=node", (body) =>
        assert.equal(body.result.items[0].name, "octocat/hello")],
      ["/search/wikipedia?q=node", (body) =>
        assert.equal(body.result.results[0].snippet, "Runtime & JavaScript")],
      ["/search/openlibrary?q=example", (body) =>
        assert.equal(body.result.books[0].title, "Example Book")],
      ["/search/quotes?q=simple", (body) =>
        assert.equal(body.result.quotes[0].quote, "Keep it simple.")],
      ["/search/pokemon?name=pikachu", (body) =>
        assert.equal(body.result.types[0], "electric")],
      ["/search/anime?q=cowboy", (body) => {
        assert.equal(body.result.results[0].title, "Cowboy Bebop");
        assert.equal(body.result.source, "Jikan");
      }],
      ["/search/tv-shows?q=example", (body) => {
        assert.equal(body.result.results[0].title, "Example Series");
        assert.equal(body.result.results[0].summary, "A test & example.");
        assert.equal(body.result.source, "TVMaze");
      }],
      ["/search/film-finder?q=movies%20like%20Arrival", (body) => {
        assert.equal(body.result.recommendations.recommendations[0].title, "Arrival");
        assert.equal(body.result.source, "FilmFinder");
      }],
      ["/games/image-quiz?query=cats", (body) => {
        assert.equal(body.result.source, "Wikimedia Commons");
        assert.equal(body.result.license, "CC BY-SA 4.0");
        assert.equal(body.result.attribution, "Example Artist");
        assert.match(body.result.image_url, /^https:\/\/upload\.wikimedia\.org\//);
        assert.match(body.result.source_url, /^https:\/\/commons\.wikimedia\.org\//);
        assert.equal(body.result.choices.length, 4);
        assert.ok(body.result.choices.includes(body.result.answer));
      }],
      ["/games/song-quiz?query=indonesia", (body) => {
        assert.ok(body.result.choices.includes(body.result.answer.title));
        assert.match(body.result.preview_url, /^https:\/\/audio-ssl\.itunes\.apple\.com\//);
        assert.equal(body.result.source, "Apple iTunes");
      }]
    ];

    for (const [path, verify] of cases) {
      const response = await nativeFetch(`${baseUrl}${path}`);
      const body = await response.json();
      assert.equal(response.status, 200, path);
      verify(body);
    }
    assert.equal(translationPair, "en|id");
    assert.equal(filmFinderPayload.query, "movies like Arrival");
    assert.match(filmFinderPayload.sessionId, /^[0-9a-f]{32}$/);
    const invalidFilmQuery = await nativeFetch(`${baseUrl}/search/film-finder?q=${"x".repeat(161)}`);
    assert.equal(invalidFilmQuery.status, 400);
    const invalidImageQuery = await nativeFetch(`${baseUrl}/games/image-quiz?query=${"x".repeat(101)}`);
    assert.equal(invalidImageQuery.status, 400);
    const oversizedTranslation = await nativeFetch(
      `${baseUrl}/info/translate?text=${"a".repeat(501)}&from=en&to=id`
    );
    assert.equal(oversizedTranslation.status, 400);
  } finally {
    globalThis.fetch = nativeFetch;
  }
});

test("text-to-speech creates and polls an MP3 through Sound of Text", async () => {
  const nativeFetch = globalThis.fetch;
  const calls = [];
  let unsafeAudioUrl = false;
  let statusCalls = 0;
  globalThis.fetch = async (input, options) => {
    const url = new URL(String(input));
    if (url.hostname !== "api.soundoftext.com") return nativeFetch(input, options);
    calls.push({ url, options });
    if (options.method === "POST") {
      return new Response(JSON.stringify({ success: true, id: "sound-123" }), {
        status: 201,
        headers: { "Content-Type": "application/json" }
      });
    }
    statusCalls += 1;
    if (statusCalls === 1) {
      return new Response(JSON.stringify({ status: "Pending" }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    return new Response(JSON.stringify({
      status: "Done",
      location: unsafeAudioUrl
        ? "https://example.com/sound-123.mp3"
        : "https://soundoftext.nyc3.digitaloceanspaces.com/sound-123.mp3"
    }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };

  try {
    const response = await nativeFetch(`${baseUrl}/tools/tts?text=${encodeURIComponent("Halo dunia")}&voice=id-ID`);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.result.format, "mp3");
    assert.equal(body.result.voice, "id-ID");
    assert.match(body.result.audio_url, /\.mp3$/);
    assert.equal(calls.length, 3);
    assert.deepEqual(JSON.parse(calls[0].options.body), {
      engine: "Google",
      data: { text: "Halo dunia", voice: "id-ID" }
    });

    const oversized = await nativeFetch(
      `${baseUrl}/tools/tts?text=${"a".repeat(501)}`
    );
    assert.equal(oversized.status, 400);
    const invalidVoice = await nativeFetch(`${baseUrl}/tools/tts?text=hello&voice=not-a-voice`);
    assert.equal(invalidVoice.status, 400);

    unsafeAudioUrl = true;
    const unsafeLocation = await nativeFetch(`${baseUrl}/tools/tts?text=hello`);
    assert.equal(unsafeLocation.status, 502);
  } finally {
    globalThis.fetch = nativeFetch;
  }
});

test("provider network failures return 502 responses", async () => {
  const nativeFetch = globalThis.fetch;
  globalThis.fetch = async (input, options) => {
    const url = new URL(String(input));
    if (
      url.hostname === "api.github.com" ||
      url.hostname === "tinyurl.com"
    ) {
      throw new TypeError("network unavailable");
    }
    return nativeFetch(input, options);
  };

  try {
    const providerResponse = await nativeFetch(
      `${baseUrl}/search/github?q=network-failure`
    );
    const providerBody = await providerResponse.json();
    assert.equal(providerResponse.status, 502);
    assert.equal(providerBody.message, "Upstream service unavailable");

    const shortUrl = new URL(`${baseUrl}/tools/shorturl`);
    shortUrl.searchParams.set("url", "https://example.com");
    const shortUrlResponse = await nativeFetch(shortUrl);
    const shortUrlBody = await shortUrlResponse.json();
    assert.equal(shortUrlResponse.status, 502);
    assert.equal(shortUrlBody.message, "Upstream service unavailable");
  } finally {
    globalThis.fetch = nativeFetch;
  }
});

test("Brat maker returns escaped SVG without an external provider", async () => {
  const response = await fetch(
    `${baseUrl}/maker/brat?text=${encodeURIComponent("<script>& hello")}`
  );
  const svg = await response.text();

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /image\/svg\+xml/);
  assert.match(svg, /&lt;script&gt;&amp;/);
  assert.match(svg, />hello<\/tspan>/);
  assert.doesNotMatch(svg, /<script>/);
});

test("shorturl validates input and accepts a valid provider response", async () => {
  const invalid = await fetch(`${baseUrl}/tools/shorturl?url=file%3A%2F%2F%2Fetc%2Fpasswd`);
  assert.equal(invalid.status, 400);

  const nativeFetch = globalThis.fetch;
  globalThis.fetch = async (input, options) => {
    if (String(input).startsWith("https://tinyurl.com/api-create.php")) {
      return new Response("https://tinyurl.com/abc123", {
        status: 200,
        headers: { "Content-Type": "text/plain" }
      });
    }
    return nativeFetch(input, options);
  };

  try {
    const url = new URL(`${baseUrl}/tools/shorturl`);
    url.searchParams.set("url", "https://example.com/a?b=c");
    const response = await nativeFetch(url);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.result.short_url, "https://tinyurl.com/abc123");
    assert.equal(body.result.original_url, "https://example.com/a?b=c");
  } finally {
    globalThis.fetch = nativeFetch;
  }
});

test("normal plugin execution receives a live signal", async () => {
  plugins.set("/test/signal", {
    path: "/test/signal",
    method: ["GET"],
    params: {},
    timeout: 500,
    run: async (_req, _res, { signal }) => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return { aborted: signal.aborted };
    }
  });

  const response = await fetch(`${baseUrl}/test/signal`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.result.aborted, false);
});

test("unhandled plugin errors reach the central error handler", async () => {
  plugins.set("/test/error", {
    path: "/test/error",
    method: ["GET"],
    params: {},
    run: async () => {
      throw new Error("private diagnostic detail");
    }
  });

  const response = await fetch(`${baseUrl}/test/error`);
  const body = await response.json();
  assert.equal(response.status, 500);
  assert.equal(body.message, "Internal Server Error");
  assert.doesNotMatch(JSON.stringify(body), /private diagnostic detail/);
});

test("plugin execution timeout returns 504", async () => {
  plugins.set("/test/timeout", {
    path: "/test/timeout",
    method: ["GET"],
    params: {},
    timeout: 25,
    run: async () => new Promise((resolve) => setTimeout(() => resolve("late"), 100))
  });

  const response = await fetch(`${baseUrl}/test/timeout`);
  const body = await response.json();
  assert.equal(response.status, 504);
  assert.match(body.message, /timed out/i);
});
