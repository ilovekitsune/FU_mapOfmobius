import rawWorldData from "./world.json";
import spacecraftScheduleData from "./spacecrafts.json";
import settingCardsData from "./settingCards.json";
import type { SettingCard, Spacecraft, WorldData } from "./types";

const worldData = rawWorldData as WorldData;

export const { settings, continents, countries, islands, history } = worldData;
export const spacecrafts = spacecraftScheduleData as Spacecraft[];
export const events = [...worldData.events].sort((left, right) => left.day - right.day);
export const settingCards = settingCardsData as SettingCard[];
export type {
  Continent,
  ContinentMeeting,
  Country,
  CountryDetail,
  HistoricalEvent,
  SettingCard,
  SettingCardParagraph,
  SkyIsland,
  Spacecraft,
  SpacecraftStop,
  TimelineSettings,
  WorldEvent,
  WorldSettings
} from "./types";
