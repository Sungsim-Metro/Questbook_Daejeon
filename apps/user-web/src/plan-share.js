// @ts-check
// 하루 계획이나 추천 코스를 일행에게 보낼 글로 만듭니다. 서버를 거치지 않고 기기의 공유 기능만 씁니다.

/**
 * 입력: 제목, 갈 곳 목록([{ time, name, koreanName, address, note }]), 앱 주소.
 * 출력: 메신저에 붙여 넣을 글.
 * 역할: 앱을 쓰지 않는 일행도 순서, 시각, 주소만 보고 따라올 수 있게 한다.
 * 호출 예시: buildPlanText({ title: "12월 27일 계획", stops, url })
 */
export function buildPlanText({ title, stops, url }) {
  const lines = stops.map(({ time, name, koreanName, address, note }, index) => {
    // 외국어로 보고 있으면 기사님이나 가게에 보여 줄 국문 이름을 함께 적습니다.
    const label = koreanName && koreanName !== name ? `${name} (${koreanName})` : name;
    const head = [`${index + 1}.`, time, label].filter(Boolean).join(" ");
    return [head, address, note].filter(Boolean).join("\n   ");
  });
  return [title, "", ...lines, "", url].filter((line, index) => line || index === 1 || index === lines.length + 2).join("\n").trim();
}

/**
 * 입력: 제목과 글, 브라우저 기능 객체(navigator).
 * 출력: "shared" | "copied" | "cancelled" | "failed" Promise.
 * 역할: 휴대폰에서는 카카오톡 같은 앱을 고르게 하고, 공유 기능이 없으면 글을 복사한다.
 * 호출 예시: const result = await sharePlanText(title, text)
 */
export async function sharePlanText(title, text, device = navigator) {
  if (device.share) {
    try {
      await device.share({ title, text });
      return "shared";
    } catch (error) {
      if (error?.name === "AbortError") {
        return "cancelled";
      }
    }
  }
  try {
    await device.clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}
