import { randomInt } from "node:crypto";

const GROUPS = [
  "abcdefghijklmnopqrstuvwxyz",
  "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  "0123456789",
  "!@#$%^&*()-_=+"
];
const CHARACTERS = GROUPS.join("");

export default {
  name: "password",
  category: "tools",
  description: "Generate a random password with lowercase, uppercase, digits, and symbols",
  method: ["GET"],
  params: {
    length: {
      type: "number",
      min: 8,
      max: 64,
      default: 16,
      description: "Password length from 8 to 64"
    }
  },
  execute: async (_req, _res, { input }) => {
    const characters = GROUPS.map((group) => group[randomInt(group.length)]);
    while (characters.length < input.length) {
      characters.push(CHARACTERS[randomInt(CHARACTERS.length)]);
    }

    for (let index = characters.length - 1; index > 0; index -= 1) {
      const swapIndex = randomInt(index + 1);
      [characters[index], characters[swapIndex]] = [
        characters[swapIndex],
        characters[index]
      ];
    }

    return { password: characters.join("") };
  }
};
