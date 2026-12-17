/* Biết thành phần còn trên trang không: thao tác chờ 10 giây xong khi người dùng đã sang trang khác thì không chuyển trang, không đặt lại form nữa. */
import { useEffect, useRef } from 'react';

/**
 * Cờ còn trên trang.
 * @returns  ref: current = true khi còn trên trang, false khi đã rời
 */
export function useMountedRef() {
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => void (mountedRef.current = false);
  }, []);
  return mountedRef;
}
