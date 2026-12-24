// @ts-check
// 장소와 코스를 가리키는 주소입니다. 새로고침해도 보던 상세가 남고, 받은 사람도 같은 곳을 바로 봅니다.

/**
 * 입력: 주소의 # 뒤 부분.
 * 출력: { kind: "place", id } | { kind: "course", minutes } | null.
 * 역할: 앱이 만든 주소만 알아듣는다. 다른 글자가 섞이면 무시해 엉뚱한 값이 화면이나 요청에 들어가지 않게 한다.
 * 호출 예시: readDeepLink("#place-126508") → { kind: "place", id: "126508" }
 */
export function readDeepLink(hash) {
  const place = /^#place-(\d{1,12})$/.exec(hash || "");
  if (place) {
    return { kind: "place", id: place[1] };
  }
  const course = /^#course-(\d{2,4})$/.exec(hash || "");
  return course ? { kind: "course", minutes: Number(course[1]) } : null;
}

/**
 * 입력: 열려 있는 장소(없으면 null), 열려 있는 코스 시간(분, 없으면 0).
 * 출력: 주소의 # 부분. 가리킬 것이 없으면 "".
 * 역할: 관광공사 번호가 있는 장소만 주소를 만든다. 동네 가게처럼 번호가 없는 곳은 받은 사람이 열 수 없다.
 * 호출 예시: createDeepLink({ placeContentId: "126508" }, 0) → "#place-126508"
 */
export function createDeepLink(place, courseMinutes) {
  if (/^\d{1,12}$/.test(String(place?.placeContentId || ""))) {
    return `#place-${place.placeContentId}`;
  }
  return courseMinutes > 0 ? `#course-${courseMinutes}` : "";
}
