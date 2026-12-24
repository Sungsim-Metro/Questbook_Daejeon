// 카메라 게임의 동작을 꿈돌이가 보여 주는 그림입니다.
import { loadGgumdoriFace } from "../ggumdori-sprite.js";
import { drawSprite, loadFriend, oval, rect } from "./art.js";

/**
 * 입력: 대표 캐릭터의 그림 경로.
 * 출력: 동작을 보여 주는 그림 { calm, happy, sad, open } 과, 얼굴만 크게 자른 안내 그림 { faceOpen, faceTilt }.
 * 역할: 누구의 얼굴도 아닌 그림 대신 꿈돌이가 직접 동작을 보여 준다.
 * 호출 예시: const { open, faceOpen } = await loadPoser(figure)
 */
export async function loadPoser(ref) {
  const [friend, face] = await Promise.all([loadFriend(ref, ["happy", "sad"]), loadGgumdoriFace(ref)]);
  const [mx, my] = face?.figure.mouth || [64, 62];
  const open = drawSprite(128, 128, (c) => {
    c.drawImage(friend.calm, 0, 0);
    oval(c, "#33262e", mx, my + 4, 9, 9);
    oval(c, "#b8505f", mx, my + 4, 7, 7);
    oval(c, "#ff9aa8", mx, my + 8, 5, 3);
    rect(c, "#ffffff", mx - 4, my - 3, 9, 2);
  }, "");
  const crop = (picture, turn = 0) => drawSprite(80, 80, (c) => {
    c.imageSmoothingEnabled = false;
    c.translate(40, 44);
    c.rotate(turn);
    c.drawImage(picture, -64, -58);
  }, "");
  return { ...friend, open, faceOpen: crop(open), faceTilt: crop(friend.happy, -0.4) };
}
