# Kế hoạch

## Giai đoạn 1: Frontend, dùng API giả ✓

Mỗi bước làm trên một nhánh riêng. Xong thì tạo Pull Request vào `main`.

| # | Bước | Nhánh | Gồm | |
|---|---|---|---|---|
| 0 | Nền móng | `setup` | pnpm workspace, Vite + React, Router, TanStack Query, MSW | ✓ |
| 1 | Giao diện chung, luật dùng chung | `setup` | màu, font · `shared/` trạng thái, vai trò, quyền | ✓ |
| 2 | Đăng nhập, khung trang | `dang-nhap` | đăng nhập giả theo vai trò · thanh menu theo quyền · đăng xuất | ✓ |
| 3 | Hồ sơ cá nhân | `ho-so` | lần đầu đăng nhập xác nhận họ tên · trang thông tin, sửa CCCD / SĐT | ✓ |
| 4 | Nộp đơn | `nop-don` | form theo cấu trúc loại đơn (Xét miễn môn) · bảng · tải tệp · gửi đơn | ✓ |
| 5 | Chi tiết, xử lí đơn | `xu-li-don` | trang chi tiết đơn · sửa đơn · tiếp nhận · yêu cầu bổ sung · duyệt · từ chối · chuyển giao · xem hồ sơ người nộp đơn · câu thông báo | ✓ |
| 6 | Quản lí đơn | `quan-li-don` | bảng tìm, lọc, sắp xếp, phân trang · xem nhanh · thống kê | ✓ |
| 7 | Loại đơn, trình soạn form | `soan-loai-don` | danh sách loại đơn · mở / đóng · trình soạn kiểu Google Form | ✓ |
| 8 | Quản lí tài khoản | `tai-khoan` | tạo, sửa tài khoản · phân vai trò (Admin) | ✓ |
| 9 | Xem tệp, xuất Word | `xuat-file` | xem ảnh / PDF / Word · xuất theo mẫu Word | ✓ |

### Làm một màn hình

1. Khai báo endpoint và schema (Zod) trong `shared/src/api-contract/<nhóm>.ts`.
2. Viết API giả trong `web/src/mocks/handlers/`.
3. Viết hook gọi API trong `web/src/api/`.
4. Làm giao diện, đối chiếu với `docs/business-rules.md`.

### API giả (backend giả, MSW)

- Frontend gọi `fetch('/api/...')` như thật. MSW chặn lại và trả dữ liệu giả, nên trang không biết mình đang dùng API giả.
- Bật / tắt bằng `VITE_USE_MOCK_BACKEND` trong `.env.dev`. Biến này chỉ chọn backend giả hay thật; chức năng thử nghiệm do `VITE_APP_ENV` / `APP_ENV` quản (README, mục Biến môi trường).
- API giả làm đúng luật nghiệp vụ (chuyển trạng thái, kiểm tra quyền, sinh mã đơn) và trả lỗi như thật (401, 403, 404, 409, 422).
- Dữ liệu giả nằm trong `web/src/mocks/db.ts`, giữ trong bộ nhớ. Tải lại trang là về ban đầu.
- Nút Đăng nhập gọi `POST /api/auth/login`; backend quyết định: `ENABLE_DEMO_APIS=true` (và `ALWAYS_REAL_APIS` không có `dev-login`) thì đăng nhập thử theo vai trò gửi kèm (phát cookie phiên thật), còn lại trả đường dẫn sang Google. Backend giả luôn đăng nhập thử. Ô đổi vai trò trong menu cũng gọi `POST /api/auth/login` kèm vai trò. Frontend không biết tên `dev-login`, tên này chỉ có ở backend.

## Giai đoạn 2: Backend ✓

Làm `api/` (NestJS + Prisma + PostgreSQL) theo đúng hợp đồng trong `shared/src/api-contract/`.
Làm từng nhóm API. Xong nhóm nào thì chuyển nhóm đó sang API thật, các nhóm còn lại vẫn dùng API giả. Giao diện không phải sửa.

| # | Bước | Nhánh | Gồm | |
|---|---|---|---|---|
| 0 | Nền móng | `backend-nen-mong` | PostgreSQL bằng Docker ✓ · dựng NestJS, Prisma · đọc `api/.env` · lọc lỗi trả `ApiErrorBody` · kiểm tra request bằng schema Zod của `shared/` · Swagger · nhóm `health` | ✓ |
| 1 | Chạy giả và thật cùng lúc | `backend-nen-mong` | Vite chuyển `/api` sang backend · chọn nhóm nào dùng API thật · chuyển nhóm `health` sang API thật để thử đường đi | ✓ |
| 2 | Bảng, dữ liệu mẫu | `backend-bang` | `schema.prisma` đủ các bảng · migration đầu tiên · tách dữ liệu mẫu ra chỗ dùng chung để API giả và seed cùng dùng · seed | ✓ |
| 3 | Đăng nhập, quyền | `backend-dang-nhap` | đăng nhập thử theo vai trò (bản giả `dev-login` của `POST /auth/login`) · phiên bằng cookie httpOnly · `/auth/me`, đăng xuất · guard quyền `@RequirePermission` · nhóm `auth` | ✓ |
| 4 | Hồ sơ | `backend-ho-so` | `student-directory` bản giả (đọc dữ liệu mẫu) · nhóm `profile` · CCCD che / đầy đủ | ✓ |
| 5 | Tài khoản | `backend-tai-khoan` | nhóm `accounts`: danh sách phân trang, tạo, sửa, phân vai trò | ✓ |
| 6 | Loại đơn | `backend-loai-don` | nhóm `form-types`: danh sách, phiên bản, nháp / mở / đóng, kiểm tra cấu trúc | ✓ |
| 7 | Tệp | `backend-tep` | lưu tệp ở ổ đĩa máy chủ · nhóm `files`: xem / tải về, kiểm tra quyền xem tệp (tải lên đi cùng nộp, sửa đơn ở bước 9) | ✓ |
| 8 | Danh sách đơn, thống kê | `backend-danh-sach-don` | nhóm `forms`: đơn của tôi, đơn tôi xử lí, Quản lí đơn, thống kê, CCCD theo trang | ✓ |
| 9 | Nộp, sửa đơn | `backend-nop-don` | nhóm `form`: chi tiết, nộp, sửa · sinh mã đơn trong transaction · lưu bản chụp cấu trúc loại đơn | ✓ |
| 10 | Xử lí đơn | `backend-xu-li-don` | `workflow.service.ts`: tiếp nhận, yêu cầu bổ sung, duyệt, từ chối, chuyển giao | ✓ |
| 11 | Xuất Word | `backend-xuat-file` | nhóm `exports`: mẫu Word theo loại đơn, kiểm tra mã `{...}`, docxtemplater | ✓ |
| 12 | Thư điện tử | `backend-email` | nhóm `email`: lưu cấu hình, gửi thư thử · thư tự động khi nộp đơn, ra quyết định | ✓ |
| 13 | Đăng nhập Google | `backend-google-oauth` | `POST /auth/login` (bản thật trả đường dẫn sang Google; `ENABLE_DEMO_APIS=true` thì đăng nhập thử) → Google → `/auth/google/callback`: authorization code + PKCE, kiểm tra state, ID token, email trường · tự tạo tài khoản Người nộp đơn lần đầu · trang Đăng nhập báo lỗi theo `loginError` | ✓ |

### Làm một nhóm API

1. Đọc hợp đồng của nhóm trong `shared/src/api-contract/<nhóm>.ts` và API giả trong `web/src/mocks/handlers/<nhóm>.ts`. API giả cho biết hành vi cần có: luật, mã lỗi, câu thông báo. Đối chiếu thêm `docs/business-rules.md`.
2. Thêm bảng, cột cần thiết vào `schema.prisma`, tạo migration, cập nhật seed.
3. Viết module NestJS: controller mỏng, service gọi Prisma. Luật nghiệp vụ gọi hàm trong `shared/`, không viết lại.
4. Viết test (Vitest + Supertest): response khớp schema Zod của `shared/`, kiểm tra quyền, các mã lỗi.
5. Chuyển nhóm đó sang API thật, mở giao diện bấm thử như người dùng.
6. Tạo Pull Request vào `main`.

### Chạy giả và thật cùng lúc

- `VITE_REAL_BACKEND_GROUPS` trong `.env.dev` là danh sách các nhóm tới backend thật khi đang bật backend giả, vd `health,auth,profile`. MSW bỏ qua các nhóm này, Vite chuyển request sang backend.
- Backend seed từ cùng dữ liệu mẫu với API giả (cùng id người dùng, cùng mã đơn), nên nhóm giả và nhóm thật nói về cùng một người, cùng một lá đơn.
- Khi nhóm `auth` đã thật: API giả lấy người đang đăng nhập từ API thật, không tự giữ phiên riêng.
- Lỗi ngẫu nhiên (`VITE_MOCK_BACKEND_FAILURE_RATE`) chỉ áp dụng cho các nhóm còn giả.
- Bảng danh sách: làm trước bằng hàm `applyListQuery` của `shared/` (đọc rồi lọc trong bộ nhớ), giống API giả. Khi dữ liệu nhiều, đo thấy chậm thì chuyển sang câu truy vấn SQL.

### Việc chờ bên ngoài (đã xong)

- OAuth client Google tạo bằng tài khoản của trường ✓ (cách tạo: README.md). Lên máy chủ thật thì thêm redirect của tên miền thật (Giai đoạn 3, bước 7).
- `student-directory` bản thật ✓ (mục **`student-directory` bản thật** bên dưới). Bản giả `dev-student-directory` đọc bảng mẫu.
- Triển khai lên máy chủ: xem Giai đoạn 3.

### `student-directory` bản thật

Nhánh `backend-student-directory` ✓. Kết nối bằng tài khoản `lhquan` (không có quyền sửa), không làm tài khoản chỉ đọc riêng.

Thông tin sinh viên đọc từ SQL Server `CoreUis`. Cấu trúc ở `api/src/student-directory/school-database.json`, mục `THONG_TIN_SINH_VIEN`. Tệp này vừa là tài liệu, vừa là nơi code lấy tên database, tên bảng, tên cột (import thẳng, không chép lại ra hằng số riêng), nên đổi cấu trúc chỉ sửa một chỗ. Biến môi trường chỉ chứa thứ khác nhau theo máy hoặc bí mật: `SCHOOL_DB_HOST`, `SCHOOL_DB_PORT`, `SCHOOL_DB_USER`, `SCHOOL_DB_PASSWORD`. Không ghi gì vào database trường.

Lấy thông tin theo email, mỗi mục của `StudentInfo` lấy từ:

| Mục | Lấy từ |
|---|---|
| tìm MSSV theo email | `psc_StudentInfo.Email` = email đăng nhập; một email có thể có 2 MSSV, phải tra bảng, không cắt chuỗi email |
| `studentId` | `psc_StudentInfo.StudentID`; MSSV trùng phần trước @ đứng đầu |
| `className` | `psc_StudentClassStudent` → `psc_ClassStudents.ClassStudentName` (không có lớp: null) |
| `major` | `psc_StudentEnrolls.OlogyID` → `psc_Ologies.OlogyName` (mã ngành không có trong danh mục: null) |
| `currentCohort` | `psc_StudentEnrolls.CourseID` → `psc_Courses.CourseName` (lấy khóa qua bảng ngành, không qua lớp) |
| `originalCohort` | `psc_StudentEnrolls.OriginCourseID` → `psc_Courses.CourseName` |
| `trainingMode` | khóa → `psc_StudyTypes.StudyTypeName` |

Database trường ghi gì thì trả đúng như vậy (chỉ cắt khoảng trắng đầu cuối), không ghép thêm mục khác (vd bậc, năm nhập học), không tự điền thay (vd khóa gốc trống thì null, không lấy khóa hiện tại). Lớp có `IsInClass = 0` vẫn hiện.

| # | Việc | Gồm | |
|---|---|---|---|
| 0 | Xem dữ liệu thật | chạy vài câu SELECT bằng tài khoản dev: kiểu cột chữ (`NVARCHAR` hay `VARCHAR`, tiếng Việt có lỗi font không), collation (so email không phân biệt hoa thường thì khỏi `LOWER()`, dùng được index), kết nối có bắt buộc mã hóa (TLS) không · kết quả: cột tên `NVARCHAR` (tiếng Việt đúng), collation `CI_AS` nên so `=` là đủ, cột `Email` là `VARCHAR(50)` không có index (tham số khai báo `VarChar`), mã hóa không bắt buộc (vẫn bật), tài khoản dev không có quyền sửa |✓ |
| 1 | Cấu hình | `SCHOOL_DB_HOST/PORT/USER/PASSWORD` trong `app-config.ts`, tên database lấy từ `school-database.json` (đã có trong `.env.*`) · `SCHOOL_DB_HOST` trống mà dùng bản thật: báo lỗi rõ "chưa cấu hình database trường", backend vẫn chạy |✓ |
| 2 | Kết nối | thêm thư viện `mssql` · `SchoolDatabaseService`: một pool dùng chung, kết nối khi cần lần đầu, đóng khi tắt backend, thời gian chờ ngắn (vd 5 giây) · database trường lỗi / không tới được: trả 503 kèm câu thông báo, các trang khác vẫn chạy |✓ |
| 3 | Câu truy vấn | một câu SELECT dựng từ tên bảng, tên cột trong `school-database.json` (đặt trong `[...]` của SQL Server); giá trị người dùng chỉ đi qua tham số (`@email`, không nối chuỗi), `LEFT JOIN` các bảng ở trên · chỉ SELECT đúng các cột cần, **không bao giờ** SELECT cột mật khẩu của `psc_StudentInfo` · tách hàm thuần "dòng kết quả → `StudentInfo[]`" (cắt khoảng trắng, chuỗi rỗng thành null, sắp MSSV trùng email lên đầu) |✓ |
| 4 | Nối vào API | `findStudents` bản thật thay cho `throw realApiNotBuilt('dev-student-directory')`; tìm theo email của người dùng thay vì `userId` · bản giả `dev-student-directory` giữ nguyên · các hàm nhận người dùng (`id`, `email`) thay cho `userId` |✓ |
| 5 | Test | test hàm chuyển dòng → `StudentInfo[]` bằng dữ liệu giả (chạy trên CI, CI không tới được database trường) · test kết nối thật chỉ chạy khi có `SCHOOL_DB_HOST` · thử trên giao diện: `ALWAYS_REAL_APIS=dev-student-directory`, đăng nhập thử bằng một tài khoản có email sinh viên thật · đã thử trên 297 email thật (có đủ 47 email 2 MSSV): đều ra MSSV, trung bình 45 ms · đã thử trên giao diện |✓ |
| 6 | Container, bản thật | thử gọi từ trong container api (Docker tới được IP LAN) · container dev, prod gọi được · dùng tài khoản `lhquan` (không có quyền sửa), không làm tài khoản chỉ đọc riêng · máy chủ thật phải tới được database trường (Giai đoạn 3, bước 7) |✓ |
| 7 | Tài liệu | README (biến `SCHOOL_DB_*`), `.claude/CLAUDE.md` (cây thư mục, bỏ việc còn treo "cách kết nối database sinh viên"), `docs/business-rules.md` |✓ |

Để sau (ngoài phạm vi việc này): lấy họ tên (`psc_Students`), số điện thoại (`MobilePhone`, `HomePhone`) để điền sẵn khi sinh viên đăng nhập lần đầu.

Tên miền email sinh viên trong database trường là `email.hcmulaw.edu.vn`, là tên miền con của `hcmulaw.edu.vn`, nên `SCHOOL_EMAIL_DOMAINS` hiện có đã cho đăng nhập.

## Giai đoạn 3: Container hóa, triển khai (đang làm)

Ứng dụng đã đủ chức năng, kể cả `student-directory` bản thật (đọc database trường).

Cả dev lẫn bản thật đều chạy bằng container. Mỗi môi trường một tệp compose, một tệp biến môi trường, `up` là chạy, không sửa tay giá trị.

| | Dev | Bản thật |
|---|---|---|
| Compose | `docker-compose.dev.yml`: postgres + api (`pnpm dev`) + web (Vite) | `docker-compose.prod.yml`: postgres + api (bản build) + nginx (web đã build) |
| Biến môi trường | `.env.dev` (chép từ `.env.dev.example`) | `.env.prod` (chép từ `.env.prod.example`) |
| Lên git | chỉ `.env.dev.example`; `.env.dev` mỗi máy tự tạo | chỉ `.env.prod.example`; `.env.prod` tạo tay trên máy chủ |
| Bật / restart container | `migrate deploy` → seed dữ liệu mẫu (**xóa sạch**, về trạng thái gốc) → `pnpm dev` | `migrate deploy` → `seed:production` (Admin đầu tiên + cấu hình email, **chỉ thêm khi chưa có**, không xóa gì) → chạy backend |
| Sửa code | backend, web tự chạy lại bên trong container, không seed lại | build lại image rồi `up -d` |

Mô hình chạy trên máy chủ: chỉ `nginx` mở cổng ra ngoài.

```
Trình duyệt ──HTTPS──▶ nginx (80/443) ──/api──▶ api (NestJS, 3000) ──▶ postgres (5432)
                         └─ / : file web đã build (dist/)               └─ volume giữ dữ liệu
```

Bước 0 đến 6 tự làm được ngay, thử trên máy mình, không cần chờ ai. Bước 7 chờ thông tin từ bên ngoài, đến lúc có thì chỉ việc đưa lên.
Bước 6 (CI/CD) thử trọn vẹn trên máy cá nhân trước. Khi lên máy chủ trường chỉ đổi nơi chạy runner và `.env.prod`, quy trình giữ nguyên.

| # | Bước | Nhánh | Gồm | |
|---|---|---|---|---|
| 0 | Đóng gói | `trien-khai-dong-goi` | `api/Dockerfile` · build web thành `dist/` (đặt `VITE_USE_MOCK_BACKEND=false`, bỏ trống `VITE_APP_ENV` rồi mới build) · `nginx.conf` (`/api/` → `proxy_pass http://api:3000`, `/` → `dist/` với `try_files ... /index.html`, header `X-Forwarded-Proto`) · `docker-compose.prod.yml` (3 service, `restart: unless-stopped`, volume cho Postgres và `UPLOAD_DIR`, mount chứng chỉ) | ✓ |
| 1 | Tách biến môi trường dev / bản thật | `trien-khai-container` | `.env.dev.example`, `.env.prod.example` thay cho ba tệp mẫu hiện có (`.env.example` gốc, `api/.env.example`, `web/.env.example`): mỗi môi trường **một tệp** gồm biến Postgres, backend, giao diện; compose chia biến cho từng container · `.gitignore` bỏ qua `.env.dev`, `.env.prod`, giữ hai tệp mẫu · `.env.prod.example` ghi sẵn giá trị bản thật: `APP_ENV=` trống, `ENABLE_DEMO_APIS=false`, `WEB_BASE_URL_PRODUCTION`, `SMTP_*`, `GOOGLE_*`, email Admin đầu tiên, mật khẩu Postgres đặt mới · `VITE_*` của bản thật vẫn cố định trong `web/Dockerfile` (không bao giờ bật MSW ở bản thật) · app vẫn chỉ cấu hình bằng biến môi trường, container chỉ ghi sẵn giá trị: không có container vẫn chạy được (`loadApiEnvFile` đọc `.env.dev` ở thư mục gốc thay cho `api/.env`; biến compose truyền vào thì ưu tiên hơn, kiểm lại cách `process.loadEnvFile` xử lí biến đã có) · muốn thử API thật khi dev (vd đăng nhập Google) thì sửa `.env.dev` rồi `up -d api`, không cần bản prod · sửa README, `.claude/CLAUDE.md` (mục Hạ tầng) theo cách mới | ✓ |
| 2 | Container hóa dev | `trien-khai-container` | `docker-compose.dev.yml` (đã đổi tên từ `docker-compose.yml`): postgres (mở cổng 5432 để xem bằng công cụ DB) · api: target `dev` của `api/Dockerfile`, gắn mã nguồn vào container, lệnh khởi động `migrate deploy` → `prisma db seed` → `pnpm dev` (seed chỉ chạy lúc bật / restart container, sửa code thì `pnpm dev` tự chạy lại, không seed) · web: target `dev` của `web/Dockerfile`, Vite `https://localhost:5173`, `API_PROXY_TARGET=http://api:3000` · `node_modules` của container để trong volume riêng, không lẫn với máy · test chạy trong container (`docker compose -f docker-compose.dev.yml exec api pnpm test`) hoặc trên máy như cũ · trên máy vẫn `pnpm install` để VS Code gợi ý code, báo lỗi kiểu · chạy web một mình với API giả (MSW) vẫn làm được (`VITE_USE_MOCK_BACKEND=true` trong `.env.dev`) | ✓ |
| 3 | Cấu hình bản thật | `trien-khai-container` | `docker-compose.prod.yml` đọc `.env.prod` · lệnh khởi động api: `migrate deploy` → `seed:production` → `node dist/main.mjs`, mỗi lần bật / restart (đã có: `api/prisma/seed-production.ts` tạo Admin + cấu hình email, không xóa gì, chạy lại an toàn) · user dự án không có quyền `CREATEDB` ở bản thật (đã có: `APP_DB_CREATEDB: 'false'`; dev vẫn có vì `prisma migrate dev` cần tạo shadow database) · mật khẩu Postgres, SMTP, Google đặt mới, không dùng lại mật khẩu dev · email Admin đầu tiên lấy từ `FIRST_ADMIN_EMAIL` | ✓ |
| 4 | Chạy thử bản thật trên máy mình | `trien-khai-container` | `docker compose -f docker-compose.prod.yml up -d` với `localhost` và chứng chỉ tự kí · đăng nhập Google bằng Admin đầu tiên · nộp đơn, tải tệp, xử lí đơn, xuất Word, gửi thư · F5 ở trang con (vd `/forms/123`) không bị 404 · restart container: dữ liệu và tệp tải lên vẫn còn · đã thử: đăng nhập Google, lấy được thông tin sinh viên từ database trường, F5 trang con, http → https, restart giữ dữ liệu; nộp / xử lí / xuất Word / gửi thư đã thử ở bản dev (cùng code) | ✓ |
| 5 | Sao lưu | `trien-khai-sao-luu` | trang Sao lưu cho Admin: nơi lưu, sao lưu ngay, lịch định kì, lịch sử (mục **Sao lưu** bên dưới) · xem log đã có (`pnpm prod:logs`), `migrate deploy` đã tự chạy lúc bật container (bước 3) · khôi phục: tự chạy lệnh (`pg_restore`, giải nén `uploads/`), không làm trên giao diện | ✓ |
| 6 | CI/CD | `trien-khai-ci-cd` | GitHub Actions, chạy khi merge vào `main`: ① **CI**: chạy `pnpm --filter shared test`, `api test`, `web test` trên máy sạch (api cần Postgres tạm làm service container, chạy luôn migration); bỏ E2E Playwright cho nhẹ · đỏ thì dừng, không deploy ② **Build**: dựng image `api` và `nginx + web` rồi đẩy lên registry (GHCR); `VITE_USE_MOCK_BACKEND=false` và `VITE_APP_ENV=` đã đặt sẵn trong `web/Dockerfile`, CI không cần `.env.dev` ③ **Deploy**: máy đích kéo image mới → sao lưu Postgres → `migrate deploy` → `up -d` · thử deploy lên **máy cá nhân** bằng **self-hosted runner** (GitHub không tự với tới máy nằm sau mạng nhà / LAN) · secret để trong GitHub Secrets hoặc `.env` trên máy đích · tuỳ chọn: bấm Approve tay (GitHub Environments) trước khi deploy · đã viết: `.github/workflows/deploy.yml` (PR chỉ kiểm thử; push `main` thì kiểm thử → build đẩy GHCR tag theo commit → tự deploy lên `dev-machine` (máy cá nhân); Run workflow chọn `dev-machine` / `prod-machine` (máy chủ trường) thì deploy image đã build của commit mới nhất; mỗi máy một runner gắn nhãn và một Environment cùng tên), `docker/deploy.sh` (sao lưu bằng chức năng Sao lưu của cổng: lệnh `backup-before-update` trong container api đang chạy, vào mọi nơi lưu kiểu thư mục máy chủ, lịch sử ghi "Trước cập nhật" → `pull` → `up -d --no-build --wait`), compose dùng `API_IMAGE` / `WEB_IMAGE` có sẵn, README mục CI/CD · đã cài runner dev-machine-2 (nhãn `dev-machine,dev-machine-2`, chạy dạng dịch vụ) · đã cài runner `prod-machine` trên máy chủ `psc05` (mục **Máy chủ psc05** bên dưới), Run workflow chọn `prod-machine` deploy thành công 03/12/2026 · `DEPLOY_DIR` chỉ cần `.env.prod` và chứng chỉ: `docker/postgres/init` lấy từ mã nguồn runner tải về (`SOURCE_DIR` trong `deploy.sh`) · còn: máy trên trường (mục **Việc còn lại: máy trên trường** bên dưới) | |
| 7 | Lên máy chủ thật | (không có nhánh) | **đang chạy thử** trên máy chủ `psc05` qua Cloudflare quick tunnel (mục **Máy chủ psc05** bên dưới) · **chờ bên ngoài**: máy chủ Linux có Docker ✓ · domain / subdomain (vd `donthi.hcmulaw.edu.vn`) · chứng chỉ HTTPS thật · mở cổng 80/443 · thêm redirect `https://<domain>/api/auth/google/callback` vào OAuth client Google của trường (đã có) · máy chủ tới được database trường (192.168.3.25:1433) · xác nhận tên miền email thật để điền `SCHOOL_EMAIL_DOMAINS` · khi đủ thì: tạo `.env.prod` thật, mount chứng chỉ, `up -d`, đăng nhập Google bằng email trường, chạy lại các luồng chính | |

### Sao lưu

Tính năng của cổng, chỉ Admin dùng (quyền mới trong `ROLES`). Mỗi bản sao lưu luôn gồm **cả database lẫn tệp tải lên**: một tệp `sao-luu-<YYYYMMDD-HHmmss>.tar.gz` chứa `database.dump` (`pg_dump -Fc`) và thư mục `uploads/`. api tự chạy, không cần script ngoài.

Nơi lưu:

| Kiểu | Gồm |
|---|---|
| Thư mục trên máy chủ | Admin đặt tên và thư mục con, nằm trong `BACKUP_DIR` (volume `backups`, máy chủ thật có thể gắn ổ thứ hai vào đây); không cho ra ngoài `BACKUP_DIR` |
| Google Drive | Admin bấm kết nối tài khoản Google (OAuth client của trường, quyền `drive.file`), chọn thư mục có sẵn bằng Google Picker (thư mục chọn được cấp cho cổng); refresh token lưu mã hóa ở máy chủ, không trả về giao diện |
| Tải về máy Admin | chỉ có khi sao lưu ngay: tạo bản rồi tải thẳng về trình duyệt, không giữ trên máy chủ; bản đã lưu ở thư mục máy chủ cũng có nút tải về |

- **Sao lưu ngay**: popup chọn một hoặc nhiều nơi lưu, hoặc chỉ tải về máy này (tích tải về thì các nơi lưu bị khóa). Mỗi lúc chỉ chạy một bản, đang chạy thì nút khóa lại.
- **Lịch định kì**: nhiều lịch; mỗi lịch bật / tắt, hằng ngày hoặc hằng tuần (thứ mấy), giờ chạy, nơi lưu (một hoặc nhiều, không có Tải về). Mỗi nơi lưu đặt giữ N bản gần nhất (bản cũ hơn tự xóa sau mỗi lần sao lưu thành công, chạy tay hay định kì đều vậy). Giờ theo `Asia/Ho_Chi_Minh`.
- **Lịch sử**: mỗi lần chạy một dòng: lúc bắt đầu, thời gian chạy, chạy tay (ai bấm), định kì hay trước cập nhật (CI/CD), nơi lưu, dung lượng, thành công / lỗi (kèm câu lỗi). Bảng phân trang ở máy chủ, tìm, lọc, sắp xếp như các bảng khác. Trên đầu trang: lần sao lưu thành công gần nhất, lần chạy định kì tới.
- Lỗi khi sao lưu (hết chỗ, mất kết nối Drive…) ghi vào lịch sử, không làm hỏng các trang khác.

| # | Việc | Gồm | |
|---|---|---|---|
| 0 | Hợp đồng | `shared/src/api-contract/backups.ts`: nơi lưu, lịch, lịch sử, sao lưu ngay, tải về · quyền mới · câu thông báo | ✓ |
| 1 | API giả, giao diện | handler MSW · hook · trang Sao lưu trong menu Admin: thẻ tóm tắt, nơi lưu, lịch, bảng lịch sử | ✓ |
| 2 | Bảng, chạy sao lưu | `schema.prisma`: `BackupTarget`, `BackupSchedule`, `BackupRun` · `pg_dump` trong image api (bản `postgresql-client` khớp Postgres 18) · volume `backups` · tạo tệp `.tar.gz`, lưu vào thư mục máy chủ, tải về | ✓ |
| 3 | Lịch định kì | api tự kiểm mỗi phút, tới giờ thì chạy · giữ N bản gần nhất · restart không chạy trùng | ✓ |
| 4 | Google Drive | kết nối tài khoản ngay trong hộp thêm / sửa nơi lưu (popup sang Google, callback báo email về hộp thoại; bản giả `dev-google-drive-connect`) ✓ · ô thư mục kiểu "Lưu thành…": chỗ lưu (My Drive hoặc chọn bằng Google Picker) + tên thư mục mới không bắt buộc, máy chủ tạo khi Lưu vì Picker không tạo được (`GOOGLE_PICKER_API_KEY`; trước đó gõ đường dẫn thì cổng tạo thư mục mới trùng tên vì `drive.file` không thấy thư mục có sẵn), tải tệp lên · xóa bản cũ trên Drive · mất quyền thì báo trong lịch sử · nút Mở trên Drive ở lịch sử · đã thử với tài khoản Google thật trên bản prod | ✓ |
| 5 | Test, tài liệu | test api (quyền, lịch, giữ N bản) · thử trên bản prod ở máy mình · README, `docs/business-rules.md` · đã thử trên bản prod ở máy mình: thư mục máy chủ, Drive, tải về, lịch | ✓ |

### Máy chủ psc05

Máy chủ trường `192.168.67.18` (tên `psc05`): Ubuntu 24.04, 8 nhân, RAM 15 GB, ổ `/` 48 GB. Tài khoản đăng nhập `administrator` (có `sudo`); thông tin ở tệp `Linux-Server-Info.txt` trên Drive. Tới được database trường (192.168.3.25:1433) và Internet. Tường lửa `ufw` đang tắt.

- **Docker**: cài từ repo chính thức của Docker (Engine + Compose), tự bật khi khởi động máy.
- **Tài khoản `deploy`**: chỉ để chạy Docker và deploy, thuộc nhóm `docker`, không có `sudo`. Dùng chung cho các app sau này trên máy này (mỗi app một thư mục, một tệp compose, một runner).
- **Runner**: `/home/deploy/actions-runner`, tên `psc05`, nhãn `prod-machine`, chạy dạng dịch vụ systemd bằng `deploy`; `.env` của runner: `DEPLOY_DIR=/home/deploy/cong-xu-li-don`.
- **`DEPLOY_DIR`** `/home/deploy/cong-xu-li-don`: `.env.prod` (chép từ bản thử trên máy mình, mật khẩu Postgres đặt mới; chỉ `deploy` đọc được) · `docker/nginx/certs` chứng chỉ tự kí (chỉ để nginx chạy được; người dùng thấy chứng chỉ của Cloudflare).
- **Cloudflare quick tunnel** (tạm, chưa có domain): container `cloudflared-quick` (`--network host`, `--url https://localhost:443 --no-tls-verify`, `restart unless-stopped`), không nằm trong compose. Địa chỉ hiện tại `https://elegant-entrepreneurs-strictly-produce.trycloudflare.com`, đã đặt vào `WEB_BASE_URL_PRODUCTION` và redirect URI Google (đăng nhập, Google Drive).
  Container `cloudflared-quick` khởi động lại (vd restart máy chủ) thì **địa chỉ đổi**: lấy địa chỉ mới bằng `docker logs cloudflared-quick`, sửa `WEB_BASE_URL_PRODUCTION` trong `.env.prod` rồi `up -d api`, sửa redirect URI trên Google Console.
- Đã thử 03/12/2026: deploy bằng Run workflow `prod-machine` · migration, `seed:production` · trang chủ, F5 trang con, `/api/health` qua tunnel · container api tới được database trường · đăng nhập Google bằng Admin đầu tiên.
- Còn lại: domain thật (named tunnel của Cloudflare cần một domain đưa vào Cloudflare, hoặc domain của trường) thay quick tunnel · xin phép trường trước khi mở cho sinh viên dùng qua Internet · thử nộp, xử lí đơn, xuất Word, gửi thư trên máy chủ.

### Việc còn lại: máy trên trường (dev-machine-1)

Workflow đã đổi (commit `aa00be2`): push vào `main` thì máy dev nào đang bật nhận deploy; `DEPLOY_DIR` lấy từ `.env` trong thư mục runner của từng máy, không còn ở GitHub Environment.

- [ ] `git switch main && git pull`
- [ ] GitHub → Settings → Actions → Runners → runner của máy trường: thêm nhãn `dev-machine-1`, giữ `dev-machine`
- [ ] Tạo tệp `.env` trong thư mục runner (chỗ có `run.sh` / `run.cmd`), một dòng `DEPLOY_DIR=<thư mục repo trên máy trường>`, rồi chạy lại runner
- [ ] Docker tự bật khi mở máy (Docker Desktop → Settings → General → Start Docker Desktop when you sign in)
- [ ] Runner tự bật: Linux / WSL thì `sudo ./svc.sh install && sudo ./svc.sh start`; Windows thì chạy `run.cmd` bằng tài khoản đang mở Docker Desktop (README: không cài thành service)
- [ ] Thử: Actions → CI/CD → Run workflow → chọn `dev-machine-1`

### Lưu ý khi triển khai

- `VITE_*` được nhúng vào `dist/` lúc build. Bản thật đặt cố định trong `web/Dockerfile`; dev lấy từ `.env.dev`.
- `API_PROXY_TARGET` chỉ dùng ở dev (Vite làm proxy). Bản thật thì nginx làm việc này.
- Khi `ENABLE_DEMO_APIS=false`, chỉ còn đăng nhập Google: phải có OAuth client và tên miền email đúng trước khi mở cho người dùng.
- Backend không cần `trust proxy`: cookie `secure` theo `APP_ENV`, không đọc `req.protocol` / `req.ip` (đã kiểm ở bước 0).
- Compose tự dựng `DATABASE_URL` từ biến Postgres trong tệp env (host `postgres`), không ghi chuỗi kết nối hai lần.
- `api` và `postgres` bản thật không mở cổng ra ngoài, nginx gọi backend bằng tên service (`http://api:3000`), không dùng `127.0.0.1`.
- Mật khẩu SMTP, `GOOGLE_CLIENT_SECRET`, mật khẩu Postgres bản thật chỉ nằm trong `.env.prod` trên máy chủ, không commit, không đóng gói vào image.
- Không dùng `down -v` (`pnpm prod:wipe`) trên máy chủ thật: xóa luôn volume, mất dữ liệu và tệp tải lên (dev thì không sao, bật lại là seed lại).

## Hạn xử lí đơn ✓

Người soạn loại đơn đặt **thời gian xử lí tối đa** (số ngày làm việc) cho từng phiên bản loại đơn. Mỗi lá đơn có hạn xử lí; sinh viên và cán bộ thấy hạn, cán bộ lọc được đơn sắp tới hạn / quá hạn, người xử lí nhận thư nhắc. Kèm theo: chuyển giao đơn thì người nhận đơn nhận thư báo.

Làm trên nhánh `han-xu-li`, **từng bước một**: xong bước nào thì chạy test, cậu bấm thử, cậu cho phép thì mới commit, rồi mới sang bước sau.

Luật tính hạn (đã chốt):

- Đơn vị: **ngày làm việc** = trọn 24 giờ của Thứ Hai đến Thứ Sáu, theo giờ Việt Nam, **trừ ngày nghỉ** (lễ, Tết, nghỉ bù) do Admin nhập. Không có ngày làm bù: Thứ Bảy, Chủ nhật luôn là ngày nghỉ.
- Hạn đặt ở **phiên bản** loại đơn, đi theo bản chụp lúc nộp: sửa hạn của loại đơn không đổi hạn của đơn đã nộp. Để trống = không giới hạn: đơn vẫn có tình trạng hạn như mọi đơn, là **Không có hạn**.
- Tính theo **thời điểm**, ngay từ **lúc nộp**: đồng hồ chạy từ đúng lúc nộp, chỉ chạy trong ngày làm việc, đủ N × 24 giờ là hết hạn. Vd nộp 10:00 Thứ Sáu, hạn 3 ngày → 10:00 Thứ Tư tuần sau; nộp 15:00 Thứ Bảy → đồng hồ chạy từ 00:00 Thứ Hai.
- **Tạm dừng khi chờ bổ sung**: đồng hồ dừng từ lúc Yêu cầu bổ sung, sinh viên gửi bổ sung thì chạy tiếp phần còn lại (không tính lại từ đầu). Đang chờ bổ sung thì chưa có hạn, chỉ ghi còn bao lâu; không có tình trạng hạn riêng (trạng thái Cần bổ sung đã nói điều đó), tình trạng xếp theo thời gian còn lại lúc dừng.
- Tình trạng hạn: Còn hạn · Sắp tới hạn (còn 1 ngày làm việc trở xuống) · Quá hạn · Xong đúng hạn / Xong trễ hạn (đã Duyệt / Từ chối) · Không có hạn (loại đơn lúc nộp không giới hạn). Mọi đơn có đúng một tình trạng, không có trường hợp riêng.
- Tình trạng tính ở máy chủ mỗi lần trả đơn, từ lịch sử đơn (`FormEvent`), không lưu riêng.

| # | Bước | Gồm | |
|---|---|---|---|
| 0 | Luật dùng chung | `shared/`: thêm `maxProcessingDays` (số nguyên 1–365 hoặc null) vào phiên bản loại đơn và bản chụp · hàm thuần tính ngày làm việc (nhận danh sách ngày nghỉ), tính hạn và tình trạng hạn từ lịch sử · test đủ các trường hợp: cuối tuần, ngày nghỉ, tạm dừng nhiều lần, đang chờ bổ sung, xong đúng hạn / trễ hạn | ✓ |
| 1 | Ngày nghỉ | trang **Ngày nghỉ** trong Cấu hình (thẻ mới, chỉ Admin, quyền `manageHolidays`): lịch cả năm, ngày nghỉ tô xanh, Thứ Bảy, Chủ nhật tô xám; bấm một ngày để thêm / sửa, nhấn giữ rồi kéo để chọn nhiều ngày; một ngày hoặc một khoảng ngày (tối đa 31 ngày), kèm tên, không trùng nhau · hợp đồng `shared/src/api-contract/holidays.ts` · API giả, backend (bảng `Holiday`, migration) · seed dev có sẵn ngày nghỉ 2026–2027; bản thật để trống · test | ✓ |
| 2 | Trình soạn loại đơn | ô "Thời gian xử lí tối đa (ngày làm việc)" trong khung thông tin loại đơn, để trống được · kiểm tra như các ô khác · API giả lưu · backend: cột mới ở `FormTypeVersion`, migration, lưu và trả về · seed: loại đơn dev có hạn, bản thật để trống (Phòng tự đặt) | ✓ |
| 3 | Hạn ở chi tiết đơn | `FormDetail` thêm hạn và tình trạng hạn · khung Thông tin đơn hiện: hạn, còn N ngày / trễ N ngày / tạm dừng chờ bổ sung / xong đúng hạn · sinh viên và cán bộ cùng thấy · API giả, backend, test | ✓ |
| 4 | Bảng đơn | chỉ thêm cột Tình trạng hạn (lọc: sắp tới hạn, quá hạn…; không có cột ngày hạn) ở Quản lí đơn và Đơn phụ trách · API giả, backend, test · sắp xếp gấp nhất trước (Quá hạn → Sắp tới hạn → Còn hạn → Không có hạn → Xong trễ hạn → Xong đúng hạn) · khung thống kê **Theo tình trạng hạn** (vành khuyên, dưới khung Theo trạng thái; bấm để lọc bảng) | ✓ |
| 5 | Thư cho cán bộ: cấu hình | trang Cấu hình email thêm ba tab **Nhắc sắp tới hạn**, **Nhắc quá hạn**, **Được chuyển giao** (bật / tắt, tiêu đề, nội dung như bốn thư cho sinh viên) · mã chèn mới `{han_xu_li}`; thư chuyển giao thêm mã người chuyển giao · ghi rõ người nhận của từng tab: thư cho sinh viên gửi người nộp đơn, thư nhắc gửi người xử lí, thư chuyển giao gửi người nhận đơn · hợp đồng `email.ts` đổi từ "bốn lúc gửi theo trạng thái" sang bảy lúc gửi · API giả, backend lưu, gửi thư thử · dữ liệu cấu hình email đã lưu ở bản thật tự thêm ba tab mặc định (không mất bốn thư cũ) · test · đã làm: mỗi thư ghi `kind` thay cho `status`, mã `{nguoi_chuyen_giao}`, đọc cấu hình cũ bằng `withAllEmailEvents` (không cần migration) | ✓ |
| 6 | Thư cho cán bộ: gửi | **thư chuyển giao**: gửi ngay khi Chuyển giao xong (`workflow.service.ts`, như thư khi ra quyết định), cho người nhận đơn; gửi lỗi không làm hỏng việc chuyển giao · **thư nhắc**: backend tự kiểm mỗi 10 phút, chỉ gửi từ 07:00: "sắp tới hạn" (trước 1 ngày làm việc) và "quá hạn" · người nhận: **người xử lí**; đơn chưa tiếp nhận (chưa có người xử lí) thì gửi **mọi Admin** · mỗi đơn mỗi loại thư gửi một lần cho mỗi hạn (hạn lùi vì bổ sung thì nhắc lại theo hạn mới), ghi vào cột mới của `Form` để restart không gửi trùng · `dev-email` gửi về `DEV_EMAIL_REDIRECT_TO` như thư khác · test · đã làm: `DeadlineReminderService` (kiểm mỗi 10 phút), cột `dueSoonRemindedFor` / `overdueRemindedFor` ghi hạn đã nhắc, gửi lỗi thì lần sau gửi lại; seed dev coi đơn mẫu đang Sắp tới hạn / Quá hạn là đã nhắc (bật dev không gửi cả loạt thư) | ✓ |
| 7 | Tài liệu | `docs/business-rules.md`, README (nếu có biến mới), cây thư mục trong `.claude/CLAUDE.md` nếu thêm tệp · đã làm: mục mới **Hạn xử lí đơn** (luật tính hạn, tình trạng hạn, ngày nghỉ), mục Cấu hình email bảy lúc gửi và thư nhắc, quyền `manageHolidays`; README sửa `DEV_EMAIL_REDIRECT_TO`; cây thư mục thêm `email/`, `holidays/` | ✓ |

## Cấu hình thời gian của loại đơn ✓

Trình soạn loại đơn thêm nút tròn thứ ba ở góc phải dưới (icon đồng hồ, cạnh hai nút mẫu xuất file), mở khung nổi **Cấu hình thời gian** gồm hai mục: **Thời gian xử lí** và **Thời gian đóng mở**.
Cấu hình này thuộc **loại đơn**, áp dụng cho mọi phiên bản; sửa không tạo phiên bản mới, bấm Lưu ở hàng nút cuối như mẫu xuất file.
Trạng thái phiên bản (Nháp / Đang mở / Đã đóng) vẫn ở thẻ Thông tin loại đơn như cũ; chỉ ô Thời gian xử lí tối đa chuyển ra khung mới.

Làm **từng bước một** như mục Hạn xử lí đơn: xong bước nào thì chạy test, cậu bấm thử, cậu cho phép thì mới commit.

Luật (đã chốt):

- **Thời gian xử lí tối đa** chuyển từ phiên bản lên loại đơn (migration lấy giá trị của phiên bản mới nhất). Đơn vẫn chụp giá trị lúc nộp: sửa chỉ áp dụng cho đơn nộp sau đó, đơn đã nộp giữ hạn cũ.
- **Thời gian đóng mở**: mỗi loại đơn **một** giờ tự mở và **một** giờ tự đóng (giờ Việt Nam, tới phút), đều không bắt buộc, giờ đóng phải sau giờ mở. Không phải danh sách: hẹn đợt mới thì sửa giờ cũ; xóa trống ô là bỏ hẹn.
- **Tự mở mở phiên bản nào**: người dùng chọn phiên bản trong khung (mặc định phiên bản mới nhất), **chọn được cả bản Nháp**: tới giờ bản Nháp tự mở, nội dung khóa lại như bấm Đang mở. Mở thì phiên bản đang mở khác tự đóng, như bấm tay.
- **Tự đóng**: đóng phiên bản đang mở. Đơn đã nộp vẫn xử lí bình thường.
- Backend tự kiểm **mỗi phút**, tới giờ thì đổi trạng thái (như cán bộ bấm tay, ghi người đổi là hệ thống).
- **Chạy xong chỉ đánh dấu đã chạy**, giờ vẫn hiện trong khung kèm "✓ đã mở" / "✓ đã đóng"; restart không chạy lại. Sửa sang giờ khác thì bỏ dấu, tới giờ mới lại chạy. Dấu chỉ theo giờ: đổi phiên bản tự mở, sửa thời gian xử lí không ảnh hưởng dấu.
- **Giờ hẹn mới hoặc vừa sửa phải sau thời điểm hiện tại** (gõ nhầm ngày đã qua thì báo lỗi, không cho lưu); giờ giữ nguyên thì không xét.
- **Cán bộ bấm tay** mở / đóng: làm theo bấm tay ngay, giờ hẹn vẫn giữ; tới giờ hẹn mà trạng thái đã đúng thì không đổi gì (vd đã đóng sớm thì tới giờ đóng không làm gì; mở sớm thì tới giờ đóng vẫn tự đóng).
- **Sinh viên thấy** hạn nhận đơn khi chọn loại đơn (hộp **+ Nộp đơn mới**), vd "Nhận đơn đến 17:00 05/12/2026", khi loại đơn có giờ tự đóng chưa chạy.

| # | Bước | Gồm | |
|---|---|---|---|
| 0 | Luật, hợp đồng | `shared/`: `maxProcessingDays` chuyển sang loại đơn; giờ tự mở, phiên bản tự mở, giờ tự đóng, dấu đã chạy · hợp đồng lưu cấu hình thời gian (endpoint riêng của loại đơn, không tạo phiên bản) · kiểm tra (1–365 ngày, giờ đóng sau giờ mở, phiên bản có thật) · hàm thuần "tới giờ chưa, cần làm gì" · test · đã làm: endpoint `GET/PUT /form-types/:id/time-settings`, `validateFormTypeTimeSettings` (thêm: giờ mới phải sau thời điểm hiện tại), `business-rules/form-types--schedule.ts`; ô `maxProcessingDays` ở phiên bản bỏ ở bước 1, 2 (bỏ ngay thì api, web hỏng biên dịch) | ✓ |
| 1 | Backend | migration (cột mới ở `FormType`, chuyển `maxProcessingDays` từ `FormTypeVersion`, lấy giá trị phiên bản mới nhất) · lưu, trả về · lúc nộp đơn chụp hạn từ loại đơn · bộ hẹn giờ kiểm mỗi phút, mở / đóng qua cùng chỗ với bấm tay · seed dev / bản thật · test · đã làm: cột mới ở `FormType` (thời gian xử lí lấy theo phiên bản mới nhất), `GET/PUT time-settings`, `FormTypeScheduleService` kiểm mỗi phút, chạy thử trên dev đúng giờ · khác kế hoạch: không ghi lần lưu của phiên bản khi hệ thống đổi (dấu ✓ cho biết), bản Nháp chưa hợp lệ thì không tự mở (vẫn ✓, ghi log) · kèm sửa: database lưu giờ chuẩn UTC (`common/database-adapter.ts`), trước đó lưu sớm 7 tiếng | ✓ |
| 2 | API giả, giao diện trình soạn | MSW · hook · nút đồng hồ và khung Cấu hình thời gian (chọn ngày giờ, chọn phiên bản tự mở, dấu đã chạy) · bỏ ô Thời gian xử lí khỏi thẻ Thông tin loại đơn · thay đổi chưa lưu, Bỏ thay đổi như mẫu xuất file · test · đã làm: nút đồng hồ màu xám trên hai nút mẫu, khung `TimeSettingsPanel` (ô phiên bản tự mở đứng trên ô giờ mở), bản soạn `timeSettingsForm.ts`, bấm Lưu mà còn lỗi thì tự mở khung; bỏ `maxProcessingDays` khỏi phiên bản ở `shared/`, api, web, seed (thời gian xử lí ở loại đơn) · API giả không có bộ hẹn giờ chạy nền: mỗi lần đọc loại đơn thì chạy các giờ đã tới · tách phần chung của các nút tròn, khung nổi ra `EditorDock.tsx`, `EditorPopup.tsx` (trước nằm trong tệp của mẫu xuất file) | ✓ |
| 3 | Sinh viên thấy hạn nhận đơn | hộp chọn loại đơn hiện "Nhận đơn đến …" · hợp đồng danh sách loại đơn đang mở thêm giờ tự đóng · test · đã làm: `GET /form-types/open` thêm `acceptsUntil` (giờ tự đóng chưa chạy, `pendingCloseAt`), câu `FORM_TYPE_TIME_MESSAGES.acceptsUntil` | ✓ |
| 4 | Tài liệu | `docs/business-rules.md` (mục Loại đơn, Hạn xử lí đơn), cây thư mục nếu thêm tệp · đã làm: mục Loại đơn thêm **Cấu hình thời gian** (thay dòng thời gian xử lí ở phiên bản), hạn nhận đơn ở hộp chọn loại đơn, ghi chú database lưu giờ UTC; cây thư mục không đổi (chỉ thêm tệp trong thư mục có sẵn) | ✓ |

## Loại đơn theo mẫu Word ✓

Mẫu Word ở Google Drive, thư mục `CongXuLiDon/Mẫu Đơn` (32 mẫu), đánh số theo ngày sửa, cũ trước. Đơn 1, 2 làm lần lượt; ngày 18/11/2026 đã soạn sẵn cả 30 đơn còn lại vào database dev ở dạng **Nháp**. Ngày 18/11/2026 cậu đã duyệt, sửa xong cả 32 đơn; đã đưa cả 32 vào seed. Seed dev và seed bản thật đều có đủ 32 (muốn chừa mã nào khỏi bản thật thì thêm vào `PRODUCTION_EXCLUDED_FORM_TYPE_PREFIXES` trong `shared/src/seed/production-form-types.ts`). Còn hỏi Phòng: giữ cả `DN` và `DNPA` hay bỏ một.

### Mỗi đơn

1. Đọc mẫu Word trên Drive.
2. Dựng loại đơn (tên, mã đơn 2–5 chữ in hoa không dấu, mô tả, các phần, câu hỏi), ghi thẳng vào database dev, để **Nháp** (đã xong cho cả 32 đơn).
3. Cậu xem, sửa trên trình soạn đến khi ưng. Trong lúc này **không restart api** (`pnpm dev:reset`, CI deploy): restart là seed lại, mất bản đang sửa.
4. Cậu OK: lấy bản đó từ database dev, đưa vào `shared/src/seed/school-form-types.ts`: seed dev và seed bản thật (`api/prisma/production-seed.ts`, chỉ thêm khi chưa có, không ghi đè bản Admin đã sửa) cùng đọc tệp này.
5. Đánh ✓ bên dưới, sang đơn tiếp.

Quy ước dựng:
- Thông tin đã có ở hồ sơ (họ tên, MSSV, lớp, ngành, khóa, hình thức đào tạo, SĐT, email) không hỏi lại trong đơn.
- Chỗ "Học kỳ … năm học …" thành câu hỏi riêng (học kỳ chỉ có Học kỳ 1, Học kỳ 2, không có học kỳ hè); bảng trong mẫu thành câu hỏi Bảng nhiều dòng; lí do thành Đoạn văn; lời cam kết thành câu Chọn nhiều một lựa chọn, bắt buộc; Ghi chú thành Khối thông báo.
- Phần chữ kí, ý kiến của Phòng không đưa vào (cán bộ xử lí trên cổng).
- Mẫu xuất Word của từng loại đơn: để sau.
- Đã xóa 10 loại đơn mẫu thử (chỉ có câu "Lí do") khỏi seed dev. Đã bỏ Xét miễn môn (`xmm`), Đơn thử nghiệm (`thu`): loại đơn chính của dữ liệu mẫu là `XMR` (đơn 19, có mẫu Word mẫu, nhiều đơn nhất), mỗi loại đơn khác có 3 đơn mẫu (câu trả lời dựng theo cấu trúc loại đơn, `shared/src/seed/sample-answers.ts`); dev mở sẵn mọi loại đơn.

Cột cuối: **Nháp** = đã có trong database dev, chờ duyệt · **✓** = đã OK, đã vào seed.

| # | Mẫu | |
|---|---|---|
| 1 | Đơn đề nghị đăng ký học phần muộn (`DKHPM`) | ✓ |
| 2 | Đơn đề nghị đăng ký học phần học lại, học cải thiện (`HLCT`) | ✓ |
| 3 | Đơn đề nghị đăng ký học bổ sung học phần, tín chỉ (`BSHP`) | ✓ |
| 4 | Đơn đề nghị rút bớt, hủy các học phần đã đăng ký (`RBHP`) | ✓ |
| 5 | Đơn đăng ký dự thi kết thúc học phần (`DKDT`) | ✓ |
| 6 | Đơn đề nghị chuyển lịch thi kết thúc học phần (`CLT`) | ✓ |
| 7 | Đơn đề nghị hoãn thi kết thúc học phần (`HTHP`) | ✓ |
| 8 | Đơn phản ánh về điểm đánh giá bộ phận (`PADBP`) | ✓ |
| 9 | Đơn phản ánh về điểm thi kết thúc học phần (có dự thi không có điểm, vấn đáp, GDTC) (`PADT`) | ✓ |
| 10 | Đơn đề nghị tạm hoãn học học phần (`THHP`) | ✓ |
| 11 | Đơn đề nghị nghỉ học tạm thời và bảo lưu kết quả học tập (`BLKQ`) | ✓ |
| 12 | Đơn đề nghị tiếp tục học (`TTH`) | ✓ |
| 13 | Đơn đề nghị thôi học (`TH`) | ✓ |
| 14 | Đơn đề nghị chuyển ngành (`CN`) | ✓ |
| 15 | Đơn đề nghị chuyển chương trình đào tạo (`CCT`) | ✓ |
| 16 | Đơn đề nghị chuyển hình thức đào tạo (`CHT`) | ✓ |
| 17 | Đơn đề nghị chuyển trường (`CTR`) | ✓ |
| 18 | Đơn đề nghị xét miễn học học phần, công nhận kết quả đào tạo và chuyển đổi tín chỉ đã tích lũy (`XMT`) | ✓ |
| 19 | Đơn đề nghị xét miễn học học phần và chuyển đổi tín chỉ (đã học ở cơ sở đào tạo khác) (`XMR`) | ✓ |
| 20 | Đơn đề nghị xét chuyển điểm cho sinh viên chuyển trường (`CDCT`) | ✓ |
| 21 | Đơn đề nghị xét miễn học học phần (nộp chứng chỉ tin học, GDQP-AN) (`XMCC`) | ✓ |
| 22 | Đơn đề nghị không làm khóa luận tốt nghiệp (`KKL`) | ✓ |
| 23 | Đơn đề nghị cấp lần 1, đổi lại Giấy giới thiệu thực tập (`GTTT`) | ✓ |
| 24 | Đơn đề nghị xét, công nhận tốt nghiệp và cấp bằng cử nhân (`XTN`) | ✓ |
| 25 | Đơn đề nghị hoãn xét, công nhận tốt nghiệp và cấp bằng cử nhân (`HXTN`) | ✓ |
| 26 | Đơn đề nghị xét, công nhận tốt nghiệp và cấp bằng cử nhân theo chuẩn đại trà (`XTNC`) | ✓ |
| 27 | Đơn đề nghị (các nội dung khác) (`DN`) | ✓ |
| 28 | Đơn đề nghị, phản ánh (`DNPA`) | ✓ |
| 29 | Đơn đăng ký dự thi kết thúc học phần do đóng học phí muộn (`DTM`) | ✓ |
| 30 | Đơn đề nghị chuyển lịch thi TOEIC (`CLTT`) | ✓ |
| 31 | Đơn đề nghị hủy thi TOEIC (`HTT`) | ✓ |
| 32 | Đơn cấp lại thẻ sinh viên (VB2CQ, VLVH, TX) (`CLTSV`) | ✓ |
