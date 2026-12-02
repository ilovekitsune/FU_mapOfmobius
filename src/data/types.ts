export interface ContinentMeeting {
  day: number;
  durationDays: number;
  mode: "inner" | "edge";
  connection: "flight" | "land" | "docked" | "alongside";
  targetContinentId?: string;
}

export interface Continent {
  id: string;
  name: string;
  subtitle: string;
  shape: "irregular" | "circle" | "square" | "rectangle" | "spaceship";
  width: number;
  height: number;
  rotation: number;
  orbitAngle: number;
  orbitPeriodDays?: number;
  movement: "drifting" | "anchored";
  countryIds: string[];
  description: string;
  meetings: ContinentMeeting[];
}

export interface SpacecraftStop {
  day: number;
  continentId: string;
  stayDays: number;
  positionMode: "landed" | "hovering" | "patrolling";
  patrolRadius?: number;
  patrolPeriodDays?: number;
}

export interface Spacecraft {
  id: string;
  name: string;
  width: number;
  height: number;
  stops: SpacecraftStop[];
}

export interface CountryDetail {
  label: string;
  value: string;
}

export interface CountryArticle {
  title: string;
  file: string;
}

export interface Country {
  id: string;
  name: string;
  continentId: string;
  motto: string;
  status: string;
  capital: string;
  description: string;
  color: string;
  details: CountryDetail[];
  articles?: CountryArticle[];
}

export interface SkyIsland {
  id: string;
  name: string;
  x: number;
  y: number;
  size: number;
  movement: "drifting" | "anchored";
  orbitPeriodDays?: number;
  dungeon?: string;
  description: string;
  phase: number;
}

export interface WorldEvent {
  day: number;
  title: string;
  description: string;
  locationId?: string;
  type: "story" | "meeting" | "warning";
}

export interface HistoricalEvent {
  date: string;
  title: string;
  description: string;
}

export interface SettingCardParagraph {
  text: string;
  emphasis?: boolean;
}

export interface SettingCard {
  eyebrow: string;
  title: string;
  className?: string;
  status: "進行中" | "失效" | "完成" | "可領賞";
  paragraphs: SettingCardParagraph[];
}

export interface TimelineSettings {
  startDay: number;
  endDay: number;
  step: number;
  marks: number[];
  yearLabel: string;
  heading: string;
  resetLabel: string;
  previousDayLabel: string;
  nextDayLabel: string;
  previousDayAriaLabel: string;
  nextDayAriaLabel: string;
  sliderAriaLabel: string;
  dayLabel: string;
  eventDayPrefix: string;
  nextEventPrefix: string;
  locationButtonLabel: string;
  emptyTitle: string;
  emptyDescription: string;
  quietLabel: string;
  eventTypeLabels: Record<WorldEvent["type"], string>;
  eventTypeIcons: Record<WorldEvent["type"], string>;
}

export interface WorldSettings {
  initialDay: number;
  initialSelectedId: string;
  cycleDays: number;
  orbit: {
    centerX: number;
    centerY: number;
    radiusX: number;
    radiusY: number;
    direction: 1 | -1;
  };
  timeline: TimelineSettings;
  continentDrift: {
    orbitPeriodDays: number;
    meetingApproachDays: number;
    innerMeetingGapRatio: number;
  };
  islandDrift: {
    daysPerCycle: number;
  };
  travel: {
    flightDistancePerDay: number;
    minimumFlightDays: number;
    landDistancePerHour: number;
    minimumLandHours: number;
    landTravelHoursPerDay: number;
    innerMeetingFlightDays: number;
    flightLabel: string;
    portalLabel: string;
    landLabel: string;
    dockedLabel: string;
    dockedDurationLabel: string;
    alongsideLabel: string;
    alongsideDurationLabel: string;
    instantLabel: string;
    unavailableLabel: string;
  };
}

export interface WorldData {
  settings: WorldSettings;
  continents: Continent[];
  countries: Country[];
  islands: SkyIsland[];
  events: WorldEvent[];
  history: HistoricalEvent[];
}
