const stages = [
  [0, "씨앗과 화분"], [30, "새싹"], [100, "꽃밭"], [250, "작은 온실"], [500, "장미 온실"]
];

function gardenStage(points) {
  return stages.filter(([minimum]) => minimum <= points).length;
}

function paintGarden(points) {
  const stage = gardenStage(points);
  const picture = document.querySelector("#garden");
  if (picture.dataset.stage !== String(stage)) {
    picture.dataset.stage = stage;
    picture.src = "./assets/garden-" + stage + ".webp";
    picture.alt = stages[stage - 1][1];
  }
  document.querySelector("#growth").value = points;
  document.querySelector("#points").textContent = points + " P";
  document.querySelector("#stage").textContent = "정원 성장도 · " + stage + "단계";
}

if (typeof module !== "undefined") module.exports = { gardenStage };
