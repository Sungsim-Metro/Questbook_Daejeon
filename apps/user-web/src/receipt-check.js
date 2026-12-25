// 영수증 사진을 글자 인식이 읽기 좋은 크기로 줄이고, 서버의 대조 결과를 짧은 안내로 바꿉니다.

// 긴 변의 최대 길이(px)입니다. 이보다 크면 전송만 느려지고 인식률은 오르지 않습니다.
const MAX_SIDE = 1960;
const REASON_TEXTS = {
  unreadable: "글자를 읽지 못했어요. 영수증만 나오게 밝은 곳에서 다시 찍어 주세요.",
  store_not_matched: "이 장소의 영수증인지 확인하지 못했어요. 가게 이름이나 주소가 나오게 찍어 주세요.",
  payment_time_missing: "결제 시간을 찾지 못했어요. 날짜와 시간이 나오게 찍어 주세요.",
  payment_time_expired: "24시간 안에 결제한 영수증만 쓸 수 있어요.",
  amount_missing: "결제 금액을 찾지 못했어요. 합계가 나오게 찍어 주세요.",
  already_used: "이미 다른 퀘스트에 쓴 영수증이에요. 다른 영수증을 올려 주세요.",
  amount_too_small: "1,000원 이상 결제한 영수증만 쓸 수 있어요.",
};

/**
 * 입력: 서버의 영수증 대조 결과.
 * 출력: 사용자가 고칠 점 목록. 같은 말은 한 번만 넣는다.
 * 역할: 무엇이 맞지 않았는지 알려 다시 찍을 수 있게 한다.
 * 호출 예시: getReceiptProblems({ checks: [{ name: "store", passed: false, reason: "store_not_matched" }] })
 */
export function getReceiptProblems(requirementCheck) {
  const failed = (requirementCheck?.checks || []).filter(({ passed }) => !passed);
  return [...new Set(failed.map(({ reason }) => REASON_TEXTS[reason]).filter(Boolean))];
}

/**
 * 입력: 장소의 국문 이름과 주소, 현재 시각.
 * 출력: 심사용 예시 영수증에 적을 줄 목록.
 * 역할: 대전에 오지 않은 심사하는 사람이 글자 인식과 대조를 시험할 수 있게 한다. 예시라는 말을 맨 위에 적는다.
 * 호출 예시: getSampleReceiptLines({ name: "성심당 본점", address: "대전광역시 중구 대종로480번길 15" }, new Date())
 */
export function getSampleReceiptLines({ name, address }, now) {
  // 한국은 서머타임이 없어 9시간을 더한 UTC 표기가 한국 시각입니다.
  const paidAt = new Date(now.getTime() + 9 * 3600000).toISOString().slice(0, 16).replace("T", " ");
  return ["심사용 예시 영수증", name, address, paidAt, "합계 5,000원"].filter(Boolean);
}

/**
 * 입력: 심사용 예시 영수증 줄 목록.
 * 출력: 영수증 모양의 canvas.
 * 역할: 실제 사진과 같은 길로 보낼 그림을 만든다.
 * 호출 예시: drawSampleReceipt(getSampleReceiptLines(place, new Date()))
 */
export function drawSampleReceipt(lines) {
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 140 + lines.length * 90;
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#111111";
  context.font = "40px sans-serif";
  // 긴 주소가 잘리지 않게 폭을 정해 줍니다.
  lines.forEach((line, index) => context.fillText(line, 50, 110 + index * 90, canvas.width - 100));
  return canvas;
}

/**
 * 입력: 사용자가 고른 사진 파일 또는 canvas.
 * 출력: 머리말을 뺀 Base64 JPEG 문자열 Promise.
 * 역할: HEIC나 WebP처럼 글자 인식이 받지 않는 형식을 JPEG로 바꾸고 크기를 줄인다. 사진 속 위치 정보도 빠진다.
 * 호출 예시: const imageData = await encodeReceipt(file)
 */
export async function encodeReceipt(source) {
  const image = await createImageBitmap(source);
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
}
