// @ts-check
// 게임에서 이기면 받는 게임 뱃지와, 뱃지를 모으면 만나는 게임 꿈돌이의 기록입니다.
// 뱃지는 기기에 먼저 적고, 로그인되어 있으면 app.js 가 syncWins 로 서버에 올립니다. 게임 꿈돌이는 서버가 도감에 넣어 줍니다.
const WIN_KEY = "questbook:user-web:minigame-wins";
// 게임 꿈돌이 단계별로 필요한 뱃지 수입니다. 서버의 GAME_BADGE_COUNTS 와 같아야 합니다.
export const CHARACTER_COUNTS = [3, 9, 17];

const toKey = (game, level) => `${game}:${level}`;
const toList = (value) => (Array.isArray(value) ? value.filter((item) => /^[a-z]+:[0-2]$/.test(item)) : []);

function read() {
  try {
    const saved = JSON.parse(globalThis.localStorage.getItem(WIN_KEY) || "{}") || {};
    return { wins: toList(saved.wins), pending: toList(saved.pending) };
  } catch (error) {
    return { wins: [], pending: [] };
  }
}

function write(record) {
  try {
    globalThis.localStorage.setItem(WIN_KEY, JSON.stringify(record));
  } catch (error) {
    // 저장이 막힌 브라우저에서는 이번 화면에서만 뱃지를 보여 줍니다.
  }
}

export const hasWin = (game, level) => read().wins.includes(toKey(game, level));
export const countWins = () => read().wins.length;

/**
 * 입력: 이긴 게임과 난이도(0~2).
 * 출력: 처음 받은 뱃지인지, 이번에 새로 만난 게임 꿈돌이의 단계(없으면 0).
 * 역할: 뱃지를 적고 서버에 올릴 목록에도 넣는다.
 * 호출 예시: const { isNew, tier } = addWin("tashu", 2);
 */
export function addWin(game, level) {
  const { wins, pending } = read();
  const key = toKey(game, level);
  if (wins.includes(key)) return { isNew: false, tier: 0 };
  write({ wins: [...wins, key], pending: [...pending, key] });
  return { isNew: true, tier: CHARACTER_COUNTS.indexOf(wins.length + 1) + 1 };
}

/**
 * 입력: 뱃지 목록을 서버에 보내고 응답을 돌려주는 함수.
 * 출력: 서버가 새로 준 게임 꿈돌이 목록(unlocked)과, 새로 올린 뱃지가 있는지(isChanged).
 * 역할: 아직 올리지 않은 뱃지만 보내고, 화면의 뱃지를 이 계정의 것으로 맞춘다.
 * 호출 예시: await syncWins((wins) => fetchJson("/api/me/game-wins", { method: "POST", body: JSON.stringify({ wins }) }));
 */
export async function syncWins(send) {
  const sent = read().pending;
  const result = await send(sent.map((key) => {
    const [game, level] = key.split(":");
    return { game, level: Number(level) };
  }));
  // 보내는 동안 새로 이긴 뱃지는 다음에 올리도록 남깁니다.
  const pending = read().pending.filter((key) => !sent.includes(key));
  const saved = (result?.wins || []).map(({ game, level }) => toKey(game, level));
  write({ wins: [...new Set([...toList(saved), ...pending])], pending });
  document.dispatchEvent(new Event("questbook:game-wins"));
  return { unlocked: result?.unlockedGgumdori || [], isChanged: sent.length > 0 };
}
