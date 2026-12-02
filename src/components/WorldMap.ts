import { continents, countries, islands, settings } from "../data";
import { getContinentPosition, getSpacecraftPosition, getUpcomingMeeting } from "../systems/MobiusSystem";
import { getIslandPosition } from "../systems/IslandMovement";
import { getProsperityScore, getProsperityTier, prosperityBenefits } from "../systems/Prosperity";
import type { WorldStateSnapshot } from "../systems/WorldState";

let mapInstanceCount = 0;

const landShape = (
  x: number,
  y: number,
  width: number,
  height: number,
  shape: "irregular" | "circle" | "square" | "rectangle" | "spaceship"
) => {
  if (shape === "circle") {
    const radius = Math.min(width, height) / 2;
    return `M ${x - radius} ${y} A ${radius} ${radius} 0 1 0 ${x + radius} ${y} A ${radius} ${radius} 0 1 0 ${x - radius} ${y} Z`;
  }
  if (shape === "square") {
    const side = Math.min(width, height);
    return `M ${x - side / 2} ${y - side / 2} H ${x + side / 2} V ${y + side / 2} H ${x - side / 2} Z`;
  }
  if (shape === "rectangle") {
    return `M ${x - width / 2} ${y - height / 2} H ${x + width / 2} V ${y + height / 2} H ${x - width / 2} Z`;
  }
  if (shape === "spaceship") {
    const point = (horizontal: number, vertical: number) =>
      `${x + width * (horizontal / 100 - 0.5)} ${y + height * (vertical / 100 - 0.5)}`;
    return `M ${point(0, 55)}
      Q ${point(8, 51)} ${point(17, 49)}
      L ${point(66, 43)}
      L ${point(72, 39)} ${point(76, 40)}
      L ${point(78, 30)} ${point(83, 27)}
      L ${point(87, 30)} ${point(87, 39)}
      L ${point(92, 40)} ${point(96, 37)}
      L ${point(100, 43)} ${point(96, 48)}
      L ${point(100, 53)} ${point(96, 58)}
      L ${point(100, 64)} ${point(95, 68)}
      L ${point(90, 64)} ${point(86, 65)}
      L ${point(82, 76)} ${point(77, 73)}
      L ${point(74, 61)} ${point(67, 60)}
      L ${point(18, 62)}
      Q ${point(7, 61)} ${point(0, 55)}
      Z`;
  }
  return `M ${x - width * 0.46} ${y - height * 0.1}
   L ${x - width * 0.34} ${y - height * 0.38}
   L ${x - width * 0.08} ${y - height * 0.48}
   L ${x + width * 0.11} ${y - height * 0.35}
   L ${x + width * 0.4} ${y - height * 0.4}
   L ${x + width * 0.48} ${y - height * 0.12}
   L ${x + width * 0.33} ${y + height * 0.11}
   L ${x + width * 0.4} ${y + height * 0.34}
   L ${x + width * 0.13} ${y + height * 0.47}
   L ${x - width * 0.08} ${y + height * 0.31}
   L ${x - width * 0.35} ${y + height * 0.39}
   L ${x - width * 0.49} ${y + height * 0.13} Z`;
};

const spaceshipDetails = (x: number, y: number, width: number, height: number) => `
  <path class="land-detail" d="
    M ${x - width * 0.36} ${y + height * 0.07} L ${x + width * 0.48} ${y - height * 0.06}
    M ${x + width * 0.22} ${y - height * 0.08} L ${x + width * 0.24} ${y - height * 0.23} L ${x + width * 0.31} ${y - height * 0.27} L ${x + width * 0.36} ${y - height * 0.23} L ${x + width * 0.36} ${y - height * 0.05}
    M ${x + width * 0.28} ${y - height * 0.28} L ${x + width * 0.28} ${y - height * 0.4}
    M ${x + width * 0.48} ${y + height * 0.12} L ${x + width * 0.53} ${y + height * 0.28} L ${x + width * 0.58} ${y + height * 0.12}
    M ${x + width * 0.67} ${y - height * 0.05} L ${x + width * 0.77} ${y - height * 0.14} L ${x + width * 0.84} ${y - height * 0.03}
    M ${x + width * 0.67} ${y + height * 0.1} L ${x + width * 0.77} ${y + height * 0.19} L ${x + width * 0.84} ${y + height * 0.08}" />`;

export class WorldMap {
  private readonly mapId = `world-map-${++mapInstanceCount}`;

  constructor(private root: HTMLElement, private onSelect: (id: string) => void) {}

  render(state: WorldStateSnapshot): void {
    const continentMarkup = continents.map((continent, index) => {
      const position = getContinentPosition(continent, state.day);
      const isSelected = continent.countryIds.includes(state.selectedId) || continent.id === state.selectedId;
      const upcomingMeeting = getUpcomingMeeting(continent.id, state.day);
      const activeMeeting = upcomingMeeting?.isActive ? upcomingMeeting.meeting : undefined;
      const fill = ["land-rose", "land-plum", "land-ash"][index % 3];
      const meetingLabel = activeMeeting?.mode === "inner"
        ? "環內交會"
        : activeMeeting?.connection === "land"
          ? "大陸接觸"
          : activeMeeting?.connection === "docked"
            ? "飛船停靠"
            : activeMeeting?.connection === "alongside"
              ? "飛船並行"
              : "飛行會合";
      const activeMeetingStatus = activeMeeting && upcomingMeeting
        ? activeMeeting.durationDays > 1
          ? `${meetingLabel} · 第 ${upcomingMeeting.daysElapsed + 1}/${activeMeeting.durationDays} 日`
          : meetingLabel
        : "";
      const shape = landShape(position.x, position.y, continent.width, continent.height, continent.shape);
      const shapeDetails = continent.shape === "spaceship"
        ? spaceshipDetails(position.x, position.y, continent.width, continent.height)
        : continent.shape === "irregular"
          ? `<path class="land-detail" d="M ${position.x - 38} ${position.y - 12} Q ${position.x - 3} ${position.y - 48} ${position.x + 19} ${position.y - 11} T ${position.x + 56} ${position.y + 16}" />`
          : "";
      return `
        <g class="landmass ${isSelected ? "is-selected" : ""}" data-id="${continent.id}" tabindex="0" role="button" aria-label="選擇${continent.name}">
          <path class="land-shadow" transform="translate(0 9)" d="${shape}" />
          <path class="land ${fill}" d="${shape}" />
          ${shapeDetails}
          <circle class="land-beacon ${activeMeeting ? "beacon-active" : ""}" cx="${position.x + continent.width * 0.28}" cy="${position.y - continent.height * 0.19}" r="4" />
          <text class="map-label" x="${position.x}" y="${position.y + 5}">${continent.name}</text>
          <text class="map-sub-label" x="${position.x}" y="${position.y + 25}">${activeMeeting ? activeMeetingStatus : continent.subtitle}</text>
        </g>`;
    }).join("");

    const islandMarkup = islands.map((island) => {
      const position = getIslandPosition(island, state.day);
      const active = island.id === state.selectedId;
      return `
        <g class="sky-island ${active ? "is-selected" : ""}" data-id="${island.id}" tabindex="0" role="button" aria-label="選擇${island.name}">
          <ellipse class="island-shadow" cx="${position.x}" cy="${position.y + island.size * 0.66}" rx="${island.size * 1.4}" ry="5" />
          <path d="M ${position.x - island.size} ${position.y} Q ${position.x - island.size * 0.6} ${position.y - island.size} ${position.x} ${position.y - island.size * 0.62} Q ${position.x + island.size} ${position.y - island.size * 0.8} ${position.x + island.size} ${position.y} Q ${position.x} ${position.y + island.size * 0.25} ${position.x - island.size} ${position.y}Z" />
          <circle class="island-glow" cx="${position.x}" cy="${position.y - 2}" r="2.2" />
          <text class="island-label" x="${position.x}" y="${position.y + island.size + 15}">${island.name}</text>
        </g>`;
    }).join("");

    const spacecraftMarkup = state.spacecrafts.map((spacecraft) => {
      const position = getSpacecraftPosition(spacecraft, state.day);
      const positionName = (continentId?: string) =>
        continents.find((continent) => continent.id === continentId)?.name ?? continentId ?? "";
      const locationLabel = position.mode === "transit"
        ? `${positionName(position.fromContinentId)} → ${positionName(position.toContinentId)} · 航行中`
        : position.mode === "landed"
          ? `停靠於${positionName(position.continentId)} · 已降落`
          : position.mode === "hovering"
            ? `${positionName(position.continentId)}上空 · 懸浮待命`
            : `${positionName(position.continentId)}上空 · 空中巡航`;
      const shape = landShape(position.x, position.y, spacecraft.width, spacecraft.height, "spaceship");
      return `
        <g class="spacecraft-marker spacecraft-${position.mode}" role="img" aria-label="${spacecraft.name}：${locationLabel}">
          <title>${spacecraft.name}：${locationLabel}</title>
          <path class="spacecraft-shadow" transform="translate(0 5)" d="${shape}" />
          <path class="spacecraft-hull" d="${shape}" />
          ${spaceshipDetails(position.x, position.y, spacecraft.width, spacecraft.height)}
          <text class="spacecraft-label" x="${position.x}" y="${position.y - spacecraft.height * 0.62}">${spacecraft.name}</text>
          <text class="spacecraft-status" x="${position.x}" y="${position.y + spacecraft.height * 0.7 + 12}">${locationLabel}</text>
        </g>`;
    }).join("");

    const activeProsperityMeetingModes = new Set<"inner" | "edge">();
    const activeProsperityConnections = new Set<string>();
    const activeProsperityTiers = new Set<number>();
    const activeProsperityCountries = new Set<string>();
    const landRangeRadius = settings.travel.landDistancePerHour * settings.travel.landTravelHoursPerDay;
    const countryNodes = continents.flatMap((continent) => {
      const continentCountries = countries.filter((country) => country.continentId === continent.id);
      const position = getContinentPosition(continent, state.day);
      const markerRadius = Math.min(continent.width, continent.height) * 0.22;
      const upcomingMeeting = getUpcomingMeeting(continent.id, state.day);
      const meetingMode = upcomingMeeting?.isActive ? upcomingMeeting.meeting.mode : undefined;
      const meetingConnection = upcomingMeeting?.isActive ? upcomingMeeting.meeting.connection : undefined;
      return continentCountries.map((country, index) => {
        const angle = -Math.PI / 2 + (index * 2 * Math.PI) / continentCountries.length;
        const x = position.x + Math.cos(angle) * markerRadius;
        const y = position.y + Math.sin(angle) * markerRadius;
        const prosperity = getProsperityScore(country.status);
        const prosperityTier = prosperity === undefined ? 0 : getProsperityTier(prosperity);
        const isProsperityTriggered = prosperityTier > 0 && meetingMode !== undefined;
        if (isProsperityTriggered && meetingMode && prosperity !== undefined) {
          activeProsperityMeetingModes.add(meetingMode);
          if (meetingConnection) activeProsperityConnections.add(meetingConnection);
          activeProsperityCountries.add(country.name);
          prosperityBenefits.forEach((benefit) => {
            if (prosperity >= benefit.threshold) activeProsperityTiers.add(benefit.threshold);
          });
        }
        const isLandConnection = meetingMode === "edge" && meetingConnection === "land";
        const prosperityRangeRadius = isLandConnection
          ? landRangeRadius
          : settings.travel.flightDistancePerDay;
        const showProsperityRange = state.prosperityRangeVisible || isProsperityTriggered;
        const prosperityRange = prosperity === undefined
          ? ""
          : `<circle class="prosperity-range prosperity-tier-${prosperityTier} ${isProsperityTriggered ? "is-triggering" : ""} ${showProsperityRange ? "" : "is-hidden"}" cx="${x}" cy="${y}" r="${prosperityRangeRadius}">
              <title>${country.name}繁榮度 ${prosperity}：${isProsperityTriggered ? "繁榮度觸發中" : "尚未觸發"}，${isLandConnection ? "1日陸行" : "1日飛行"}範圍半徑 ${prosperityRangeRadius} 地圖單位</title>
            </circle>`;
        return `${prosperityRange}<circle class="country-dot ${country.id === state.selectedId ? "is-selected" : ""}" data-id="${country.id}" cx="${x}" cy="${y}" r="5" style="--country-color:${country.color}" tabindex="0" role="button" aria-label="選擇${country.name}" />`;
      });
    }).join("");

    const { centerX, centerY, radiusX, radiusY } = settings.orbit;
    const left = centerX - radiusX;
    const right = centerX + radiusX;
    const upper = centerY - radiusY * 0.88;
    const lower = centerY + radiusY * 0.88;
    const innerControl = centerX + radiusX * 0.244;
    const outerControl = centerX - radiusX * 0.244;
    const orbitPath = `M ${centerX} ${centerY} C ${innerControl} ${upper} ${right} ${upper} ${right} ${centerY} C ${right} ${lower} ${innerControl} ${lower} ${centerX} ${centerY} C ${outerControl} ${upper} ${left} ${upper} ${left} ${centerY} C ${left} ${lower} ${outerControl} ${lower} ${centerX} ${centerY}`;
    const orbitDirectionPath = settings.orbit.direction === 1
      ? `M ${centerX} ${centerY} C ${innerControl} ${upper} ${right} ${upper} ${right} ${centerY}`
      : `M ${centerX} ${centerY} C ${outerControl} ${lower} ${left} ${lower} ${left} ${centerY}`;

    this.root.innerHTML = `
      <svg class="world-svg" viewBox="0 0 1200 760" style="transform:scale(${state.zoom});transform-origin:center center" role="img" aria-label="莫比烏斯∞軌道上的星域地圖">
        <defs>
          <radialGradient id="${this.mapId}-void-glow">
            <stop offset="0%" stop-color="#dc4d9f" stop-opacity=".22" />
            <stop offset="70%" stop-color="#8c367f" stop-opacity=".08" />
            <stop offset="100%" stop-color="#17111c" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="${this.mapId}-mobius-band" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#f08ac6" />
            <stop offset="30%" stop-color="#744476" />
            <stop offset="52%" stop-color="#382542" />
            <stop offset="76%" stop-color="#a64d87" />
            <stop offset="100%" stop-color="#f08ac6" />
          </linearGradient>
          <marker id="${this.mapId}-orbit-arrow" markerWidth="10" markerHeight="10" refX="7" refY="5" orient="auto">
            <path d="M 0 0 L 8 5 L 0 10 Z" fill="#ffd2ed" />
          </marker>
          <pattern id="${this.mapId}-star-grid" width="83" height="79" patternUnits="userSpaceOnUse">
            <circle cx="12" cy="18" r="1" fill="#ffe4f5" opacity=".34" />
            <circle cx="63" cy="49" r=".8" fill="#ed75b7" opacity=".42" />
          </pattern>
          <filter id="${this.mapId}-pink-blur"><feGaussianBlur stdDeviation="9" /></filter>
          <filter id="${this.mapId}-band-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="9" />
          </filter>
        </defs>
        <rect width="1200" height="760" fill="url(#${this.mapId}-star-grid)" />
        <ellipse class="void-glow" cx="600" cy="403" rx="265" ry="248" fill="url(#${this.mapId}-void-glow)" />
        <g class="mobius-band ${state.mobiusVisible ? "" : "is-hidden"}" aria-label="莫比烏斯∞形移動軌道">
          <path class="band-halo" style="filter:url(#${this.mapId}-band-glow)" d="${orbitPath}" />
          <path class="band-ribbon" style="stroke:url(#${this.mapId}-mobius-band)" d="${orbitPath}" />
          <path class="band-edge" d="${orbitPath}" />
          <path class="orbit-direction" marker-end="url(#${this.mapId}-orbit-arrow)" d="${orbitDirectionPath}" />
          <path class="band-twist-seam" d="M ${centerX - 20} ${centerY - 8} Q ${centerX} ${centerY} ${centerX + 20} ${centerY + 8}" />
          <text class="band-label" x="${centerX + radiusX * 0.51}" y="${centerY - radiusY * 0.9}">莫比烏斯之環</text>
          <text class="band-label-en" x="${centerX + radiusX * 0.51}" y="${centerY - radiusY * 0.83}">大陸沿∞形曲線環行 · 中央交會</text>
        </g>
        <path class="void-current" style="filter:url(#${this.mapId}-pink-blur)" d="M 438 262 Q 585 320 668 394 T 792 536" />
        <text class="void-label" x="602" y="426">虛 空 海</text>
        <text class="void-caption" x="602" y="448">THE LUMINOUS VOID</text>
        ${continentMarkup}
        ${islandMarkup}
        ${spacecraftMarkup}
        ${countryNodes}
        <g class="map-compass" transform="translate(1083 111)">
          <circle r="22" />
          <path d="M 0 -15 L 5 3 L 0 0 L -5 3 Z" />
          <text x="0" y="-30">N</text>
        </g>
        <g class="map-scale" transform="translate(63 682)">
          <path d="M 0 0 H 92 M 0 -5 V 5 M 92 -5 V 5" />
          <text x="46" y="19">環帶航程示意</text>
        </g>
      </svg>
      <div class="map-legend">
        <span><i class="legend-dot legend-country"></i>國家</span>
        <span><i class="legend-dot legend-island"></i>漂移空島</span>
        <span><i class="legend-band"></i>莫比烏斯之環</span>
      </div>
      ${state.prosperityRangeVisible || activeProsperityMeetingModes.size > 0 ? `
        <div class="prosperity-legend" aria-label="繁榮度圈圈級距">
          <strong>${activeProsperityMeetingModes.size > 0
            ? `繁榮度觸發中・${[...activeProsperityMeetingModes].map((mode) => mode === "inner" ? "環內交會" : "大陸接觸").join("、")}`
            : "繁榮度影響範圍"}</strong>
          ${activeProsperityCountries.size > 0
            ? `<span>觸發國家：${[...activeProsperityCountries].join("、")}</span>`
            : ""}
          ${activeProsperityConnections.size > 0
            ? `<span>接通方式：${[...activeProsperityConnections].map((connection) => connection === "land" ? "陸行" : connection === "docked" ? "飛船停靠" : connection === "alongside" ? "飛船接駁" : "飛行").join("、")}</span>`
            : ""}
          <span>環內交會：1日飛行 ${settings.travel.flightDistancePerDay} 單位；大陸接觸：1日陸行 ${landRangeRadius} 單位</span>
          <span class="${activeProsperityTiers.has(10) ? "is-active" : ""}"><i class="prosperity-legend-swatch prosperity-tier-10"></i>10+ 金錢消耗減半${activeProsperityTiers.has(10) ? "・觸發中" : ""}</span>
          <span class="${activeProsperityTiers.has(15) ? "is-active" : ""}"><i class="prosperity-legend-swatch prosperity-tier-15"></i>15+ 免費休息・旅行骰上限 d8${activeProsperityTiers.has(15) ? "・觸發中" : ""}</span>
          <span class="${activeProsperityTiers.has(20) ? "is-active" : ""}"><i class="prosperity-legend-swatch prosperity-tier-20"></i>20+ 反派消耗雙倍終極點${activeProsperityTiers.has(20) ? "・觸發中" : ""}</span>
        </div>
      ` : ""}
    `;

    this.root.querySelectorAll<SVGElement>("[data-id], .country-dot").forEach((node) => {
      const select = () => {
        const id = node.getAttribute("data-id");
        if (id) this.onSelect(id);
      };
      node.addEventListener("click", select);
      node.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          select();
        }
      });
    });
  }
}
