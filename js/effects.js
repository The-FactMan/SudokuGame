let audioContext;
function highlightUnits(cells, units) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const i of new Set(units.flat())) {
    cells[i].animate([{}, { backgroundColor: "#9bb95599" }, {}], 650);
  }
}

function playEffect(game, complete = false) {
  const { volume, inputSound, winSound } = game.preferences;
  if (!game.sound || !volume || !(complete ? winSound : inputSound) || !window.AudioContext) return;
  audioContext ??= new AudioContext();
  const context = audioContext;
  if (context.state === "suspended") context.resume();
  // 짧은 연필 탭과 완료 시 울리는 종소리
  const now = context.currentTime;
  for (const frequency of complete ? [880, 1320, 1760] : [530]) {
    const tone = context.createOscillator();
    const gain = context.createGain();
    const end = now + (complete ? 0.85 : 0.055);
    tone.frequency.value = frequency;
    gain.gain.setValueAtTime(0.045 * volume / 80, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    tone.connect(gain).connect(context.destination);
    tone.start(now);
    tone.stop(end);
  }
}

function celebrate(dialog) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  dialog.animate([{ transform: "scale(1.16) rotate(-3deg)", opacity: 0.4 }, { transform: "scale(1)" }], 320);
  for (let i = 0; i < 32; i++) {
    const petal = document.createElement("i");
    petal.className = "petal";
    petal.style.left = Math.random() * 100 + "%";
    petal.style.background = ["#dc8b62", "#8aa544", "#e9ad48", "#d9879e"][i % 4];
    dialog.append(petal);
    const fall = petal.animate([{ transform: "translateY(-20px)" },
      { transform: "translateY(390px) rotate(510deg)" }], 1000 + Math.random() * 900);
    fall.onfinish = () => petal.remove();
  }
}
