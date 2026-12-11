/**
 * 원고가 있는 캔버스에 파일을 끄는 동안 포인터 옆에 띄우는 안내 (Figma D3 `drop-hint`).
 * 개수를 모르면(0) 한 장으로 본다.
 */
export function dropHintLabel(count: number): string {
  return count >= 2 ? `참고 이미지 ${count}장으로 추가` : '참고 이미지로 추가'
}
