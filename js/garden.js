const gardens = [
  { name: "장미 정원", points: [0, 30, 100, 250, 500], stages: ["씨앗과 화분", "새싹", "꽃밭", "작은 온실", "장미 온실"] },
  { name: "벚꽃 정원", points: [501, 750, 1000, 1250, 1500], stages: ["연못가 묘목", "꽃망울", "첫 벚꽃", "나무다리", "벚꽃 정자"] },
  { name: "해바라기 정원", points: [1501, 1875, 2250, 2625, 3000], stages: ["언덕의 새싹", "푸른 잎", "황금 들판", "풍차", "햇살 농장"] },
  { name: "단풍 정원", points: [3001, 3500, 4000, 4500, 5000], stages: ["어린 단풍", "노란 잎", "가을 산책길", "돌계단", "단풍 정자"] },
  { name: "눈꽃 정원", points: [5001, 5625, 6250, 6875, 7500], stages: ["첫눈", "어린 전나무", "겨울 숲", "통나무집", "눈꽃 오두막"] }
];

// 이름, 가격, 정원 너비에 대한 그림 크기
const decorations = [
  ["나무 벤치", 30, .2], ["테이블", 30, .16], ["그네", 60, .24], ["가로등", 25, .22], ["랜턴", 15, .1],
  ["전구 장식", 40, .28], ["분수", 80, .22], ["연못", 70, .26], ["돌길", 20, .26], ["울타리", 20, .24],
  ["장미 아치", 60, .26], ["작은 풍차", 70, .26], ["물뿌리개", 10, .1], ["새집", 25, .17], ["화분", 15, .11]
];
// 저장된 배치 번호는 기존 식물 20종, 미션 식물 12종, 장식품 순서다.
const decorStart = 32;

function buyDecoration(stats, index) {
  if (!Number.isInteger(index) || !decorations[index] || stats.owned.includes(index)) return false;
  const price = decorations[index][1];
  if (stats.coins < price) return false;
  stats.coins -= price;
  stats.owned.push(index);
  return true;
}

function ownsItem(stats, id) {
  if (!Number.isInteger(id) || id < 0) return false;
  if (id < plants.length) return !!stats.plants[id];
  if (id < decorStart) return !!stats.missionPlants[id - plants.length];
  return stats.owned.includes(id - decorStart);
}

function itemName(id) {
  return id < plants.length ? plants[id] : id < decorStart ? missionFlowers[id - plants.length] : decorations[id - decorStart][0];
}

function itemSize(id) {
  return id < decorStart ? .13 : decorations[id - decorStart][2];
}

// x는 그림 가운데, y는 바닥이 닿는 위치다. 정원의 가로세로 비율은 3:2로 본다.
function placeItem(item, x, y) {
  const size = itemSize(item.id);
  const fit = (value, min, max) => Math.round(Math.min(max, Math.max(min, value)) * 1000) / 1000;
  item.x = fit(x, size / 2, 1 - size / 2);
  item.y = fit(y, size * 1.5, 1);
}

// 앞쪽에 놓은 것이 뒤쪽 것을 가린다. 연못과 돌길은 바닥이라 늘 맨 뒤에 둔다.
function itemDepth({ id, y }) {
  return Math.round(y * 1000) + (["연못", "돌길"].includes(itemName(id)) ? 0 : 1001);
}

function itemPicture(id) {
  return `background-position:${id % 8 * 100 / 7}% ${Math.floor(id / 8) * 20}%`;
}

function itemStyle(item) {
  return `left:${item.x * 100}%;top:${item.y * 100}%;width:${itemSize(item.id) * 100}%;z-index:${itemDepth(item)};${itemPicture(item.id)}`;
}

function currentGarden(stats) {
  return stats.garden ?? latestGarden(stats.points);
}

function latestGarden(points) {
  return gardens.filter(garden => points >= garden.points[0]).length - 1;
}

function gardenStage(points) {
  return themeStage(points, 0);
}

function themeStage(points, index) {
  return gardens[index].points.filter(minimum => minimum <= points).length;
}

function gardenImage(index, stage) {
  return "./assets/garden-" + (index * 5 + stage) + ".webp";
}

function paintGarden(stats) {
  const { points } = stats;
  const index = currentGarden(stats);
  const garden = gardens[index];
  const stage = themeStage(points, index);
  const picture = document.querySelector("#garden img");
  const src = gardenImage(index, stage);
  if (picture.getAttribute("src") !== src) {
    picture.src = src;
    picture.alt = garden.name + " · " + garden.stages[stage - 1];
  }
  document.querySelector("#garden .items").innerHTML = stats.layouts[index].map(item =>
    `<span class="item" style="${itemStyle(item)}"></span>`).join("");
  const growth = document.querySelector("#growth");
  growth.max = garden.points[4] - garden.points[0];
  growth.value = points - garden.points[0];
  document.querySelector("#points").textContent = points + " P";
  document.querySelector("#stage").textContent = garden.name + " · " + stage + "단계";
}

function levelCard(stats) {
  const { level, title } = playerLevel(stats.points);
  return `<div class="level-card"><strong>Lv.${level} · ${title}</strong><span>다음 레벨까지 ${100 - stats.points % 100} P</span>
    <progress aria-label="다음 레벨 진행도" max="100" value="${stats.points % 100}"></progress></div>`;
}

function renderMissions(panel, stats) {
  const today = dayKey();
  const { daily, weekly, monday, sunday } = missions(stats, today);
  const count = stats.missionPlants.length;
  const rows = tasks => tasks.map(({ name, goal, value, points }) => {
    const done = value >= goal;
    return `<div class="quest ${done ? "done" : ""}"><b>${name}</b>
      <span>${Math.min(value, goal)} / ${goal}</span><strong>${done ? "지급 " : ""}+${points} P</strong>
      <progress aria-label="${name}" max="${goal}" value="${Math.min(value, goal)}"></progress></div>`;
  }).join("");
  panel.innerHTML = `${levelCard(stats)}
    <h3>오늘의 미션<span>${today.slice(5).replace("-", ".")} · 자정 갱신</span></h3>
    ${rows(daily)}
    <p class="rule">세 가지 모두 달성하면 +20 P ${daily.every(t => t.value >= t.goal) ? "· 지급 완료" : ""}</p>
    <h3>주간 챌린지<span>${monday.slice(5)} ~ ${sunday.slice(5)}</span></h3>${rows(weekly)}
    <div class="flower-goal">${count < missionFlowers.length ?
      `${flowerIcon(count)}<div><b>다음 식물 · ${missionFlowers[count]}</b><br>미션 ${3 - stats.missionCount % 3}개 더 달성하면 획득</div>` :
      "미션 식물 12종을 모두 모았어요."}</div>
    <h3>연속 완료<span>현재 ${streak(stats)}일</span></h3>
    <div class="milestones">${Object.entries(streakRewards).map(([days, points]) =>
      `<div class="${streak(stats) >= Number(days) ? "reached" : ""}">${days}일<br>+${points} P</div>`).join("")}</div>
    <p class="rule">처음 보상을 받는 문제만 집계합니다. 연습·친구 대결·직접 입력은 제외됩니다.</p>`;
}

function renderReport(panel, stats, month = new Date()) {
  const y = month.getFullYear();
  const m = month.getMonth();
  const start = offset => dayKey(new Date(y, m + offset, 1));
  const current = sumDays(stats, start(0), start(1));
  const previous = sumDays(stats, start(-1), start(0));
  const attempts = data => data.easyPlayed + data.mediumPlayed + data.hardPlayed;
  const tile = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  const delta = n => (n > 0 ? "+" : "") + n;
  const breakdown = ["easy", "medium", "hard"].map((key, i) => {
    const played = current[key + "Played"];
    const won = current[key];
    const rate = played ? Math.round(won / played * 100) : 0;
    const name = ["초급", "중급", "고급"][i];
    return `<div class="rate"><b>${name}</b><progress aria-label="${name} 완료율" max="100" value="${rate}"></progress>
      <span>${played ? won + " / " + played + "판 · " + rate + "%" : "기록 없음"}</span></div>`;
  }).join("");
  panel.innerHTML = `<div class="months"><button>이전 달</button><b>${y}년 ${m + 1}월</b>
    <button ${start(1) > dayKey() ? "disabled" : ""}>다음 달</button></div>
    ${!attempts(current) ? '<p class="empty-month">이달에 기록된 풀이가 없어요.</p>' :
      `<h3>월간 리포트<span>${current.points} P 획득</span></h3>
      <dl>${tile("플레이 시간", formatTime(current.time))}${tile("완료", current.wins + "판")}
      ${tile("평균 풀이", current.wins ? formatTime(current.solvedTime / current.wins) : "—")}
      ${tile("무실수", current.clean + "판")}${tile("무힌트", current.solo + "판")}${tile("새 식물", current.flowers + "종")}</dl>
      <h4>난이도별 완료율</h4>${breakdown}
      <h4>지난달과 비교</h4>
      ${attempts(previous) ? `<dl>${tile("완료", delta(current.wins - previous.wins) + "판")}
        ${tile("포인트", delta(current.points - previous.points) + " P")}
        ${tile("새 식물", delta(current.flowers - previous.flowers) + "종")}</dl>` : "지난달 기록이 없어 비교할 수 없어요."}`}
    <p class="rule">업데이트 이후 기록입니다. 시간은 분:초로 표시합니다. 미니는 초급, 전문가는 고급에 포함됩니다.</p>`;
  panel.querySelectorAll("button").forEach((button, i) => {
    button.onclick = () => renderReport(panel, stats, new Date(y, m + (i ? 1 : -1), 1));
  });
}

function flowerIcon(i) {
  return `<span aria-hidden="true" class="mission-flower" style="background-position:${i % 4 * 100 / 3}% ${Math.floor(i / 4) * 50}%"></span>`;
}

function renderGardens(panel, stats, save, edit) {
  const current = currentGarden(stats);
  panel.innerHTML = `<h3>나의 정원<span>${stats.points} P</span></h3>
    ${levelCard(stats)}
    <button id="decorate">정원 꾸미기 · 상점<span>${stats.coins} 코인</span></button>
    <div class="garden-list">${gardens.map((garden, i) => {
      const stage = themeStage(stats.points, i);
      const next = garden.points[stage];
      const description = stage ? stage + "단계 · " + garden.stages[stage - 1] : "잠김";
      const goal = !stage ? garden.points[0] + " P에 열림" : next ?
        garden.stages[stage] + "까지 " + (next - stats.points) + " P" : "성장 완료";
      return `<button aria-pressed="${i === current}" ${stage ? "" : "disabled"}>
        <img alt="" src="${gardenImage(i, stage || 5)}">
        <b>${garden.name}</b><span>${description}</span><small>${goal}</small></button>`;
    }).join("")}</div>
    <p class="rule">열린 정원을 누르면 게임판에 표시됩니다. 초급 10 · 중급 20 · 고급 30 P<br>힌트 없이 풀면 +5 · 오늘의 문제 +15 P</p>`;
  panel.querySelector("#decorate").onclick = edit;
  panel.querySelectorAll(".garden-list button").forEach((button, i) => {
    button.onclick = () => {
      stats.garden = i;
      paintGarden(stats);
      save();
      panel.querySelectorAll(".garden-list button").forEach(item => item.setAttribute("aria-pressed", item === button));
    };
  });
}

function openWorkshop(stats, save) {
  const page = document.querySelector("#workshop").content.cloneNode(true).firstElementChild;
  const $ = selector => page.querySelector(selector);
  const index = currentGarden(stats);
  const items = stats.layouts[index];
  const stage = themeStage(stats.points, index);
  const ground = $(".ground");
  const shelf = $(".shelf");
  const status = $("[role=status]");
  const tabs = page.querySelectorAll(".shelf-tabs button");
  let picked = null;
  let tab = 0;
  let asking = null;
  let askedAt = 0;
  $(".scene-head b").textContent = gardens[index].name + " · " + stage + "단계";
  $(".ground img").src = gardenImage(index, stage);

  function commit() {
    paintGarden(stats);
    save();
  }
  const button = id => page.querySelector(`.ground [data-id="${id}"]`);
  function pick(item) {
    picked = item;
    for (const element of ground.querySelectorAll(".item"))
      element.setAttribute("aria-pressed", Number(element.dataset.id) === item?.id);
    $("#put-away").disabled = $("#remove-item").disabled = !item;
    status.textContent = item ? itemName(item.id) + " 선택. 끌어서 옮기거나 정원의 빈 곳을 누르세요." : "";
  }
  function move(item, x, y) {
    placeItem(item, x, y);
    button(item.id).style.cssText = itemStyle(item);
  }
  function point(event) {
    const box = ground.getBoundingClientRect();
    return [(event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height];
  }
  function remove(item) {
    items.splice(items.indexOf(item), 1);
    button(item.id).remove();
    pick(null);
    commit();
    drawShelf();
    (shelf.querySelector(`[data-id="${item.id}"]`) ?? tabs[tab]).focus();
    status.textContent = itemName(item.id) + " 회수했어요. 언제든 다시 놓을 수 있어요.";
  }
  function addItem(item) {
    const element = document.createElement("button");
    element.className = "item";
    element.dataset.id = item.id;
    element.style.cssText = itemStyle(item);
    element.setAttribute("aria-label", itemName(item.id) + ", 방향키로 이동, Delete로 회수");
    let grip = null;
    element.onpointerdown = event => {
      if (event.button) return;
      pick(item);
      const [x, y] = point(event);
      grip = [item.x - x, item.y - y, item.x, item.y];
      element.setPointerCapture(event.pointerId);
    };
    element.onpointermove = event => {
      if (!grip) return;
      const [x, y] = point(event);
      move(item, x + grip[0], y + grip[1]);
    };
    element.onpointerup = element.onpointercancel = () => {
      if (grip && (grip[2] !== item.x || grip[3] !== item.y)) commit();
      grip = null;
    };
    element.onclick = () => pick(item);
    element.onkeydown = event => {
      const step = { ArrowLeft: [-.02, 0], ArrowRight: [.02, 0], ArrowUp: [0, -.02], ArrowDown: [0, .02] }[event.key];
      if (step) {
        pick(item);
        move(item, item.x + step[0], item.y + step[1]);
        commit();
      } else if (["Delete", "Backspace"].includes(event.key)) remove(item);
      else return;
      event.preventDefault();
    };
    $(".ground .items").append(element);
  }
  ground.onclick = event => {
    if (!picked || event.target.closest(".item")) return;
    const [x, y] = point(event);
    move(picked, x, y);
    commit();
  };

  function place(id) {
    let item = items.find(item => item.id === id);
    if (!item) {
      item = { id };
      // 연달아 놓을 때 한자리에 겹치지 않게 조금씩 옆으로 놓는다.
      placeItem(item, .2 + items.length * .17 % .65, .85);
      items.push(item);
      addItem(item);
      commit();
      drawShelf();
    }
    pick(item);
  }
  function buy(id) {
    const i = id - decorStart;
    const [name, price] = decorations[i];
    const lack = price - stats.coins;
    if (stats.owned.includes(i)) status.textContent = name + " 이미 가지고 있어요. 장식품 탭에서 놓을 수 있어요.";
    else if (lack > 0) status.textContent = `${name} 사려면 ${lack}코인이 더 필요해요.`;
    else if (asking !== id) {
      asking = id;
      askedAt = Date.now();
      status.textContent = `${name} ${price}코인. 한 번 더 누르면 구매해요.`;
    // 습관적인 두 번 누르기로 코인이 바로 나가지 않게 한다.
    } else if (Date.now() - askedAt > 400) {
      asking = null;
      buyDecoration(stats, i);
      commit();
      status.textContent = `${name} 구매 완료. 남은 코인 ${stats.coins}. 장식품 탭에서 놓을 수 있어요.`;
    }
    drawShelf();
  }
  function drawShelf() {
    $(".scene-head span").textContent = stats.coins + " 코인";
    tabs.forEach((button, i) => button.setAttribute("aria-pressed", i === tab));
    const shop = tab === 2;
    const ids = Array.from({ length: decorStart + decorations.length }, (_, id) => id)
      .filter(id => tab === 0 ? id < decorStart : id >= decorStart)
      .filter(id => shop || ownsItem(stats, id));
    const note = id => {
      if (!shop) return items.some(item => item.id === id) ? "놓음" : "놓기";
      if (ownsItem(stats, id)) return "보유 중";
      const price = decorations[id - decorStart][1];
      return id === asking ? "한 번 더 누르면 구매" : price + "코인" + (price > stats.coins ? ` · ${price - stats.coins} 부족` : "");
    };
    const focused = shelf.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    shelf.innerHTML = ids.map(id => `<button data-id="${id}" class="${shop && ownsItem(stats, id) ? "owned" : ""}">
      <span class="item-picture" style="${itemPicture(id)}"></span><b>${itemName(id)}</b><small>${note(id)}</small></button>`).join("") ||
      `<p>${tab ? "아직 장식품이 없어요. 상점에서 코인으로 살 수 있어요." : "아직 얻은 식물이 없어요. 새 문제를 풀면 식물을 받아요."}</p>`;
    shelf.querySelectorAll("button").forEach(card => {
      const id = Number(card.dataset.id);
      card.onclick = () => shop ? buy(id) : place(id);
    });
    if (focused) shelf.querySelector(`[data-id="${focused}"]`)?.focus();
  }
  tabs.forEach((button, i) => button.onclick = () => {
    tab = i;
    asking = null;
    drawShelf();
    shelf.scrollTop = 0;
  });
  $("#put-away").onclick = () => {
    const { id } = picked;
    pick(null);
    button(id).focus();
  };
  $("#remove-item").onclick = () => remove(picked);
  $("#photo").onclick = async () => {
    // 파일로 연 페이지에서는 브라우저가 그림을 이미지 파일로 내보내지 못하게 막는다.
    if (location.protocol === "file:") {
      status.textContent = "파일로 연 게임에서는 사진을 저장할 수 없어요. 웹 주소로 열어 주세요.";
      return;
    }
    $("#photo").disabled = true;
    try {
      await savePhoto(index, stage, items);
      status.textContent = "브라우저 다운로드 목록에서 정원 사진을 확인해 주세요.";
    } catch {
      status.textContent = "사진을 만들지 못했어요. 연결을 확인하고 다시 눌러 주세요.";
    }
    $("#photo").disabled = false;
  };
  items.forEach(addItem);
  pick(null);
  drawShelf();
  return page;
}

async function savePhoto(index, stage, items) {
  const load = async src => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
  };
  const [scene, sheet] = await Promise.all([load(gardenImage(index, stage)), load("./assets/garden-items.webp")]);
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 800;
  const pen = canvas.getContext("2d");
  pen.imageSmoothingQuality = "high";
  pen.drawImage(scene, 0, 0, canvas.width, canvas.height);
  const cell = sheet.naturalWidth / 8;
  for (const { id, x, y } of [...items].sort((a, b) => itemDepth(a) - itemDepth(b))) {
    const size = itemSize(id) * canvas.width;
    pen.drawImage(sheet, id % 8 * cell, Math.floor(id / 8) * cell, cell, cell,
      x * canvas.width - size / 2, y * canvas.height - size, size, size);
  }
  const blob = await new Promise(done => canvas.toBlob(done, "image/png"));
  if (!blob) throw new Error("사진 변환 오류");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "sudoku-garden-photo-" + dayKey() + ".png";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

function renderPlants(panel, stats) {
  const count = stats.plants.filter(Boolean).length + stats.missionPlants.length;
  const total = plants.length + missionFlowers.length;
  panel.innerHTML = `<h3>식물 도감<span>${count} / ${total} · ${Math.round(count / total * 100)}%</span></h3>
    <p class="rule">조건에 맞는 등급마다 순서대로 한 종씩 얻습니다. 전설 식물은 업적을 달성하면 얻습니다.</p>`;
  panel.insertAdjacentHTML("beforeend", `<details class="mission-book" open>
    <summary>미션 식물 · ${stats.missionPlants.length} / 12</summary>
    <div class="plant-list">${missionFlowers.map((name, i) =>
      `<div class="plant ${stats.missionPlants[i] ? "found" : ""}">${flowerIcon(i)}<b>${name}</b>
        <small>미션 ${(i + 1) * 3}개 달성</small><small>${stats.missionPlants[i] || "미획득"}</small></div>`).join("")}</div></details>`);
  for (const group of plantGroups) {
    const cards = plants.slice(group.start, group.end).map((name, offset) => {
      const i = group.start + offset;
      const date = stats.plants[i];
      const goal = group.goal || badges[group.badges[offset]][1];
      return `<div class="plant ${date ? "found" : ""}">
        <img src="./assets/plant-${i + 1}.webp" alt=""><b>${name}</b>
        <small>${goal}</small><small>${date || "미획득"}</small></div>`;
    });
    panel.insertAdjacentHTML("beforeend", `<h4>${group.name}</h4><div class="plant-list">${cards.join("")}</div>`);
  }
}

function renderCalendar(panel, stats, month = new Date()) {
  const year = month.getFullYear();
  const m = month.getMonth();
  const first = new Date(year, m, 1);
  const length = new Date(year, m + 1, 0).getDate();
  const today = dayKey();
  const days = new Set(stats.attendance);
  const daily = new Set(stats.daily);
  let count = 0;
  const squares = Array.from({ length }, (_, i) => {
    const key = dayKey(new Date(year, m, i + 1));
    const special = daily.has(key);
    if (days.has(key)) count++;
    const stamp = !days.has(key) ? "" : `<img src="./assets/plant-${special ? 14 : 2}.webp" alt="${special ? "오늘의 문제 완료" : "출석"}">`;
    return `<div ${key === today ? 'aria-current="date"' : ""}>${i + 1}${stamp}</div>`;
  });
  panel.innerHTML = `<div class="months"><button>이전 달</button><b>${year}년 ${m + 1}월</b><button>다음 달</button></div>
    <div class="calendar">${[..."일월화수목금토"].map(d => "<b>" + d + "</b>").join("")}
    ${"<span></span>".repeat(first.getDay())}${squares.join("")}</div>
    <h3>이달의 출석 ${count}일<span>현재 ${streak(stats)}일 연속</span></h3>
    <p class="rule">새 문제를 완료하면 데이지, 오늘의 문제를 당일에 완료하면 장미가 찍힙니다.</p>`;
  panel.querySelectorAll("button").forEach((button, i) => {
    button.onclick = () => {
      renderCalendar(panel, stats, new Date(year, m + (i ? 1 : -1), 1));
      panel.querySelectorAll("button")[i].focus();
    };
  });
}

if (typeof module !== "undefined") module.exports = { gardenStage, themeStage, gardens, latestGarden };
