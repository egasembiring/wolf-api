import { fetchJson, createHttpError } from "../shared/provider.js";

export default {
  name: "pokemon",
  category: "search",
  description: "Look up Pokémon stats and abilities from PokéAPI",
  method: ["GET"],
  cache: 3600,
  params: {
    name: {
      type: "string",
      required: true,
      description: "Pokémon name or numeric ID"
    }
  },
  execute: async (_req, _res, { input, signal }) => {
    const name = input.name.toLowerCase();
    if (!/^[a-z0-9-]{1,60}$/.test(name)) {
      throw createHttpError("Parameter 'name' contains unsupported characters");
    }

    const data = await fetchJson(
      `https://pokeapi.co/api/v2/pokemon/${encodeURIComponent(name)}`,
      { signal, source: "PokéAPI" }
    );
    if (!Number.isInteger(data?.id) || !Array.isArray(data?.types)) {
      throw createHttpError("PokéAPI returned an invalid Pokémon record", 502);
    }
    return {
      id: data.id,
      name: data.name,
      height: data.height,
      weight: data.weight,
      base_experience: data.base_experience,
      image: data.sprites?.front_default || null,
      types: data.types.map((entry) => entry.type.name),
      abilities: data.abilities.map((entry) => entry.ability.name),
      stats: data.stats.map((entry) => ({
        name: entry.stat.name,
        base: entry.base_stat
      }))
    };
  }
};
