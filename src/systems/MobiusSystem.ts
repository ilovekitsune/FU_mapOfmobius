import {
  continents,
  countries,
  islands,
  settings,
  type Continent,
  type Spacecraft,
  type SpacecraftStop
} from "../data";
import { getIslandPosition } from "./IslandMovement";

export interface TravelOption {
  mode: "flight" | "portal" | "land" | "docked" | "shuttle";
  label: string;
  duration: string;
  available: boolean;
}

export interface UpcomingMeeting {
  meeting: Continent["meetings"][number];
  daysUntil: number;
  daysElapsed: number;
  isActive: boolean;
}

export interface SpacecraftPosition {
  x: number;
  y: number;
  mode: "landed" | "hovering" | "patrolling" | "transit";
  continentId?: string;
  fromContinentId?: string;
  toContinentId?: string;
}

function getOrbitPosition(angleDegrees: number): { x: number; y: number } {
  const angle = (angleDegrees * Math.PI) / 180;
  return {
    x: settings.orbit.centerX + settings.orbit.radiusX * Math.sin(angle),
    y: settings.orbit.centerY - settings.orbit.radiusY * Math.sin(2 * angle)
  };
}

function getOrbitTangent(angleDegrees: number): { x: number; y: number } {
  const angle = (angleDegrees * Math.PI) / 180;
  return {
    x: settings.orbit.radiusX * Math.cos(angle),
    y: -2 * settings.orbit.radiusY * Math.cos(2 * angle)
  };
}

function getOrbitAngle(continent: Continent, day: number): number {
  if (continent.movement === "anchored") return continent.orbitAngle;
  const orbitPeriodDays = continent.orbitPeriodDays ?? settings.continentDrift.orbitPeriodDays;
  return continent.orbitAngle
    + settings.orbit.direction * (day / orbitPeriodDays) * 360;
}

function getCycleDay(day: number): number {
  return ((day % settings.cycleDays) + settings.cycleDays) % settings.cycleDays;
}

function smoothProgress(progress: number): number {
  return progress * progress * (3 - 2 * progress);
}

interface MeetingTiming {
  elapsedDays: number;
  daysUntilStart: number;
  daysSinceEnd: number;
  isActive: boolean;
}

function getMeetingTiming(meeting: Continent["meetings"][number], currentDay: number): MeetingTiming {
  if (!Number.isInteger(meeting.durationDays) || meeting.durationDays < 1 || meeting.durationDays > settings.cycleDays) {
    throw new Error(`Meeting on day ${meeting.day} has an invalid duration.`);
  }
  const startDay = getCycleDay(meeting.day);
  const cycleDay = getCycleDay(currentDay);
  const elapsedDays = (cycleDay - startDay + settings.cycleDays) % settings.cycleDays;
  const daysUntilStart = (startDay - cycleDay + settings.cycleDays) % settings.cycleDays;
  return {
    elapsedDays,
    daysUntilStart,
    daysSinceEnd: elapsedDays - meeting.durationDays,
    isActive: elapsedDays < meeting.durationDays
  };
}

function findMeetingPartner(continent: Continent, meeting: Continent["meetings"][number], meetingDay: number): Continent | undefined {
  if (meeting.targetContinentId) {
    const target = continents.find((item) => item.id === meeting.targetContinentId);
    return target?.movement === "anchored" && meeting.mode === "edge" ? target : undefined;
  }
  return continents.find((item) =>
    item.id !== continent.id
    && item.movement === "drifting"
    && item.meetings.some((other) =>
      !other.targetContinentId
      && getCycleDay(other.day) === meetingDay
      && other.mode === meeting.mode
      && other.durationDays === meeting.durationDays
      && other.connection === meeting.connection
    )
  );
}

export function getContinentPosition(continent: Continent, day: number): { x: number; y: number } {
  if (continent.movement === "anchored") return getOrbitPosition(continent.orbitAngle);
  const index = continents.findIndex((item) => item.id === continent.id);
  const currentAngle = getOrbitAngle(continent, day);
  const position = getOrbitPosition(currentAngle);
  const approachDays = Math.max(0, settings.continentDrift.meetingApproachDays);

  let strongestInfluence = 0;
  let rendezvousAngle = currentAngle;
  let radialOffset = 0;

  for (const meeting of continent.meetings) {
    const meetingDay = getCycleDay(meeting.day);
    const timing = getMeetingTiming(meeting, day);
    let influence = 0;
    let rendezvousDay = day;
    if (timing.isActive) {
      influence = 1;
    } else if (approachDays > 0 && timing.daysUntilStart > 0 && timing.daysUntilStart <= approachDays) {
      influence = smoothProgress(1 - timing.daysUntilStart / approachDays);
      rendezvousDay += timing.daysUntilStart;
    } else if (approachDays > 0 && timing.daysSinceEnd >= 0 && timing.daysSinceEnd < approachDays) {
      influence = smoothProgress(1 - (timing.daysSinceEnd + 1) / approachDays);
    }
    if (influence <= strongestInfluence) continue;
    if (meeting.mode === "edge" && meeting.connection !== "land") continue;

    const partner = findMeetingPartner(continent, meeting, meetingDay);
    if (!partner) continue;

    const meetingAngle = getOrbitAngle(continent, rendezvousDay);
    const partnerAngle = getOrbitAngle(partner, rendezvousDay);
    const side = index < continents.indexOf(partner) ? -1 : 1;
    strongestInfluence = influence;
    if (partner.movement === "anchored") {
      const partnerPosition = getOrbitPosition(partnerAngle);
      const gap = getEdgeContactAngleOffset((offset) =>
        getSurfaceGap(
          continent,
          getOrbitPosition(partnerAngle + offset * side),
          partner,
          partnerPosition
        )
      );
      rendezvousAngle = partnerAngle + gap * side;
      radialOffset = 0;
      continue;
    }

    const angleDifference = ((partnerAngle - meetingAngle + 540) % 360) - 180;
    const sharedAngle = meetingAngle + angleDifference / 2;
    if (meeting.mode === "inner") {
      rendezvousAngle = sharedAngle;
      radialOffset = ((continent.height + partner.height) / 2)
        * settings.continentDrift.innerMeetingGapRatio * side;
    } else {
      const gap = getEdgeContactAngleOffset((offset) =>
        getSurfaceGap(
          continent,
          getOrbitPosition(sharedAngle - offset),
          partner,
          getOrbitPosition(sharedAngle + offset)
        )
      );
      rendezvousAngle = sharedAngle + gap * side;
      radialOffset = 0;
    }
  }

  if (strongestInfluence === 0) return position;

  const angleDifference = ((rendezvousAngle - currentAngle + 540) % 360) - 180;
  const rendezvousPosition = getOrbitPosition(currentAngle + angleDifference * strongestInfluence);
  if (radialOffset === 0) return rendezvousPosition;

  const tangent = getOrbitTangent(rendezvousAngle);
  const tangentLength = Math.hypot(tangent.x, tangent.y);
  return {
    x: rendezvousPosition.x - (tangent.y / tangentLength) * radialOffset * strongestInfluence,
    y: rendezvousPosition.y + (tangent.x / tangentLength) * radialOffset * strongestInfluence
  };
}

function getSpacecraftStopPosition(
  spacecraft: Spacecraft,
  stop: SpacecraftStop,
  day: number
): { x: number; y: number } {
  const continent = continents.find((item) => item.id === stop.continentId);
  if (!continent) throw new Error(`Spacecraft "${spacecraft.id}" references unknown continent "${stop.continentId}".`);
  const position = getContinentPosition(continent, day);
  if (stop.positionMode === "landed") {
    return { x: position.x, y: position.y + continent.height * 0.16 };
  }

  const hoverY = position.y - continent.height / 2 - spacecraft.height / 2 - 8;
  if (stop.positionMode === "hovering") return { x: position.x, y: hoverY };

  const patrolRadius = stop.patrolRadius ?? 24;
  const patrolPeriodDays = stop.patrolPeriodDays ?? 4;
  const angle = ((day - stop.day) / patrolPeriodDays) * Math.PI * 2;
  return {
    x: position.x + Math.cos(angle) * patrolRadius,
    y: hoverY + Math.sin(angle) * patrolRadius * 0.35
  };
}

export function validateSpacecraftStops(spacecraftId: string, stops: SpacecraftStop[]): void {
  if (stops.length === 0) {
    throw new Error(`Spacecraft "${spacecraftId}" must have at least one scheduled stop.`);
  }
  for (let index = 0; index < stops.length; index += 1) {
    const stop = stops[index];
    if (!Number.isInteger(stop.day)
      || stop.day < settings.timeline.startDay
      || stop.day > settings.timeline.endDay) {
      throw new Error(`Spacecraft "${spacecraftId}" has a stop outside the timeline.`);
    }
    if (!Number.isInteger(stop.stayDays) || stop.stayDays < 0) {
      throw new Error(`Spacecraft "${spacecraftId}" has an invalid stay duration.`);
    }
    if (!["landed", "hovering", "patrolling"].includes(stop.positionMode)) {
      throw new Error(`Spacecraft "${spacecraftId}" has an invalid stop position mode.`);
    }
    if (!continents.some((continent) => continent.id === stop.continentId)) {
      throw new Error(`Spacecraft "${spacecraftId}" references unknown continent "${stop.continentId}".`);
    }
    if (stop.positionMode === "patrolling"
      && ((stop.patrolRadius !== undefined && (!Number.isFinite(stop.patrolRadius) || stop.patrolRadius <= 0))
        || (stop.patrolPeriodDays !== undefined && (!Number.isFinite(stop.patrolPeriodDays) || stop.patrolPeriodDays <= 0)))) {
      throw new Error(`Spacecraft "${spacecraftId}" has invalid patrol settings.`);
    }
    if (index > 0 && stops[index - 1].day + stops[index - 1].stayDays >= stop.day) {
      throw new Error(`Spacecraft "${spacecraftId}" must depart before its next stop.`);
    }
  }
}

export function getSpacecraftPosition(spacecraft: Spacecraft, day: number): SpacecraftPosition {
  if (!Number.isFinite(spacecraft.width) || spacecraft.width <= 0
    || !Number.isFinite(spacecraft.height) || spacecraft.height <= 0) {
    throw new Error(`Spacecraft "${spacecraft.id}" has invalid dimensions.`);
  }
  validateSpacecraftStops(spacecraft.id, spacecraft.stops);

  const firstStop = spacecraft.stops[0];
  if (day < firstStop.day) {
    const position = getSpacecraftStopPosition(spacecraft, firstStop, day);
    return { ...position, mode: firstStop.positionMode, continentId: firstStop.continentId };
  }

  for (let index = 0; index < spacecraft.stops.length - 1; index += 1) {
    const stop = spacecraft.stops[index];
    const nextStop = spacecraft.stops[index + 1];
    if (day === stop.day || day < stop.day + stop.stayDays) {
      const position = getSpacecraftStopPosition(spacecraft, stop, day);
      return { ...position, mode: stop.positionMode, continentId: stop.continentId };
    }
    if (day < nextStop.day) {
      const departureDay = stop.day + stop.stayDays;
      const fromPosition = getSpacecraftStopPosition(spacecraft, stop, departureDay);
      const toPosition = getSpacecraftStopPosition(spacecraft, nextStop, nextStop.day);
      const progress = (day - departureDay) / (nextStop.day - departureDay);
      return {
        x: fromPosition.x + (toPosition.x - fromPosition.x) * progress,
        y: fromPosition.y + (toPosition.y - fromPosition.y) * progress,
        mode: "transit",
        fromContinentId: stop.continentId,
        toContinentId: nextStop.continentId
      };
    }
  }

  const stop = spacecraft.stops[spacecraft.stops.length - 1];
  const position = getSpacecraftStopPosition(spacecraft, stop, day);
  return { ...position, mode: stop.positionMode, continentId: stop.continentId };
}

export function getUpcomingMeeting(continentId: string, currentDay: number): UpcomingMeeting | undefined {
  const continent = continents.find((item) => item.id === continentId);
  if (!continent) return undefined;
  const scheduledMeetings = continent.movement === "anchored"
    ? continents
      .filter((item) => item.movement === "drifting")
      .flatMap((item) => item.meetings
        .filter((meeting) => meeting.targetContinentId === continent.id)
        .map((meeting) => ({ meeting, owner: item })))
    : continent.meetings.map((meeting) => ({ meeting, owner: continent }));
  const upcomingMeetings = scheduledMeetings.flatMap(({ meeting, owner }) => {
    const meetingDay = getCycleDay(meeting.day);
    if (!findMeetingPartner(owner, meeting, meetingDay)) return [];
    const timing = getMeetingTiming(meeting, currentDay);
    return [{
      meeting,
      daysUntil: timing.isActive ? 0 : timing.daysUntilStart,
      daysElapsed: timing.isActive ? timing.elapsedDays : 0,
      isActive: timing.isActive
    }];
  });
  return upcomingMeetings.sort((left, right) => left.daysUntil - right.daysUntil)[0];
}

export function getMeetingDays(continentId: string, currentDay: number): number {
  return getUpcomingMeeting(continentId, currentDay)?.daysUntil ?? Number.POSITIVE_INFINITY;
}

interface TravelEndpoint {
  width: number;
  height: number;
  shape?: Continent["shape"];
  circular?: boolean;
}

function getSurfaceGap(
  from: TravelEndpoint,
  fromPosition: { x: number; y: number },
  to: TravelEndpoint,
  toPosition: { x: number; y: number }
): number {
  const dx = toPosition.x - fromPosition.x;
  const dy = toPosition.y - fromPosition.y;
  const centerDistance = Math.hypot(dx, dy);
  if (centerDistance === 0) return 0;

  const directionX = dx / centerDistance;
  const directionY = dy / centerDistance;
  const getRadius = (endpoint: TravelEndpoint) => {
    if (endpoint.circular) return endpoint.width / 2;
    if (endpoint.shape === "circle") return Math.min(endpoint.width, endpoint.height) / 2;
    if (endpoint.shape === "square") {
      const halfSide = Math.min(endpoint.width, endpoint.height) / 2;
      return halfSide * (Math.abs(directionX) + Math.abs(directionY));
    }
    if (endpoint.shape === "rectangle") {
      return (endpoint.width * Math.abs(directionX) + endpoint.height * Math.abs(directionY)) / 2;
    }
    return Math.hypot(endpoint.width * directionX / 2, endpoint.height * directionY / 2);
  };
  const fromRadius = getRadius(from);
  const toRadius = getRadius(to);
  return Math.max(0, centerDistance - fromRadius - toRadius);
}

function getEdgeContactAngleOffset(surfaceGapAt: (offsetDegrees: number) => number): number {
  let lower = 0;
  let upper = 1;
  while (surfaceGapAt(upper) === 0 && upper < 90) {
    lower = upper;
    upper = Math.min(upper * 2, 90);
  }
  if (surfaceGapAt(upper) === 0) {
    throw new Error("Unable to find a separated position for an edge meeting.");
  }

  for (let iteration = 0; iteration < 32; iteration += 1) {
    const midpoint = (lower + upper) / 2;
    if (surfaceGapAt(midpoint) === 0) lower = midpoint;
    else upper = midpoint;
  }
  return (lower + upper) / 2;
}

function getMeetingBetween(
  first: Continent,
  second: Continent,
  cycleDay: number
): Continent["meetings"][number] | undefined {
  const findScheduledMeeting = (continent: Continent, partner: Continent) => {
    if (continent.movement !== "drifting") return undefined;
    return continent.meetings.find((meeting) => {
      if (!getMeetingTiming(meeting, cycleDay).isActive) return false;
      if (meeting.targetContinentId) return meeting.targetContinentId === partner.id;
      const meetingDay = getCycleDay(meeting.day);
      return partner.movement === "drifting" && partner.meetings.some((other) =>
        !other.targetContinentId
        && getCycleDay(other.day) === meetingDay
        && other.mode === meeting.mode
        && other.durationDays === meeting.durationDays
        && other.connection === meeting.connection
        && getMeetingTiming(other, cycleDay).isActive
      );
    });
  };
  return findScheduledMeeting(first, second) ?? findScheduledMeeting(second, first);
}

export function getTravelOptions(fromId: string, toId: string, day: number): TravelOption[] {
  const fromContinent = continents.find((item) => item.id === fromId);
  const toContinent = continents.find((item) => item.id === toId);
  const fromIsland = islands.find((item) => item.id === fromId);
  const toIsland = islands.find((item) => item.id === toId);
  if ((!fromContinent && !fromIsland) || (!toContinent && !toIsland) || fromId === toId) return [];

  const fromPosition = fromContinent
    ? getContinentPosition(fromContinent, day)
    : getIslandPosition(fromIsland!, day);
  const toPosition = toContinent
    ? getContinentPosition(toContinent, day)
    : getIslandPosition(toIsland!, day);
  const fromEndpoint: TravelEndpoint = fromContinent
    ? fromContinent
    : { width: fromIsland!.size, height: fromIsland!.size, circular: true };
  const toEndpoint: TravelEndpoint = toContinent
    ? toContinent
    : { width: toIsland!.size, height: toIsland!.size, circular: true };
  const distance = getSurfaceGap(fromEndpoint, fromPosition, toEndpoint, toPosition);
  const meeting = fromContinent && toContinent
    ? getMeetingBetween(fromContinent, toContinent, getCycleDay(day))
    : undefined;
  const innerMeeting = meeting?.mode === "inner";
  const landContact = meeting?.mode === "edge" && meeting.connection === "land";

  const options: TravelOption[] = [
    {
      mode: "flight",
      label: settings.travel.flightLabel,
      duration: innerMeeting
        ? `約 ${settings.travel.innerMeetingFlightDays} 日`
        : `${Math.max(settings.travel.minimumFlightDays, Math.ceil(distance / settings.travel.flightDistancePerDay))} 日`,
      available: true
    },
    {
      mode: "portal",
      label: settings.travel.portalLabel,
      duration: settings.travel.instantLabel,
      available: true
    }
  ];

  if (landContact) {
    options.push({
      mode: "land",
      label: settings.travel.landLabel,
      duration: `${Math.max(settings.travel.minimumLandHours, Math.ceil(distance / settings.travel.landDistancePerHour))} 小時`,
      available: true
    });
  }

  if (meeting?.connection === "docked") {
    options.push({
      mode: "docked",
      label: settings.travel.dockedLabel,
      duration: settings.travel.dockedDurationLabel,
      available: true
    });
  } else if (meeting?.connection === "alongside") {
    options.push({
      mode: "shuttle",
      label: settings.travel.alongsideLabel,
      duration: settings.travel.alongsideDurationLabel,
      available: true
    });
  }

  return options;
}

export function getMeetingLabel(day: number): string {
  const selectedCountry = countries.find((country) => country.id === settings.initialSelectedId);
  const continentId = selectedCountry?.continentId ?? settings.initialSelectedId;
  const upcoming = getUpcomingMeeting(continentId, day);
  if (!upcoming) return "尚未排定";
  if (upcoming.isActive) return "交會中";
  return upcoming.daysUntil === 0 ? "今日交會" : `${upcoming.daysUntil} 日後交會`;
}
