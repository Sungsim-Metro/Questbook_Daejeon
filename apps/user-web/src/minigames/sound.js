// 미니 게임 효과음과 진동입니다. 소리 파일 없이 짧은 전자음을 만들고, 마이페이지의 소리·진동 설정을 따릅니다.
const APP_SETTINGS_KEY = "questbook:user-web:app-settings";
const DEFAULTS = { masterVolume: 60, effectEnabled: true, effectVolume: 70, vibration: true };

// [주파수, 시작(초), 길이(초), 파형] 목록입니다.
const TUNES = {
  janggu: [[340, 0, 0.07, "triangle"], [210, 0.01, 0.06, "square"]],
  buk: [[120, 0, 0.16, "sine"], [90, 0.02, 0.2, "triangle"]],
  kkwaeng: [[1240, 0, 0.1, "square"], [1810, 0, 0.07, "square"]],
  jing: [[196, 0, 0.7, "triangle"], [294, 0, 0.5, "sine"], [415, 0.02, 0.3, "sine"]],
  count: [[520, 0, 0.08, "square"]],
  go: [[780, 0, 0.18, "square"]],
  hit: [[300, 0, 0.05, "square"], [180, 0.04, 0.08, "square"]],
  crack: [[900, 0, 0.04, "triangle"], [700, 0.04, 0.05, "triangle"]],
  tick: [[420, 0, 0.03, "triangle"]],
  shot: [[1500, 0, 0.03, "square"], [900, 0.05, 0.05, "square"]],
  gold: [[660, 0, 0.07, "square"], [880, 0.07, 0.07, "square"], [1320, 0.14, 0.14, "square"]],
  miss: [[150, 0, 0.05, "triangle"]],
  hurt: [[220, 0, 0.1, "sawtooth"], [140, 0.09, 0.18, "sawtooth"]],
  bread: [[880, 0, 0.05, "square"], [1180, 0.05, 0.07, "square"]],
  heart: [[660, 0, 0.08, "triangle"], [990, 0.08, 0.16, "triangle"]],
  stop: [[590, 0, 0.09, "square"], [740, 0.09, 0.09, "square"], [880, 0.18, 0.16, "square"]],
  end: [[520, 0, 0.12, "square"], [660, 0.12, 0.12, "square"], [780, 0.24, 0.12, "square"], [1040, 0.36, 0.26, "square"]],
};
const BUZZ = { janggu: 8, buk: 14, kkwaeng: 8, jing: 18, hit: 14, shot: 14, crack: 8, gold: 24, hurt: [40, 40, 60], bread: 8, end: 40 };

function readSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(window.localStorage.getItem(APP_SETTINGS_KEY) || "{}") };
  } catch (error) {
    return DEFAULTS;
  }
}

/** 효과음 재생기를 만든다. 첫 play 는 사용자가 누른 뒤에 불러야 소리가 난다. */
export function createSound() {
  const settings = readSettings();
  const volume = settings.effectEnabled ? (settings.masterVolume / 100) * (settings.effectVolume / 100) * 0.16 : 0;
  const Context = window.AudioContext || window.webkitAudioContext;
  let audio = null;

  return {
    play(name) {
      if (settings.vibration && BUZZ[name]) navigator.vibrate?.(BUZZ[name]);
      if (!volume || !Context || !TUNES[name]) return;
      try {
        audio ||= new Context();
        void audio.resume();
        TUNES[name].forEach(([frequency, start, length, type]) => {
          const tone = audio.createOscillator();
          const gain = audio.createGain();
          const at = audio.currentTime + start;
          tone.type = type;
          tone.frequency.value = frequency;
          gain.gain.setValueAtTime(volume, at);
          gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
          tone.connect(gain).connect(audio.destination);
          tone.start(at);
          tone.stop(at + length);
        });
      } catch (error) {
        // 소리를 낼 수 없는 기기에서도 게임은 그대로 진행합니다.
      }
    },
    close() {
      void audio?.close();
      audio = null;
    },
  };
}
