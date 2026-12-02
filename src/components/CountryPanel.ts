import { continents, countries, islands, settings, type Spacecraft } from "../data";
import { getSpacecraftPosition, getTravelOptions, getUpcomingMeeting } from "../systems/MobiusSystem";
import { getProsperityScore, prosperityBenefits } from "../systems/Prosperity";

const articleContentCache = new Map<string, Promise<{ markdown: string; url: string }>>();

const escapeHtml = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const renderInlineMarkdown = (value: string, articleUrl: string): string => {
  const placeholders: string[] = [];
  const preserve = (html: string): string => {
    const key = `\u0000${placeholders.length}\u0000`;
    placeholders.push(html);
    return key;
  };
  let content = value.replace(/`([^`]+)`/g, (_match, code: string) => preserve(`<code>${escapeHtml(code)}</code>`));
  content = content.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label: string, href: string) => {
    try {
      const url = new URL(href, new URL(articleUrl, window.location.href));
      if (!["http:", "https:", "mailto:"].includes(url.protocol)) return escapeHtml(label);
      return preserve(`<a href="${escapeHtml(url.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`);
    } catch {
      return escapeHtml(label);
    }
  });
  content = escapeHtml(content)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/__(.+?)__/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/_(.+?)_/g, "<em>$1</em>");
  return content.replace(/\u0000(\d+)\u0000/g, (_match, index: string) => placeholders[Number(index)]);
};

const renderMarkdown = (markdown: string, articleUrl: string): string => {
  const output: string[] = [];
  let paragraph: string[] = [];
  let listType: "ul" | "ol" | undefined;
  const flushParagraph = () => {
    if (paragraph.length) output.push(`<p>${renderInlineMarkdown(paragraph.join(" "), articleUrl)}</p>`);
    paragraph = [];
  };
  const closeList = () => {
    if (listType) output.push(`</${listType}>`);
    listType = undefined;
  };

  markdown.split(/\r?\n/).forEach((line) => {
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    const listItem = /^\s*(?:([-*+])|(\d+)\.)\s+(.+)$/.exec(line);
    if (heading) {
      flushParagraph();
      closeList();
      const level = Math.min(heading[1].length + 2, 6);
      output.push(`<h${level}>${renderInlineMarkdown(heading[2], articleUrl)}</h${level}>`);
    } else if (listItem) {
      flushParagraph();
      const nextType = listItem[2] ? "ol" : "ul";
      if (listType !== nextType) {
        closeList();
        listType = nextType;
        output.push(`<${listType}>`);
      }
      output.push(`<li>${renderInlineMarkdown(listItem[3], articleUrl)}</li>`);
    } else if (/^\s*>\s?/.test(line)) {
      flushParagraph();
      closeList();
      output.push(`<blockquote><p>${renderInlineMarkdown(line.replace(/^\s*>\s?/, ""), articleUrl)}</p></blockquote>`);
    } else if (/^\s*(---+|\*\*\*+|___+)\s*$/.test(line)) {
      flushParagraph();
      closeList();
      output.push("<hr>");
    } else if (!line.trim()) {
      flushParagraph();
      closeList();
    } else {
      closeList();
      paragraph.push(line.trim());
    }
  });
  flushParagraph();
  closeList();
  return output.join("");
};

const loadCountryArticle = (file: string): Promise<{ markdown: string; url: string }> => {
  const pathParts = file.split("/");
  if (!/^[\w.-]+(?:\/[\w.-]+)*\.md$/i.test(file) || pathParts.some((part) => part === "." || part === "..")) {
    return Promise.reject(new Error(`文章檔名無效：${file}`));
  }
  const url = `${import.meta.env.BASE_URL}assets/countries/${pathParts.map(encodeURIComponent).join("/")}`;
  const cached = articleContentCache.get(url);
  if (cached) return cached;

  const request = fetch(url).then(async (response) => {
    if (!response.ok) throw new Error(`載入失敗（HTTP ${response.status}）`);
    return response.text().then((markdown) => ({ markdown, url }));
  });
  articleContentCache.set(url, request);
  request.catch(() => articleContentCache.delete(url));
  return request;
};

export class CountryPanel {
  constructor(
    private detailsRoot: HTMLElement,
    private travelRoot: HTMLElement,
    private onSelect: (id: string) => void,
    private onDepartureChange: (id: string) => void
  ) {}

  render(selectedId: string, day: number, departureId: string, spacecrafts: Spacecraft[]): void {
    const country = countries.find((item) => item.id === selectedId);
    const island = islands.find((item) => item.id === selectedId);
    const continent = continents.find((item) => item.id === selectedId);

    if (island) {
      this.detailsRoot.innerHTML = `
        <div class="panel-kicker">漂移空島 · ${island.movement === "anchored" ? "已固定" : "高速漂移"}</div>
        <h2>${island.name}</h2>
        <p class="panel-description">${island.description}</p>
        <div class="detail-card"><span>地下城</span><strong>${island.dungeon ?? "無已知地下城"}</strong></div>
        <div class="detail-card"><span>移動狀態</span><strong>${island.movement === "anchored" ? "受外力固定" : "未施加外力 · 頻繁變位"}</strong></div>
        ${island.dungeon ? `<div class="dungeon-note"><span>核心與遺跡</span><p>核心失效後，地下城會成為普通廢墟；核心不限定是物品，也可能是一種存在。</p></div>` : ""}
        <div class="panel-divider"></div>
        <p class="small-note">虛空海中的小空島若未受外力固定，會以高頻率漂移；追蹤座標隨旅行日改變，靠近前請先確認航道。</p>
        <button class="text-button" data-action="island">在地圖上定位 <span>↗</span></button>`;
    } else if (continent) {
      const nations = continent.countryIds
        .map((id) => countries.find((item) => item.id === id))
        .filter((item) => item !== undefined);
      const nextMeeting = getUpcomingMeeting(continent.id, day);
      const meetingLabel = nextMeeting?.meeting.mode === "inner"
        ? "環內上下交會"
        : nextMeeting?.meeting.connection === "land"
          ? "大陸接觸"
          : nextMeeting?.meeting.connection === "docked"
            ? "飛船停靠"
            : nextMeeting?.meeting.connection === "alongside"
              ? "飛船並行"
              : "飛行會合";
      const meetingTimingLabel = nextMeeting?.isActive
        ? nextMeeting.meeting.durationDays > 1
          ? `交會中 · 第 ${nextMeeting.daysElapsed + 1}/${nextMeeting.meeting.durationDays} 日`
          : "交會中"
        : nextMeeting
          ? `約 ${nextMeeting.daysUntil} 日後 · 持續 ${nextMeeting.meeting.durationDays} 日`
          : "";
      this.detailsRoot.innerHTML = `
        <div class="panel-kicker">大陸 · ${continent.movement === "anchored" ? "固定" : "環帶漂流"}</div>
        <h2>${continent.name}</h2>
        <p class="panel-description">${continent.description}</p>
        <div class="detail-card"><span>所屬國家</span><strong>${nations.length ? nations.map((item) => item.name).join("、") : "待玩家共同設定"}</strong></div>
        <div class="detail-card"><span>${nextMeeting?.isActive ? "目前交會" : "下次交會"}</span><strong>${nextMeeting ? `${meetingTimingLabel} · ${meetingLabel}` : "尚未排定"}</strong></div>
        <div class="panel-divider"></div>
        <p class="small-note">${continent.subtitle}</p>
        ${nations.length ? `<div class="country-list">${nations.map((item) => `<button class="country-chip" data-country="${item.id}"><i style="--country-color:${item.color}"></i>${item.name}<span>›</span></button>`).join("")}</div>` : `<div class="dungeon-note"><span>共創空白</span><p>國家、政體、科技與魔法設定尚未定案，留待玩家填寫。</p></div>`}`;
    } else if (country) {
      const home = continents.find((item) => item.id === country.continentId);
      const prosperity = getProsperityScore(country.status);
      const upcomingMeeting = getUpcomingMeeting(country.continentId, day);
      const meetingMode = upcomingMeeting?.isActive ? upcomingMeeting.meeting.mode : undefined;
      const meetingConnection = upcomingMeeting?.isActive ? upcomingMeeting.meeting.connection : undefined;
      const isProsperityTriggered = prosperity !== undefined && prosperity >= 10 && meetingMode !== undefined;
      const landRangeRadius = settings.travel.landDistancePerHour * settings.travel.landTravelHoursPerDay;
      const isLandConnection = meetingMode === "edge" && meetingConnection === "land";
      const activeMeetingLabel = meetingMode === "inner"
        ? "環內交會"
        : meetingConnection === "land"
          ? "大陸接觸"
          : meetingConnection === "docked"
            ? "飛船停靠"
            : meetingConnection === "alongside"
              ? "飛船並行"
              : "飛行會合";
      const activeTravelLabel = isLandConnection ? "陸行" : "飛行";
      const activeRangeRadius = isLandConnection ? landRangeRadius : settings.travel.flightDistancePerDay;
      const prosperityDetails = prosperity === undefined ? "" : `
        <section class="prosperity-benefits" aria-label="繁榮度效果">
          <div class="panel-divider"></div>
          <div class="prosperity-benefits-heading"><span class="eyebrow">PROSPERITY · 交會範圍</span><strong>繁榮度 ${prosperity}</strong></div>
          <p class="small-note">${isProsperityTriggered
            ? `目前${activeMeetingLabel}中：依 1 日${activeTravelLabel}範圍（${activeRangeRadius} 地圖單位）判定，已達門檻的繁榮度效果正在觸發。`
            : meetingMode
              ? `目前為${activeMeetingLabel}，但繁榮度尚未達 10，沒有繁榮度效果觸發。`
              : `繁榮度圈圈平時可手動顯示；交會／接觸有效期間均可觸發。陸行接觸以 1 日陸行（${landRangeRadius} 單位）計算，其餘連接方式以 1 日飛行（${settings.travel.flightDistancePerDay} 單位）計算。`}</p>
          <ol>
            ${prosperityBenefits.map((benefit) => {
              const isUnlocked = prosperity >= benefit.threshold;
              const status = !isUnlocked ? "未解鎖" : isProsperityTriggered ? "繁榮度觸發中" : "已達門檻";
              return `<li class="prosperity-benefit ${isUnlocked ? "is-unlocked" : "is-locked"}">
                <span class="prosperity-benefit-tier prosperity-tier-${benefit.threshold}">${benefit.threshold}+</span>
                <div><strong>${benefit.title}</strong><p>${benefit.description}</p></div>
                <span class="prosperity-benefit-state ${isProsperityTriggered && isUnlocked ? "is-active" : ""}">${status}</span>
              </li>`;
            }).join("")}
          </ol>
        </section>`;
      this.detailsRoot.innerHTML = `
        <div class="panel-kicker">國家檔案 · ${home?.name ?? "未知大陸"}</div>
        <h2>${country.name}</h2>
        <p class="country-motto">「${country.motto}」</p>
        <p class="panel-description">${country.description}</p>
        <div class="detail-card"><span>首都</span><strong>${country.capital}</strong></div>
        <div class="detail-card"><span>現況</span><strong class="status-text">${country.status}</strong></div>
        ${prosperityDetails}
        <div class="country-details">${country.details.map((detail) => `<div class="detail-card"><span>${detail.label}</span><strong>${detail.value}</strong></div>`).join("")}</div>
        ${country.articles?.length ? `
          <section class="country-articles" aria-label="${country.name}設定檔文章">
            <div class="panel-divider"></div>
            <div class="country-articles-heading"><span class="eyebrow">COUNTRY ARCHIVE</span><h3>國家設定檔</h3></div>
            ${country.articles.map((article, index) => `
              <article class="country-article">
                <h4>${article.title}</h4>
                <div class="country-article-content" data-country-article="${index}" aria-live="polite">正在載入文章…</div>
              </article>
            `).join("")}
          </section>
        ` : ""}
        `;
      country.articles?.forEach((article, index) => {
        const articleRoot = this.detailsRoot.querySelector<HTMLElement>(`[data-country-article="${index}"]`);
        if (!articleRoot) throw new Error(`Article container for "${article.title}" was not found.`);
        loadCountryArticle(article.file).then(({ markdown, url }) => {
          if (articleRoot.isConnected) articleRoot.innerHTML = renderMarkdown(markdown, url);
        }).catch((error: unknown) => {
          if (!articleRoot.isConnected) return;
          const message = error instanceof Error ? error.message : "未知錯誤";
          articleRoot.textContent = `文章載入失敗：${message}`;
          articleRoot.classList.add("is-error");
        });
      });
    } else {
      this.detailsRoot.innerHTML = `<div class="empty-panel"><span class="empty-icon">✦</span><h2>迷失於航圖</h2><p>選擇一座大陸、國家或空島，查看它的故事。</p></div>`;
    }

    const locations = [...continents, ...islands];
    this.travelRoot.innerHTML = `
      <div class="section-heading"><span>航路推演</span><span>${settings.timeline.yearLabel} · ${settings.timeline.dayLabel} ${String(day).padStart(2, "0")}</span></div>
      <label class="select-label" for="departure">出發地</label>
      <select id="departure" class="destination-select">${locations.map((item) => `<option value="${item.id}" ${item.id === departureId ? "selected" : ""}>${item.name}</option>`).join("")}</select>
      <label class="select-label" for="destination">目的地</label>
      <select id="destination" class="destination-select"></select>
      <div class="travel-options" id="travel-options"></div>`;

    const departureSelect = this.travelRoot.querySelector<HTMLSelectElement>("#departure");
    const destinationSelect = this.travelRoot.querySelector<HTMLSelectElement>("#destination");
    const travelHost = this.travelRoot.querySelector<HTMLElement>("#travel-options");
    const renderDestinations = (preferredId?: string) => {
      if (!departureSelect || !destinationSelect) return;
      const destinations = locations.filter((item) => item.id !== departureSelect.value);
      const selectedDestination = destinations.find((item) => item.id === preferredId) ?? destinations[0];
      destinationSelect.innerHTML = destinations.map((item) =>
        `<option value="${item.id}" ${item.id === selectedDestination?.id ? "selected" : ""}>${item.name}</option>`
      ).join("");
    };
    const renderOptions = () => {
      if (!departureSelect || !destinationSelect || !travelHost) return;
      const options = getTravelOptions(departureSelect.value, destinationSelect.value, day);
      travelHost.innerHTML = options.map((option) => `
        <div class="travel-option ${option.available ? "" : "is-unavailable"}">
          <span class="travel-icon">${option.mode === "flight" ? "✧" : option.mode === "portal" ? "◎" : option.mode === "land" ? "⌁" : option.mode === "docked" ? "⚓" : "⇄"}</span>
          <span>${option.label}<small>${option.available ? option.duration : settings.travel.unavailableLabel}</small></span>
          <span class="travel-state">${option.available ? "可用" : "—"}</span>
        </div>`).join("");
    };
    renderDestinations();
    renderOptions();
    departureSelect?.addEventListener("change", () => {
      if (!departureSelect) return;
      this.onDepartureChange(departureSelect.value);
    });
    destinationSelect?.addEventListener("change", renderOptions);

    const spacecraftRoot = document.createElement("section");
    spacecraftRoot.className = "spacecraft-planner";
    this.travelRoot.append(spacecraftRoot);
    this.renderSpacecraftPlanner(spacecraftRoot, spacecrafts, day);

    this.detailsRoot.querySelectorAll<HTMLButtonElement>("[data-country]").forEach((button) => {
      button.addEventListener("click", () => this.onSelect(button.dataset.country ?? ""));
    });
  }

  private renderSpacecraftPlanner(root: HTMLElement, spacecrafts: Spacecraft[], day: number): void {
    const locations = continents;
    root.innerHTML = `
      <div class="panel-divider"></div>
      <div class="spacecraft-planner-heading"><span class="eyebrow">STARSHIP · SCHEDULE</span><h3>蒼芎號預定行程</h3></div>
      <p class="small-note">行程依旅行日推演；抵達日為停靠起始日，停留結束後依預定航線前往下一站。</p>
      ${spacecrafts.map((spacecraft) => {
        const position = getSpacecraftPosition(spacecraft, day);
        const currentLocation = position.mode === "transit"
          ? `${locations.find((item) => item.id === position.fromContinentId)?.name ?? "未知"} → ${locations.find((item) => item.id === position.toContinentId)?.name ?? "未知"} · 航行中`
          : `${locations.find((item) => item.id === position.continentId)?.name ?? "未知"} · ${
            position.mode === "landed" ? "已降落" : position.mode === "hovering" ? "懸浮待命" : "空中巡航"
          }`;
        return `
          <section class="spacecraft-schedule" aria-label="${escapeHtml(spacecraft.name)}預定行程">
            <div class="spacecraft-current"><strong>${escapeHtml(spacecraft.name)}</strong><span>旅行日 ${day}：${escapeHtml(currentLocation)}</span></div>
            <ol class="spacecraft-itinerary">
              ${spacecraft.stops.map((stop, index) => {
                const hasNextStop = index < spacecraft.stops.length - 1;
                const isCurrent = day >= stop.day
                  && (!hasNextStop || day < stop.day + stop.stayDays || (stop.stayDays === 0 && day === stop.day));
                const status = day < stop.day ? "預定" : isCurrent ? "目前停靠" : "已離站";
                const stopLocation = locations.find((item) => item.id === stop.continentId)?.name ?? "未知大陸";
                const modeLabel = stop.positionMode === "landed"
                  ? "降落"
                  : stop.positionMode === "hovering"
                    ? "上空懸浮待命"
                    : "上空巡航";
                const stayLabel = !hasNextStop
                  ? "最後一站 · 持續停留"
                  : stop.stayDays > 0
                    ? `停留 ${stop.stayDays} 日`
                    : "抵達後即啟程";
                return `
                  <li class="spacecraft-itinerary-stop ${isCurrent ? "is-current" : ""}">
                    <span class="spacecraft-stop-day">第 ${stop.day} 日</span>
                    <div class="spacecraft-stop-details">
                      <strong>${escapeHtml(stopLocation)}</strong>
                      <span>${modeLabel} · ${stayLabel}</span>
                    </div>
                    <span class="spacecraft-stop-status">${status}</span>
                  </li>`;
              }).join("")}
            </ol>
          </section>`;
      }).join("")}
      ${spacecrafts.length === 0 ? `<p class="small-note">目前沒有已排定的飛船行程。</p>` : ""}`;
  }
}
