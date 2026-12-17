/* Sao chép chữ vào bộ nhớ tạm; trình duyệt không cho (không có clipboard, trang không an toàn, bị chặn) thì bôi đen chữ trên trang để người dùng tự chép. */

/**
 * Sao chép chữ, không được thì bôi đen phần tử đang hiện chữ đó.
 * @param text     chữ cần chép
 * @param element  phần tử hiện chữ (bôi đen khi không chép được); không có: chỉ thử chép
 * @returns        true: đã chép · false: đã bôi đen để tự chép
 */
export async function copyText(text: string, element: Element | null): Promise<boolean> {
  try {
    if (!navigator.clipboard) throw new Error('Trình duyệt không có clipboard');
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (element) {
      const range = document.createRange();
      range.selectNodeContents(element);
      const selection = getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    return false;
  }
}
