// PC로 처음 연 사람에게 휴대폰을 권하고, 휴대폰으로 바로 열 QR 코드를 그리는 파일입니다. 휴대폰에서는 받지 않습니다.

// QR 버전 1~5(오류 정정 L)의 [자료 바이트, 정정 바이트]입니다. 이 다섯은 자료를 나누지 않아 계산이 짧고, 주소 106바이트까지 담습니다.
const CAPACITIES = [[19, 7], [34, 10], [55, 15], [80, 20], [108, 26]];
// 오류 정정 L과 0번 무늬를 뜻하는 정해진 15비트입니다.
const FORMAT_BITS = 0b111011111000100;
// 코드 둘레에 비워 둘 칸 수입니다. 이보다 좁으면 카메라가 찾지 못할 수 있습니다.
const QUIET_ZONE = 4;

/**
 * 입력: GF(256)의 두 수.
 * 출력: 곱.
 * 역할: QR 오류 정정에 쓰는 곱셈이다.
 * 호출 예시: multiply(2, 128) === 29
 */
function multiply(a, b) {
  let product = 0;
  for (let bit = 7; bit >= 0; bit -= 1) {
    product = (product << 1) ^ ((product >> 7) * 0x11d);
    product ^= ((b >> bit) & 1) * a;
  }
  return product;
}

/**
 * 입력: 자료 바이트, 만들 정정 바이트 수.
 * 출력: 정정 바이트.
 * 역할: 화면 일부가 가려져도 읽을 수 있게 하는 리드 솔로몬 부호를 만든다.
 * 호출 예시: createCorrection(data, 15)
 */
function createCorrection(data, count) {
  let divisor = [1];
  for (let index = 0, root = 1; index < count; index += 1, root = multiply(root, 2)) {
    divisor = [...divisor, 0].map((value, at) => value ^ (at > 0 ? multiply(divisor[at - 1], root) : 0));
  }
  const rest = new Array(count).fill(0);
  data.forEach((byte) => {
    const factor = byte ^ rest.shift();
    rest.push(0);
    rest.forEach((value, at) => { rest[at] = value ^ multiply(divisor[at + 1], factor); });
  });
  return rest;
}

/**
 * 입력: 담을 글자. UTF-8로 106바이트까지다.
 * 출력: 줄마다 검은 칸이 true인 정사각형 배열. 너무 길면 null.
 * 역할: 바깥 서비스에 주소를 보내지 않고 기기에서 QR 코드를 만든다.
 * 호출 예시: createQrMatrix("https://example.com/")?.length === 25
 */
export function createQrMatrix(text) {
  const bytes = [...new TextEncoder().encode(text)];
  // 앞뒤 표시에 12비트가 들어 2바이트를 뺍니다.
  const version = CAPACITIES.findIndex(([data]) => bytes.length <= data - 2) + 1;
  if (version === 0) {
    return null;
  }
  const [dataCount, correctionCount] = CAPACITIES[version - 1];
  const bits = `0100${[bytes.length, ...bytes].map((byte) => byte.toString(2).padStart(8, "0")).join("")}0000`;
  const data = bits.match(/.{8}/g).map((byte) => parseInt(byte, 2));
  for (let pad = 0xec; data.length < dataCount; pad ^= 0xec ^ 0x11) {
    data.push(pad);
  }
  const stream = [...data, ...createCorrection(data, correctionCount)];

  const size = 17 + version * 4;
  const rows = Array.from({ length: size }, () => new Array(size).fill(null));
  // 세 모서리의 큰 네모와 그 둘레의 빈 줄입니다.
  [[3, 3], [size - 4, 3], [3, size - 4]].forEach(([x, y]) => {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const ring = Math.max(Math.abs(dx), Math.abs(dy));
        if (rows[y + dy]?.[x + dx] !== undefined) {
          rows[y + dy][x + dx] = ring !== 2 && ring !== 4;
        }
      }
    }
  });
  // 버전 2부터 오른쪽 아래에 작은 네모가 하나 있습니다.
  if (version > 1) {
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        rows[size - 7 + dy][size - 7 + dx] = Math.max(Math.abs(dx), Math.abs(dy)) !== 1;
      }
    }
  }
  // 칸의 크기를 재는 점선입니다.
  for (let at = 8; at < size - 8; at += 1) {
    rows[6][at] = at % 2 === 0;
    rows[at][6] = at % 2 === 0;
  }
  // 형식 정보를 두 곳에 똑같이 적습니다.
  for (let index = 0; index < 15; index += 1) {
    const isDark = ((FORMAT_BITS >> index) & 1) === 1;
    rows[index < 6 ? index : index < 8 ? index + 1 : size - 15 + index][8] = isDark;
    rows[8][index < 8 ? size - 1 - index : index === 8 ? 7 : 14 - index] = isDark;
  }
  rows[size - 8][8] = true;

  // 남은 칸을 오른쪽 아래부터 두 줄씩 위아래로 오가며 채웁니다. 0번 무늬는 가로세로 합이 짝수인 칸을 뒤집습니다.
  let cursor = 0;
  let isUpward = true;
  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step += 1) {
      const y = isUpward ? size - 1 - step : step;
      [right, right - 1].forEach((x) => {
        if (rows[y][x] === null) {
          const bit = (stream[cursor >> 3] >> (7 - (cursor & 7))) & 1;
          rows[y][x] = (bit === 1) !== ((x + y) % 2 === 0);
          cursor += 1;
        }
      });
    }
    isUpward = !isUpward;
  }
  return rows;
}

/**
 * 입력: 안내 상자 요소, 휴대폰으로 열 주소, 단추를 눌렀을 때 할 일.
 * 출력: 없음.
 * 역할: QR 코드와 주소를 채워 안내를 보여 준다. 주소가 너무 길면 QR 코드 없이 주소만 보여 준다.
 * 호출 예시: showMobileHint(select("#mobile-hint"), `${location.origin}/`, () => dismissStartScreen())
 */
export function showMobileHint(panel, url, onContinue) {
  const rows = createQrMatrix(url);
  const image = panel.querySelector("svg");
  if (rows) {
    const side = rows.length + QUIET_ZONE * 2;
    const path = rows.flatMap((row, y) => row.map((isDark, x) => (isDark ? `M${x + QUIET_ZONE} ${y + QUIET_ZONE}h1v1h-1z` : ""))).join("");
    image.setAttribute("viewBox", `0 0 ${side} ${side}`);
    image.querySelector("path").setAttribute("d", path);
  } else {
    image.remove();
  }
  panel.querySelector(".mobile-hint__url").textContent = new URL(url).host;
  panel.querySelector("button").addEventListener("click", onContinue, { once: true });
  panel.hidden = false;
}
