# Cho api, web ở dev biết phải theo dõi tệp mã nguồn kiểu nào (docker-compose.dev.yml nạp tệp này trước khi chạy pnpm dev).
# Mã nguồn gắn từ máy vào /app. Ổ Linux: sửa tệp thì container được báo ngay. Ổ Windows, macOS: đọc được tệp mới nhưng không được báo,
# nên phải tự dò mỗi giây: đặt WATCH_POLLING=true, api/tsdown.config.ts và web/vite.config.ts đọc biến này.
# Ổ lạ thì cũng tự dò: tốn thêm ít CPU nhưng chắc chắn thấy tệp đổi.
source_disk=$(awk '$2 == "/app" { type = $3 } END { print type }' /proc/mounts)
case "$source_disk" in
  ext2 | ext3 | ext4 | btrfs | xfs | zfs | f2fs | overlay) WATCH_POLLING=false ;;
  *) WATCH_POLLING=true ;;
esac
export WATCH_POLLING
echo "Mã nguồn nằm trên ổ $source_disk, tự dò tệp đổi: $WATCH_POLLING"
