# Supported games and limits

Route Six supports 35 games. Team Planner and Progress Planner work in all of
them. The [README](../README.md#supported-games) lists them.

Each game has its own data. Route Six does not copy encounters, types or
story gates from one game to another. For example, Red uses the Generation I
types, and Ruby and Sapphire have different roaming Pokémon.

## What "available" means

A Pokémon is available when you **could** get it at the selected progress
point in that game. Route Six does not read your save, so it does not know
what you already own.

Route Six counts:

- Wild encounters, including fishing, surfing, Headbutt and other methods.
- Starters, gifts, eggs, fossils and fixed encounters.
- Roaming Pokémon after their release event.
- Trades with characters in the game.
- Breeding at the Day Care.
- Evolutions, with their level, item, time and other requirements.
- Max Raid Battles and Dynamax Adventures in Sword and Shield.

Route Six does not count:

- Trades with other players. Pokémon that evolve only by trade show as blocked.
- Transfers from other games, Pokémon GO and the Poké Ball Plus.
- External events and distributions, such as the Eon Ticket or a Mew event.
- Pokémon that only appear in the other version of a game. When the paired
  version has one, the details, team warnings and PNG export name that version.

## What Route Six does not track

Route Six shows a possible path. It does not track:

- Money, Game Corner coins or items in your bag.
- Catch combos and Lures in Let's Go.
- Statue and Diglett bonuses in the Grand Underground. A hideaway Pokémon
  shows its level at the first progress point where it appears. Its level
  rises with your badges.
- The clock, the day of the week, the season or a daily swarm.
- Where a roaming Pokémon is now.
- Friendship values or how many times you used a one-time source.

When an encounter depends on the time, season or a daily event, the details
say so. Check that condition in your game.

## Choices and one-time sources

Some games make you choose, such as one starter or one fossil. Some sources
give only one Pokémon. Progress Planner warns you when your team needs
choices that you cannot all make in one playthrough.

## Level limits

When you turn on level limits, a progress point with a next boss uses the
highest level in that boss's team. Points without a next boss, such as after
the Champion, have no level limit. A Pokémon that needs a higher level is not available
yet. It shows as later when a later progress point allows it. A Pokémon that
you could already get stays available.

In Sun, Moon, Ultra Sun and Ultra Moon, the progress points follow the island
trials instead of Gyms.

## Sword and Shield

The Isle of Armor and The Crown Tundra count when "Include expansions" is on.
Turn it off if you do not own the Expansion Pass. Both expansions open after
your first visit to the Wild Area.

Wild Pokémon above your catch limit are not available yet. The limit is level
20 with no badges and rises by 5 with each badge. It ends with the eighth
badge. Fixed encounters use it too. Max Raid Battles, Dynamax Adventures,
gifts and trades do not.

Each Max Raid Battle source names one den. Other dens with the same access
can have the same Pokémon. The expansion areas use the wild levels that
Bulbapedia lists. In the game, these levels change with your badges.

## Legends: Arceus

The progress points are the missions. The level limit uses the next Noble
Pokémon or story battle: Kleavor (18), Lilligant (30), Arcanine (36),
Electrode (46), Avalugg (56), the lake trials (58), Kamado (62), Dialga or
Palkia (65), Volo with Giratina (70) and Arceus (75). Your Galaxy Team rank
decides which levels obey you in battle. Route Six does not use it as a limit.

Each wild source names an area, not a smaller place inside it. Some places
need a ride Pokémon, but the sources do not show this. Space-time distortions
start when you reach the Crimson Mirelands. Massive mass outbreaks start with
Mission 20. Ordinary mass outbreaks add no new Pokémon and are not listed.

Hisui has no breeding. Items for evolution come from the trading post, which
opens at First Star rank. Darkrai and Shaymin need save data from other games.

## Report a problem

If a location, level or requirement is wrong,
[open an issue](https://github.com/luisleineweber/route-six/issues). Include
the game, the progress point and the Pokémon.
