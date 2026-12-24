// @ts-check
// 사진 색을 바꾸는 필터와 밝기·대비 보정입니다.
//
// iOS Safari 는 캔버스의 filter 속성을 지원하지 않으므로 점마다 직접 계산합니다.
// 미리보기와 저장이 같은 함수를 써서 결과가 달라지지 않습니다.

// 사람 눈이 느끼는 밝기에 맞춘 빨강·초록·파랑의 비율입니다.
const LUMA = [0.299, 0.587, 0.114];

/**
 * light·contrast·color·warmth 는 -100~100 이고 보정 슬라이더와 같은 단위입니다.
 * fade 는 검은색을 띄우는 정도, grain 은 필름 알갱이, vignette 는 모서리 어둡기, dots 는 사진 가로의 도트 수입니다.
 */
export const FILTERS = [
  { id: "none", label: "원본" },
  { id: "bright", label: "화사하게", light: 16, contrast: -6, color: 10, warmth: 6 },
  { id: "clear", label: "맑은 날", light: 6, contrast: 10, color: 18, warmth: -14 },
  { id: "warm", label: "포근하게", light: 5, contrast: -4, color: 4, warmth: 26 },
  { id: "film", label: "필름", light: 2, contrast: 6, color: -16, warmth: 14, fade: 22, grain: 20, vignette: 0.32 },
  { id: "sunset", label: "노을", light: -2, contrast: 8, color: 22, warmth: 44, vignette: 0.18 },
  { id: "mono", label: "흑백", contrast: 14, color: -100, grain: 10 },
  { id: "pixel", label: "도트", contrast: 8, color: 22, dots: 150 },
];

export const ADJUSTMENTS = [
  { id: "light", label: "밝기" },
  { id: "contrast", label: "대비" },
  { id: "color", label: "색감" },
  { id: "warmth", label: "온도" },
];

export const NO_ADJUST = { light: 0, contrast: 0, color: 0, warmth: 0 };

/**
 * 입력: 필터 이름, 필터 세기(0~100), 보정값.
 * 출력: 한 번에 적용할 색 설정. 바꿀 것이 없으면 null.
 * 역할: 필터를 세기만큼 줄이고 사용자의 보정값을 더한다.
 * 호출 예시: getLook("film", 80, { light: 10, contrast: 0, color: 0, warmth: 0 })
 */
export function getLook(filterId, strength = 100, adjust = NO_ADJUST) {
  const filter = FILTERS.find((item) => item.id === filterId) || FILTERS[0];
  const ratio = strength / 100;
  const look = { fade: (filter.fade || 0) * ratio, grain: (filter.grain || 0) * ratio, vignette: (filter.vignette || 0) * ratio };
  ADJUSTMENTS.forEach(({ id }) => {
    look[id] = (filter[id] || 0) * ratio + (adjust[id] || 0);
  });
  return Object.values(look).some(Boolean) ? look : null;
}

/** 필터가 사진을 도트로 바꾸면 가로 도트 수를, 아니면 0을 돌려줍니다. 세기를 낮추면 도트가 잘아집니다. */
export function getDots(filterId, strength = 100) {
  const { dots } = FILTERS.find((item) => item.id === filterId) || {};
  return dots ? Math.round(dots * (3 - (2 * strength) / 100)) : 0;
}

/**
 * 입력: RGBA 점 배열, 사진 너비·높이, getLook 결과.
 * 출력: 없음. 배열을 그 자리에서 바꾼다.
 * 역할: 밝기·대비·색감·온도·바랜 느낌·알갱이·모서리 어둡기를 점마다 적용한다.
 * 호출 예시: applyLook(imageData.data, 800, 1066, getLook("film"))
 */
export function applyLook(data, width, height, look) {
  const contrast = 1 + look.contrast / 100;
  const saturation = Math.max(0, 1 + look.color / 100);
  // 온도는 빨강과 파랑을 반대로 옮깁니다.
  const gains = [1 + look.warmth / 400, 1 + look.warmth / 1600, 1 - look.warmth / 400];
  const shift = look.light * 1.1;
  // 채널마다 0~255 의 결과를 미리 계산해 두고, 점마다 계산할 것은 색감과 위치 효과만 남깁니다.
  const tables = gains.map((gain) => Float32Array.from({ length: 256 }, (_, value) => {
    const toned = (value * gain - 128) * contrast + 128 + shift;
    return look.fade + toned * (1 - look.fade / 255);
  }));
  const centerX = width / 2;
  const centerY = height / 2;
  const reach = centerX * centerX + centerY * centerY;
  // 같은 사진은 늘 같은 알갱이가 되도록 정해진 순서의 난수를 씁니다.
  let seed = 7;
  for (let y = 0, i = 0; y < height; y += 1) {
    const dy = (y - centerY) ** 2;
    for (let x = 0; x < width; x += 1, i += 4) {
      const r = tables[0][data[i]];
      const g = tables[1][data[i + 1]];
      const b = tables[2][data[i + 2]];
      const gray = r * LUMA[0] + g * LUMA[1] + b * LUMA[2];
      let shade = 1;
      if (look.vignette) {
        const far = ((x - centerX) ** 2 + dy) / reach;
        shade = 1 - look.vignette * far * far;
      }
      let noise = 0;
      if (look.grain) {
        seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
        noise = (seed / 0x7fffffff - 0.5) * look.grain;
      }
      data[i] = (gray + (r - gray) * saturation) * shade + noise;
      data[i + 1] = (gray + (g - gray) * saturation) * shade + noise;
      data[i + 2] = (gray + (b - gray) * saturation) * shade + noise;
    }
  }
}
