# Cổng xử lí đơn — Phòng Đào tạo Đại học, Trường ĐH Luật TP.HCM (ULAW)

Ứng dụng web để **sinh viên nộp đơn trực tuyến** và **Phòng Đào tạo Đại học tiếp nhận, xử lí, quản lí đơn**.
Loại đơn ban đầu là **32 mẫu đơn Word** của Phòng Đào tạo Đại học. Cán bộ sửa, tạo thêm loại đơn bằng trình soạn form kiểu Google Form.

## Kế hoạch

Xem @plan.md

## Cách làm việc

Xem @cach-lam-viec.md

## Nghiệp vụ cốt lõi (tóm tắt)

Chi tiết: `docs/business-rules.md`.

- **Đăng nhập**: Google OAuth, chỉ email trường (`hcmulaw.edu.vn` và tên miền con, cần xác nhận lại tên miền thật).
  Lần đầu đăng nhập: xác nhận họ tên; CCCD và SĐT không bắt buộc. Thông tin sinh viên (MSSV, lớp, ngành, khóa…) lấy từ database trường, chỉ đọc.
- **Vai trò**: Người nộp đơn · Người xử lí đơn · Admin. Quyền khai báo tập trung ở `ROLES` (`shared/src/business-rules/accounts--permissions.ts`).
- **Vòng đời đơn**: `nop` Đã nộp → (Tiếp nhận) → `xet` Đang xét → `duyet` Đã duyệt / `tc` Từ chối / `bs` Cần bổ sung
  → sinh viên sửa → `bsg` Đã bổ sung → tiếp nhận lại.
  Sửa được khi `nop|bs|bsg` · tiếp nhận được khi `nop|bsg` · chuyển giao được khi `xet|bs|bsg` · ra quyết định khi `xet`.
- **Loại đơn**: gồm các phần → câu hỏi (text, số, bảng, tệp…). Mỗi loại đơn có nhiều phiên bản; mỗi phiên bản Nháp / Đang mở / Đã đóng. Mã đơn `<TIỀN TỐ>-<NĂM>-<PHIÊN BẢN>-<STT>`, vd `XMR-2026-001-00001`.
- **Xuất file**: mẫu Word theo từng loại đơn, có mã thay thế `{...}`, xuất ra PDF. Người nộp chỉ nộp ảnh, PDF, không nộp Word.

---

## Công nghệ (đã chốt ngày 09/11/2026)

Cả frontend và backend dùng **TypeScript**, đặt trong **một repo (monorepo, pnpm workspaces)**.
Lí do: dùng chung một bộ định nghĩa trạng thái, vai trò, quyền, kiểu câu hỏi và kiểm tra dữ liệu cho cả hai phía.
Như vậy luật nghiệp vụ chỉ viết một lần.

### Frontend: `web/`

| Việc | Chọn | Ghi chú |
|---|---|---|
| Khung | **React + Vite** | SPA, trang nội bộ, không cần SEO nên không cần Next.js |
| Điều hướng | **React Router** | |
| Gọi API, cache | **TanStack Query** | Tự tải lại sau khi Tiếp nhận / Duyệt… |
| Form | **React Hook Form + Zod** | Zod schema lấy từ `shared/`, dùng chung với backend |
| Bảng | **TanStack Table** | Tìm kiếm, sắp xếp nhiều cột, lọc, phân trang |
| Giao diện | **CSS Modules** + biến CSS (`web/src/styles/tokens.css`) | Font Be Vietnam Pro |
| Xem tệp | pdf.js, docx-preview | Tải khi cần |
| Kiểm thử | Vitest, Playwright (E2E) | |

### Backend: `api/`

| Việc | Chọn | Ghi chú |
|---|---|---|
| Khung | **NestJS** (Node.js) | Chia module rõ ràng; Guard/Decorator hợp để kiểm tra quyền |
| CSDL | **PostgreSQL** | Câu trả lời của đơn và cấu trúc loại đơn lưu dạng **JSONB** |
| ORM | **Prisma** | Migration, seed dữ liệu mẫu |
| Đăng nhập | Google OAuth (authorization code + PKCE, tự gọi Google bằng `fetch`, không dùng Passport), kiểm tra tên miền ở máy chủ theo `SCHOOL_EMAIL_DOMAINS` | Phiên đăng nhập bằng cookie httpOnly |
| Tệp tải lên | **Ổ đĩa máy chủ** | |
| Xuất đơn | **docxtemplater**, **LibreOffice** | Điền mã `{...}` vào mẫu .docx rồi đổi sang PDF |
| Dữ liệu sinh viên | Module `student-directory`, **mssql** | Đọc SQL Server của trường theo email, chỉ đọc; tên bảng, cột ở `school-database/` |
| Tài liệu API | Swagger (OpenAPI) tự sinh | |
| Kiểm thử | Vitest + Supertest | Cùng công cụ test với `web/`, `shared/` |

### Hạ tầng

- **Docker Compose**: dev `docker-compose.dev.yml` (postgres + api `pnpm dev` + web Vite, mã nguồn gắn từ máy vào), bản thật `docker-compose.prod.yml` (postgres + api + nginx).
- Biến môi trường: mỗi môi trường một tệp ở thư mục gốc, gồm biến PostgreSQL, backend, giao diện: `.env.dev` (dev), `.env.prod` (bản thật). Không commit, mẫu ở `.env.dev.example`, `.env.prod.example`. Backend, Prisma, Vite đọc `.env.dev` khi chạy trên máy; container nhận biến do compose truyền vào (`--env-file`), biến đã có không bị tệp ghi đè.
- Mỗi biến một việc: `VITE_APP_ENV` chỉ bật phần thử nghiệm của giao diện; `APP_ENV` chỉ chọn môi trường backend (dev / bản thật); `ENABLE_DEMO_APIS` (+ `ALWAYS_REAL_APIS`) chỉ chọn bản giả hay bản thật của API backend (vd đăng nhập thử hay Google). Một cách làm cho mọi API có bản giả: bản giả `dev-<tên>` bọc `JUST FOR DEMO`, bản thật chưa phát triển thì `throw realApiNotBuilt('dev-<tên>')` (501), không chặn backend chạy. Tên `dev-<tên>` chỉ có ở backend: frontend chỉ biết endpoint bình thường (vd `POST /auth/login`), backend tự chọn bản. Mọi biến nằm trong `.env.dev` / `.env.prod` (mỗi máy đặt riêng, không lên git). Xem README, mục Biến môi trường.

### Nguyên tắc thiết kế

- **Máy chủ là nơi quyết định.** Giao diện ẩn hoặc hiện nút theo quyền, nhưng mọi quyền và mọi bước chuyển trạng thái đều phải được kiểm tra lại ở API.
- **Chuyển trạng thái đơn đi qua một chỗ duy nhất** (`forms/workflow.service.ts`).
- **Đơn lưu kèm bản chụp cấu trúc loại đơn lúc nộp.** Vì vậy sửa loại đơn sau này không làm hỏng các đơn cũ.
- **Mã đơn sinh ở máy chủ**, đánh số tăng dần theo từng tiền tố và từng năm, trong transaction.
- **CCCD là dữ liệu nhạy cảm**: mặc định trả về dạng che, chỉ trả số đầy đủ khi người dùng có quyền và yêu cầu.

---

## Cây thư mục dự kiến

```
Cổng xử lí đơn/
├── .claude/CLAUDE.md             # tệp này
├── artifact/                     # chỗ để bản mẫu, ý tưởng mới khi cần (hiện trống)
├── docs/business-rules.md        # mô tả nghiệp vụ bằng lời
│
├── web/                          # ===== FRONTEND (React + Vite) =====
│   ├── index.html · vite.config.ts
│   ├── public/assets/logo.png
│   └── src/
│       ├── main.tsx
│       ├── app/                  # router, providers (Query, Auth), layout khung (thanh menu, drawer)
│       ├── pages/                # mỗi trang một thư mục:
│       │                         #   login · onboarding · profile · form (nộp / chi tiết / xử lí)
│       │                         #   forms (Quản lí đơn) · form-types · form-editor · accounts
│       │                         #   settings (Cấu hình: thẻ dẫn tới appearance · email-settings · data-sources · backups · holidays)
│       ├── features/             # logic dùng lại giữa các trang:
│       │                         #   auth (useAuth, useCan) · form-renderer
│       │                         #   file-preview · export · transfer · receive (nút Tiếp nhận) · submit-link (hộp Link nộp đơn)
│       ├── components/           # UI chung: DataTable, Sort/FilterPopover, Modal, MoreMenu (nút ⋯), Toast, StatusPill, Avatar, Switch, CloseIcon, SelectPlaceholder…
│       ├── api/                  # client gọi API, các hook TanStack Query
│       ├── lib/                  # định dạng ngày giờ, SĐT, che CCCD…
│       └── styles/               # tokens.css (biến màu, cỡ chữ), global.css
│
├── api/                          # ===== BACKEND (NestJS) =====
│   ├── prisma/                   # schema/ (mỗi tệp một phần) · migrations/ · seed.ts
│   │                             #   bảng: User, StudentInfo, FormType, Form, FileObject, ExportTemplate
│   ├── src/
│   │   ├── main.ts · app.module.ts
│   │   ├── common/               # PrismaService, guard quyền (@RequirePerm), lọc lỗi, phân trang
│   │   ├── auth/                 # Google OAuth, phiên đăng nhập, kiểm tra tên miền
│   │   ├── users/                # hồ sơ cá nhân, Quản lí tài khoản, phân vai trò
│   │   ├── student-directory/    # đọc thông tin sinh viên từ database trường (SQL Server), school-database/: cấu trúc bảng
│   │   ├── form-types/           # CRUD loại đơn, mở / đóng, kiểm tra cấu trúc
│   │   ├── forms/                # nộp, sửa, tìm kiếm, lọc + workflow.service.ts (tiếp nhận, bổ sung, duyệt, từ chối, chuyển giao)
│   │   ├── files/                # tải lên / tải về tệp minh chứng
│   │   ├── exports/              # mẫu Word, docxtemplater, đổi sang PDF
│   │   ├── email/                # cấu hình email, thư tự động, thư nhắc hạn (kiểm mỗi 10 phút)
│   │   ├── holidays/             # ngày nghỉ, để tính hạn xử lí
│   │   ├── label-suggestions/    # gợi ý nhãn câu hỏi lúc soạn loại đơn (gom nhóm nhãn đã lưu, tìm gần giống bằng pg_trgm)
│   │   └── stats/                # số liệu theo trạng thái, theo loại đơn
│   └── test/                     # e2e (Supertest)
│
├── shared/                       # ===== DÙNG CHUNG FE + BE =====
│   └── src/
│       ├── api-contract/         # SCHEMA CHÍNH, mỗi nhóm một file (auth.ts, form.ts, forms.ts…): endpoint + schema request/response + câu thông báo (FE, BE cùng theo)
│       ├── aux-schema/           # SCHEMA PHỤ dựng nên schema chính: ví dụ, vai trò, trạng thái, câu hỏi, các phần, câu trả lời
│       ├── business-rules/       # LUẬT NGHIỆP VỤ: ví dụ, ROLES + can(), trạng thái nào sửa / tiếp nhận / chuyển giao / ra quyết định được
│       └── validators/           # KIỂM TRA DỮ LIỆU: ví dụ, CCCD, SĐT, email trường, câu trả lời của lá đơn
│
├── docker-compose.dev.yml · docker-compose.prod.yml
├── .env.dev.example · .env.prod.example
├── package.json                  # script chung: dev, build, test, lint
├── pnpm-workspace.yaml           # packages: web, api, shared
└── tsconfig.base.json
```

## Lệnh thường dùng

```bash
pnpm install
# dev bằng container: postgres + api + web, bật / restart api là seed lại
pnpm dev:up                             # = docker compose -f docker-compose.dev.yml --env-file .env.dev up -d --build
pnpm dev:reset                          # restart api + web, về dữ liệu mẫu · dev:logs · dev:test · dev:down · dev:wipe (down -v, xóa volume) · prod:up · prod:logs · prod:down · prod:wipe (xóa volume, chỉ thử trên máy mình)

# hoặc chạy thẳng trên máy
pnpm dev:up postgres
pnpm --filter api prisma migrate dev    # tạo bảng
pnpm --filter api prisma db seed        # dữ liệu mẫu
pnpm --filter api dev                   # chạy backend (cổng 3000), mở terminal riêng
pnpm --filter web dev                   # chạy web (https://localhost:5173), mở terminal riêng

# kiểm thử (gốc repo không có script chung, chạy theo từng gói)
pnpm --filter shared test
pnpm --filter api test
pnpm --filter web test
```

## Quy ước

- Giao diện, thông báo, comment viết **tiếng Việt có dấu**. Tên biến, hàm, tệp viết **tiếng Anh**.
  Mã trạng thái viết tắt tiếng Việt: `nop`, `xet`, `bs`, `bsg`, `duyet`, `tc`.
- Viết "xử lí" (không viết "xử lý").
- **Đặt tên biến, tham số, hàm cho có nghĩa, đọc là hiểu** nó chứa gì hoặc làm gì, không phải đoán.
  Tránh tên chung chung như `values`, `value`, `data`, `item`, `result`, `update`, `temp`.
  Vd: `values` → `profileInput` (dữ liệu người dùng nhập ở form hồ sơ), `update` → `updateProfile` (lệnh lưu hồ sơ).
  Chỉ riêng biến đếm vòng lặp ngắn (`i`) hoặc tham số của hàm một dòng quá rõ nghĩa mới được viết tắt.
- **Comment cho hàm**: mỗi hàm có comment ngắn gọn, đủ ý, ghi rõ **mục đích**, **đầu vào**, **đầu ra**.
  Trong thân hàm, gom các dòng code liên quan thành nhóm; mỗi nhóm có một dòng comment ở trên, các nhóm cách nhau 1 dòng trống.
- Khi nghiệp vụ thay đổi: cập nhật `shared/` trước, sau đó sửa backend và frontend, rồi sửa `docs/business-rules.md`.
- Code chỉ dùng để thử khi phát triển (đăng nhập theo vai trò, đổi vai trò…) bọc trong `JUST FOR DEMO: START · <làm gì, bản thật thay bằng gì>` … `JUST FOR DEMO: END`
  (comment `/* */`, trong JSX `{/* */}`). Tìm tất cả: `grep -rn "JUST FOR DEMO" web/src`.
- Việc còn treo: xác nhận tên miền email thật của sinh viên và cán bộ.


## Thực nghiệm

Mọi thực nghiệm (so model, so cách làm, đo chất lượng) để trong `experiments/`, theo đúng khuôn:

```
experiments/
├── README.md              mục lục: mỗi thực nghiệm một dòng (so gì, kết luận ngắn), mỗi bộ mẫu một dòng
├── samples/<bộ mẫu>/      có thể nhiều bộ; README (mẫu gì, lấy ở đâu) + tệp mẫu
└── <thực nghiệm>/
    ├── README.md          3 mục: Làm gì · So sánh gì · Kết quả (thêm Chạy lại, Chi tiết nếu cần)
    ├── code, Dockerfile
    └── out/               kết quả chạy (chữ ra, JSON…)
```

- Mẫu thử và `out/` có dữ liệu cá nhân: **không lên git** (`.gitignore`: `experiments/samples/*/*` trừ README, `experiments/*/out/`). Chỉ README và code lên git.
- Tên thư mục, tệp tiếng Anh. Thực nghiệm mới: tạo thư mục theo khuôn, thêm dòng vào `experiments/README.md`.
- Chạy model AI qua dịch vụ của ai-service hoặc container có `--memory`, không cài vào máy.
