// @ts-check
// 대표와 함께 산책로를 걷는 친구 목록입니다. 이 기기에만 저장합니다.

export const MAX_FRIENDS = 3;
export const FRIENDS_KEY = "questbook:user-web:companions";
// 아직 고른 적이 없으면 짝꿍인 꿈순이가 함께 걷습니다.
const DEFAULT_FRIENDS = ["family_kkumsuni"];

/**
 * 입력: 저장된 문자열 또는 null.
 * 출력: 친구 ID 배열.
 * 역할: 저장된 적이 없거나 깨진 값이면 기본 친구를, 모두 보냈으면 빈 목록을 돌려준다.
 * 호출 예시: parseFriends('["family_nebeu"]') // ["family_nebeu"]
 */
export function parseFriends(stored) {
  try {
    const ids = JSON.parse(stored);
    if (Array.isArray(ids)) return [...new Set(ids.filter((id) => typeof id === "string"))].slice(0, MAX_FRIENDS);
  } catch (error) {
    // 읽을 수 없는 값은 고른 적이 없는 것과 같게 봅니다.
  }
  return [...DEFAULT_FRIENDS];
}

/**
 * 입력: 친구 ID 배열, 가진 캐릭터 배열({ id, unlocked }), 대표 ID.
 * 출력: 지금 산책로에 설 캐릭터 배열.
 * 역할: 아직 얻지 못한 캐릭터와 대표로 뽑힌 캐릭터를 뺀다.
 * 호출 예시: getWalkingFriends(state.friendIds, state.ggumdori, leader.id)
 */
export function getWalkingFriends(ids, owned, leaderId) {
  return ids
    .filter((id) => id !== leaderId)
    .map((id) => owned.find((item) => item.id === id && item.unlocked))
    .filter(Boolean);
}

/**
 * 입력: 함께 걷는 친구 ID 배열, 누른 캐릭터 ID.
 * 출력: 바뀐 배열. 자리가 없으면 null.
 * 역할: 함께 걷는 친구면 보내고, 아니면 데려온다.
 * 호출 예시: toggleFriend(["family_nebeu"], "family_doreu") // ["family_nebeu", "family_doreu"]
 */
export function toggleFriend(ids, id) {
  if (ids.includes(id)) return ids.filter((item) => item !== id);
  return ids.length < MAX_FRIENDS ? [...ids, id] : null;
}
