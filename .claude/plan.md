# Kế hoạch

Các giai đoạn, việc đã xong (✓) đã bỏ khỏi đây; chi tiết xem git log và code.

## Minh chứng đi theo câu trả lời (đang làm)

Hiện nay key chỉ khai được ở câu Tải tệp, tách khỏi câu trả lời. Danh sách do người nộp tự thêm dòng (vd các môn xin miễn) thì người soạn không thể khai key trước.
Cách mới: câu hỏi nào cũng bật được minh chứng, key tự sinh theo câu trả lời. Phần trích dẫn đang có (đo chất lượng, trình xem, VietOCR) dùng lại; luật hiện hành ở `docs/business-rules.md`, mục Đoạn trích minh chứng.

```
Soạn loại đơn                    Nộp đơn                                    Xử lí đơn
Câu hỏi bất kì                   Trả lời câu hỏi                            Cạnh từng câu, từng ô:
 ☑ Cần minh chứng                 ─▶ tải tệp ngay dưới câu đó                Khớp / Lệch / Cần xem lại…
    ☑ Cần khớp với câu trả lời    ─▶ (có key) kéo khung cho từng mục trích   bấm vào thì mở đúng chỗ trích
```

**Mục đích**: duyệt nhanh khi có hàng ngàn hồ sơ. Chỗ Khớp thì cán bộ bỏ qua, chỉ coi chỗ Lệch, Cần xem lại, Không đọc được, thiếu minh chứng. Vì vậy so khớp phải chặt: **không chắc thì không được báo Khớp**.
Khớp chỉ nói câu trả lời giống giấy đã nộp, không nói giấy là thật.

### Luật

- **Mọi loại câu hỏi dùng chung một bộ tùy chọn**, người soạn tự quyết, không loại nào có luật riêng (trừ câu Tải tệp, Khối thông báo: không có câu trả lời để kèm minh chứng):

  | Tùy chọn | Người nộp | Máy |
  |---|---|---|
  | Không bật | chỉ trả lời | |
  | Cần minh chứng, không key | tải tệp | không đo, không so; cán bộ tự xem tệp |
  | Cần minh chứng, có key | tải tệp và trích | đo chất lượng (mục Lọc ảnh lúc tải lên theo cách chụp), so với câu trả lời |

- **Đã tick Cần minh chứng là bắt buộc nộp**, không có công tắc riêng: đã trả lời mà chưa có tệp thì không gửi được đơn. Câu không bắt buộc trả lời mà người nộp bỏ trống thì không đòi minh chứng.
- **Đã nộp tệp ở câu có key thì phải trích đủ mọi key**, như luật hiện nay của câu Tải tệp.
- **Key** do máy sinh, không lấy giá trị người dùng nhập làm key:

  | Loại câu | Key | Giá trị để so |
  |---|---|---|
  | Câu có một câu trả lời | `<câu>` | câu trả lời |
  | Chọn nhiều | `<câu>_1`, `<câu>_2`… | lựa chọn đã tick |
  | Bảng nhiều dòng | `<câu>_<cột>_1`, `<câu>_<cột>_2`… | chữ trong ô; chỉ cột được người soạn tick |

- **Không có kiểu so**: key nào cũng so như nhau, không phân biệt câu hỏi, cột là chữ, số hay ngày (mục So khớp, bước 2).
- **Xóa dòng của bảng, bỏ tick lựa chọn là xóa luôn đoạn trích của nó**; các dòng còn lại giữ đúng đoạn trích của mình, key đánh số lại theo dòng.
- **Sửa câu trả lời** thì đoạn trích giữ nguyên, chỉ so lại.
- **Gom key** (người soạn gom, vd `Môn học + Điểm`, `Họ tên + Số quyết định`): các key gom chung là **một mục trích, một khung phải chứa đủ**, để không trích tên môn này với điểm môn khác. Key không gom thì mỗi key một mục trích, ở tệp khác cũng được. Một key chỉ thuộc một nhóm, key nào cũng gom được với key nào. Người nộp không phải chọn khung dùng cho key nào.
  Khung có key của câu trả lời thì trích ở mỗi dòng của bảng, mỗi lựa chọn đã tick (gom Họ tên với Điểm thì dòng nào cũng phải khoanh dính họ tên); khung chỉ có key thêm thì trích một lần cho cả câu.
  Không dùng khoảng cách giữa hai khung: trong bảng điểm, hai dòng sát nhau hơn hai cột nên không bắt được ghép nhầm dòng.
- **Giá trị đem so với chữ máy đọc**:

  | Key | So với |
  |---|---|
  | Câu trả lời, cột của bảng | câu trả lời đã nhập, lúc trích không ghi gì thêm |
  | Họ tên, MSSV | hồ sơ của đơn |
  | Key tự đặt, key của câu Tải tệp | chữ máy điền sẵn, người nộp sửa nếu sai |

- **So khớp**: một luật cho mọi key, không có luật riêng cho key nào, loại câu nào.

  | Trong khung | Kết quả |
  |---|---|
  | Không đọc ra chữ nào | Không đọc được |
  | Không thấy nhãn của key, giá trị có ở đâu đó trong khung | Cần xem lại |
  | Không thấy cả nhãn lẫn giá trị (khoanh thiếu) | Chưa thấy trong khung |
  | Thấy nhãn, giá trị giống | Khớp |
  | Thấy nhãn, giá trị khác | Lệch |
  | Nhãn chỉ trúng một phần (thừa mảnh), giá trị khác | Cần xem lại |
  | Key có nhãn `#tiêu đề` (nhãn có sẵn, 01/01/2027), tiêu đề khác nhưng giá trị có trong khung | Cần xem lại |
  | Môn và điểm đều đúng nhưng khác hàng | Cần xem lại |

  Chi tiết ba bước ở dưới. Hai loại nhãn, không gọi "nhãn" trống:
  - **Nhãn minh chứng**: chữ in trên giấy, máy tự tìm (mục Nhãn minh chứng bên dưới). Vd `ĐIỂM THI`.
  - **Nhãn câu hỏi**: mỗi câu, mỗi cột có key có **một list**, app điền sẵn tên câu hỏi / tên cột, người soạn thêm, xóa tùy ý. Vd cột Điểm: `Điểm`, `Điểm thi`, `Mark`.

  1. **Ghép nhãn**: nhãn minh chứng trùng **một** nhãn trong list là ghép được. Trùng là giống nhau cả nhãn sau khi chuẩn hóa hai bên: chữ thường, bỏ dấu tiếng Việt, bỏ dấu câu, bỏ khoảng trắng thừa. Không tính chứa một phần (`Điểm rèn luyện` không trùng `Điểm`), không đoán gần giống.
     Chỉ xét các box **trong khung**. Box trong bảng và ngoài bảng so khác nhau:

     | Box | Cách so |
     |---|---|
     | Ngoài bảng | So từng nhãn riêng (bên trái, bên trên), không ghép; trùng một nhãn là đủ, coi như thừa 0 mảnh |
     | Trong bảng | **BFS**: các **mảnh** tên cột để rời, tới lúc so mới ghép |

     BFS cho box trong bảng:
     1. **Ghép mảnh**: mỗi box một cây, thử từng mảnh và mọi cách ghép các mảnh theo thứ tự đọc. Không cách nào trùng nhãn câu hỏi thì bỏ box đó.
     2. **Đếm mảnh thừa**: mảnh không nằm trong cách ghép nào trùng nhãn câu hỏi là mảnh thừa. Nhiều box cùng trùng thì lấy box thừa ít nhất; bằng nhau thì lấy hết.

     Vd list có `Điểm`, `Đ.10`: box `8.2` (`Điểm` + `Đ.10`) thừa 0, box `3.0` (`Điểm` + `Đ.4`) thừa 1 (`Đ.4`) → lấy `8.2`.
     Chạy lần lượt từng box, chỉ so chữ trong bộ nhớ, không gọi máy đọc. Các box cùng tên cột chỉ tính một lần. Tên cột trên 10 mảnh (thường do đọc hỏng header) thì chỉ thử từng mảnh, vì số cách ghép gấp đôi theo mỗi mảnh.

     **Vì sao chọn vậy** (số đo: `experiments/evidence-labels/README.md`, Kết quả 3 tới 5):
     - *Trong bảng phải ghép*: tên cột hay xuống hàng, header gộp nhiều tầng, nên một tên bị cắt thành nhiều mảnh.
     - *Ghép lúc so, không nối sẵn lúc gắn nhãn*: nối sẵn thì dính luôn chữ rác, tên cột bên cạnh, không trùng được nữa. Đổi sang ghép lúc so: gõ đúng điểm ra Khớp từ 70% lên 81%, tên môn 74% lên 80%.
     - *Đếm mảnh thừa*: để biết lấy box nào khi nhiều box cùng trùng. Vd ở trên, cả `8.2` và `3.0` đều có mảnh `Điểm`; không đếm thì lấy cả hai, người nộp gõ nhầm `3.0` (điểm hệ 4) vẫn ra Khớp. Đếm thì chỉ lấy `8.2`, gõ `3.0` ra Lệch. Đo: cứ 100 lần gõ nhầm số cột bên cạnh, báo Khớp sai từ 23 lần còn 10; còn lại chủ yếu do hai cột in cùng tên, hoặc tên cột đúng không có trong list.
     - *Thừa từ 1 mảnh mà khác giá trị thì Cần xem lại*: chưa chắc đúng cột, báo Lệch thì oan người gõ đúng (78 dòng còn 4 trên 2877). Đổi lại, gõ sai điểm ra Lệch từ 70% còn 58%, phần giảm thành Cần xem lại.
     - *Ngoài bảng không ghép*: `Họ tên`, `MSSV` ngắn, nằm gọn một dòng; bên trái và bên trên là hai chữ không liên quan, ghép không ra tên nào. Đã thử BFS cho cả ngoài bảng: gõ đúng ra Khớp không tăng (họ tên 94%, mã số 92%, ngày sinh 95%), mà gõ sai ra Lệch tụt còn 55%, 61%, 48%, vì chữ bên trên (vd `BẢNG ĐIỂM`) bị tính là mảnh thừa.
  2. **So giá trị** với các box trong khung:

     | Trong khung | Kết quả |
     |---|---|
     | Box được lấy có đúng giá trị | Khớp |
     | Không đúng giá trị, box thừa 0 mảnh | Lệch |
     | Không đúng giá trị, box thừa từ 1 mảnh (chưa chắc đúng cột) | Cần xem lại |
     | Không box nào ghép được nhãn, giá trị có trong khung | Cần xem lại |
     | Không box nào ghép được nhãn, giá trị cũng không có | Chưa thấy trong khung |

     **Thế nào là giống** (chốt 29/12/2026):
     - Giống nguyên cả ô sau khi chuẩn hóa hai bên như nhãn: không xét hoa thường, dấu tiếng Việt, dấu câu, khoảng trắng thừa. Không tính chứa một phần.
     - Cả hai bên đều là **một con số**, không kèm chữ: so theo số, dấu phẩy như dấu chấm, bỏ số 0 thừa ở cuối phần thập phân. Số 0 ở đầu giữ nguyên, để CCCD `079` không thành `79`.
     - Cả hai bên đều là **một ngày**: so theo ngày.

     | Giấy | So với | Kết quả |
     |---|---|---|
     | `TRIẾT HỌC` | Triết học | Khớp |
     | `Triết học Mác` | Triết học | Lệch |
     | `7.0` | 7 | Khớp |
     | `8,40` | 8.4 | Khớp |
     | `6/5/1993` | 06/05/1993 | Khớp |
     | `84` | 8.4 | Lệch |
     | `2.500` | 2500 | Lệch |
     | `3.2/4` | 3.2 | Lệch |
     | `3 TC` | 3 | Lệch |
     | `079` | 79 | Lệch |
     | `O7,5` | 7.5 | Lệch, không tự sửa chữ O thành số 0 |

     **Chữ xuống dòng** (01/01/2027): một ô trên giấy xuống dòng thì máy đọc thành nhiều box. Không box nào đủ giá trị thì ghép các box liền nhau (tối đa 6) rồi so lại. Chỉ ghép khi: cùng bảng, cùng tên cột, nằm kề nhau, không có đường kẻ ở giữa, và ghép lại ra **đúng nguyên** giá trị cần so. Số, ngày thì không ghép. Số đo: `experiments/photo-quality/README.md`, mục 17.

  3. **Cùng hàng**, chỉ với các cột của bảng gom chung khung (key thêm như họ tên nằm ngoài bảng nên không xét): các giá trị phải nằm **cùng một hàng** chữ máy đọc; khác hàng thì Cần xem lại (có thể ghép nhầm dòng). Tên ghép từ nhiều box thì tính mọi hàng nó trải qua.

  Ghép nhãn chặn lấy nhầm cột (số tín chỉ thành điểm), cùng hàng chặn lấy nhầm dòng (điểm môn khác).
  Vd khung trùm hai dòng `Triết học ___ 3 ___ 8.4` và `Tin học ___ 2 ___ 7.0`: gõ Tin học, 7.0 → Khớp · gõ Tin học, 9.5 → Lệch ở Điểm · gõ Tin học, 8.4 → Cần xem lại. Khoanh Môn học và Tín chỉ `3`, gõ điểm `3` → Cần xem lại; gõ điểm `8.4` → Chưa thấy trong khung.
  Còn chỗ Lệch, Chưa thấy trong khung, Không đọc được thì không gửi được đơn (chốt 01/01/2027), phải sửa, trích lại hoặc tải tệp khác, không có ngoại lệ; Cần xem lại vẫn gửi được.
- **Người nộp thấy kết quả y như cán bộ** (Khớp / Lệch / Cần xem lại / Chưa thấy trong khung / Không đọc được / Không có minh chứng), ở mọi lúc: nộp, sửa đơn, đơn đã khóa. Chỉ hiện nhãn, không kèm câu giải thích. Câu Tải tệp cũng vậy.
- **Kết quả cả đơn** lấy chỗ xấu nhất trong đơn, tính cả câu Tải tệp có key, để cán bộ biết nên xem đơn nào trước; không dùng để tự duyệt:

  | Trong đơn có | Kết quả cả đơn |
  |---|---|
  | Ít nhất một chỗ Lệch | Lệch |
  | Không Lệch, có chỗ Cần xem lại, Không đọc được hoặc Không có minh chứng | Cần xem lại |
  | Tất cả đều Khớp | Khớp |
  | Không câu nào cần so | không hiện |

- **Key thêm**, câu nào cần khớp cũng thêm được, nằm chung một danh sách với key của câu trả lời: **Họ tên**, **MSSV**, **key tự đặt** (vd `Số quyết định`). Trích **một lần, ở tệp nào cũng được** (bảng điểm chụp thành nhiều ảnh thì trang sau không in tên); trang của người khác kẹp vào mà không có tên thì máy không biết, cán bộ tự nhìn.
  Họ tên, MSSV: máy so với hồ sơ của đơn, người nộp không gõ. Ghép nhãn rồi so giá trị như mọi câu; mỗi định danh có list nhãn riêng, app điền sẵn (Họ tên: `Họ tên`, `Họ và tên` · MSSV: `MSSV`, `Mã số sinh viên`, `Mã sinh viên`), người soạn thêm, xóa được. Đơn không dùng thông tin sinh viên thì không có MSSV để so: Cần xem lại.
  Key tự đặt: người soạn đặt tên và list nhãn (vd `Số quyết định`, `Số QĐ`). Máy tìm nhãn, điền sẵn giá trị đọc được, người nộp sửa nếu sai, rồi so như mọi key. Ô nhãn chỉ ghi nhãn, không ghi giá trị: `Bảng điểm` ở đầu tờ giấy là giá trị, không có nhãn đi kèm, nên ra Cần xem lại.
  Câu nào cũng tick, bỏ tick được từng key, cần ít nhất một key.
  MSSV trên giấy của trường khác không phải MSSV của trường mình: loại đơn đó chỉ bật Họ tên.
- **Tệp**: mỗi câu có chỗ tải riêng, tải được nhiều tệp, tệp của câu nào chỉ dùng cho câu đó. Đuôi tệp, dung lượng tối đa do người soạn đặt như câu Tải tệp.
- **Câu Tải tệp** không phải minh chứng, chỉ để trích thông tin trên giấy tờ nộp kèm mà đơn không hỏi. Danh sách key, + Thêm key, + Gom key, list nhãn câu hỏi, cách so khớp đều như các câu khác. Chỉ khác:

  | | Câu khác có minh chứng | Câu Tải tệp |
  |---|---|---|
  | Key có sẵn | key của câu trả lời, Họ tên, MSSV | không gợi ý gì, danh sách trống |
  | Lúc trích | người nộp chỉ kéo khung; riêng key tự đặt thì như câu Tải tệp | máy điền sẵn giá trị, người nộp sửa nếu sai |

  Key tự đặt là **một loại duy nhất** cho mọi câu, chung code và chữ hiện (`addedKeySlot`, `EvidenceKeysEditor`). Gợi ý nhãn câu hỏi (mục Để sau) gắn vào ô nhãn dùng chung `EvidenceLabelsInput`, có ở mọi câu cùng lúc.

### Nhãn minh chứng

Để biết giá trị trong khung là gì (điểm hay số tiết), mỗi box chữ trong khung người nộp kéo được gắn **nhãn minh chứng** lấy từ chính tờ giấy. Phần này chỉ xét tờ giấy; ghép với nhãn câu hỏi ở mục So khớp. Code: `api/src/ocr/labels/`; đã thử trên 42 ảnh thật: `experiments/evidence-labels/README.md`.

**Đã thay (01/01/2027)**: lưới bản 12 alpha, tìm header theo bố cục hàng, bảng không kẻ dọc, nối bảng bị cắt, ô không phải giá trị thì không mang nhãn. Luật hiện hành ở `docs/business-rules.md`, mục Nhãn minh chứng; số đo ở `experiments/photo-quality/README.md`, mục 9 tới 13. Các câu dưới đây nói hàng trên cùng luôn là header, giữ lưới bản 9, bảng không kẻ nằm ngoài bảng là của bản đầu.

**Lúc tải tệp lên, chạy một lượt từ đầu tới cuối cho mỗi trang**: làm sạch → tách ô → VietOCR đọc cả trang → phân vùng, header, nhãn minh chứng → tính metric từ chính kết quả đó.

- **Bỏ hẳn Tesseract**: ba metric (độ tự tin, từ đúng cấu tạo, độ phủ chữ) tính từ kết quả VietOCR. Ngưỡng nay là **60 / 65 / 65** cộng các mục đo cách chụp (mục Lọc ảnh lúc tải lên theo cách chụp); trước đó là 79 / 80 / 85 (đo bằng VietOCR trên 546 ảnh: nhận 417; `experiments/vietocr/README.md`, Kết quả 3j).
- **Xóa ảnh sạch ngay khi chạy xong**, chỉ giữ kết quả (khung ô, chữ, nhãn minh chứng, metric) theo tệp. Kết quả là tạm như tệp tạm: gửi đơn thì thành chính thức, không gửi thì xóa theo quy tắc hiện nay của tệp tạm.
- **Kéo khung** (lúc nộp, lúc sửa đơn) chỉ tra kết quả đã lưu, không đọc lại. Chạy xong mới cho trích.

1. **Đọc chữ cả trang** một lượt (box + chữ).
2. **Phân vùng** từ grid mask (hiện mask chỉ đánh dấu đường kẻ, chưa biết đâu là bảng): gom các đường kẻ chạm nhau thành cụm; cụm từ 2 hàng × 2 cột trở lên thì hình chữ nhật bao quanh là một **vùng bảng**, một trang có thể có nhiều. Còn lại là **vùng ngoài bảng** (kể cả khung viền, ô dán ảnh, bảng không kẻ đường).
   Giữ lưới bản 9, không tự nối đường kẻ bị sót.
3. **Tìm header** của từng vùng bảng:
   - Lấy các ô chạm mép trên bảng, header kéo xuống tới đáy ô cao nhất trong đó (ô gộp dọc, vd `STT`, `MÔN HỌC`).
   - Ô ở đáy header mà ngay dưới có từ 2 ô trở lên là ô gộp ngang (vd `ĐIỂM` trên `LT`, `TH`): lấy thêm hàng dưới, lặp tới khi hết.
   - Không đoán bảng có header hay không: hàng trên cùng luôn được coi là header.

**Khi người nộp kéo khung**: lấy các box nằm trong khung (hơn nửa box nằm trong thì tính; box dài hơn khung thì bề ngang tính theo khung), mỗi box một nhãn riêng.

| Box ở đâu | Nhãn |
|---|---|
| Trong bảng, dưới header | Từ box dóng thẳng lên theo bề ngang cột của nó, lấy chữ nằm trong header. Mỗi mảnh chữ là một nhãn riêng, xếp theo thứ tự đọc, không nối sẵn; header nhiều tầng thì lấy đủ từ trên xuống: `ĐIỂM`, `LT`. Bỏ ô tên bảng gộp hết các cột |
| Trong bảng, ngay trong header | Không có nhãn. Nếu lấy chính chữ của nó thì khoanh dính header, ô `Điểm` thừa 0 mảnh giành chỗ của ô điểm: gõ đúng vẫn ra Lệch (đo: 29% số dòng, bỏ nhãn thì hết) |
| Ngoài bảng, box có `:` và **hai bên đều có chữ** | Cắt ở dấu `:` đầu tiên: trước là nhãn, sau là giá trị (`Họ tên: Nguyễn Văn A`) |
| Ngoài bảng, còn lại (không có `:`, hoặc `:` thiếu chữ một bên như `Họ tên:`, `: 6.68`) | Cả box là giá trị. Nhãn lấy **cả hai** hướng: box gần nhất bên trái cùng dòng, và box gần nhất bên trên thẳng cột. Không có box nào ở gần thì để trống |

- **Box nào trong khung cũng là một giá trị**, trừ box header của bảng (không có nhãn nên không được chọn để so): máy không đoán box nào là nhãn. Nhãn tìm như nhau dù nằm trong hay ngoài khung.
- Chỉ xét dấu `:`, không xét dấu khác, không có ngoại lệ (giờ `08:30` bị cắt thì chấp nhận). Dấu `:` thừa ở đầu, cuối box thì bỏ qua lúc so.
- Người nộp vẫn thấy đủ chữ trong khung như hiện nay (các box cách nhau bằng `___`); tách nhãn, giá trị chỉ chạy ngầm.
- Dóng lên theo **vị trí chữ**, không đòi ô header phải kín: ô `Môn học` hở cạnh trên vẫn lấy được. Không ra khỏi vùng bảng.
- Bảng không có header (vd trang 2 của bảng điểm): kéo từ hàng 2 thì nhãn là chữ ở hàng 1, không đúng nghĩa nhưng không trùng tên nào cần tìm, nên coi như không có nhãn.
- Ngoài bảng lấy cả hai hướng vì bảng không kẻ đường cũng nằm ở vùng này: `Listening  Reading` ở trên, `6.5  7.0` ở dưới thì bên trái `7.0` là `6.5`, nhãn đúng `Reading` ở bên trên. Bên trên cách không quá khoảng 2 dòng chữ (ước lượng, chỉnh khi thử). Bảng không kẻ nhiều dòng thì không dóng tới header được: chấp nhận ở bản đầu.
- **Không chắc thì không đoán**, báo Cần xem lại: cột mất đường kẻ dọc nên không biết rộng tới đâu, box đè lên hai cột, header mất hết đường kẻ, bảng vỡ thành hai cụm.

Không cần xử lí thêm: một nhãn minh chứng dính vào nhiều box (vd `Xếp loại` là nhãn của box bên phải và của box ngay dưới), chỉ cần một box mang nhãn đó đúng · ảnh chụp ngược, đã xoay ở bước trước khi đọc.

### Giao diện lúc nộp

```
Các học phần xin miễn *
 STT  Môn học      TC   Điểm
  1   Triết học     3    8.4
  2   Tin học       2    7.0
 [+ Thêm học phần]
 ┌ Minh chứng * ───────────────────────────────────┐
 │ [ Kéo thả hoặc bấm để chọn tệp ]                │
 │ PDF bang-diem.pdf                            ✕  │
 │ ✔ Họ tên                                  [Sửa] │
 │   Hồ sơ      Nguyễn Văn An                      │
 │   Máy đọc    Nguyễn Văn An  (Khớp)              │
 │ ─────────────────────────────────────────────── │
 │ ✔ Dòng 1                                  [Sửa] │
 │   Môn học                                       │
 │   Nhập tay   Triết học                          │
 │   Máy đọc    Triết học  (Khớp)                  │
 │   Điểm                                          │
 │   Nhập tay   8.4                                │
 │   Máy đọc    (Cần xem lại)                      │
 │   Chưa xác định   3 · 8.4                       │
 │ ─────────────────────────────────────────────── │
 │ ✗ Dòng 2                                 [Trích]│
 └─────────────────────────────────────────────────┘
```

- Lúc nộp, sửa, xem đơn, trong trình xem tệp, câu Tải tệp: chung một cách hiện (`CiteParts`).
- **Chưa xác định**: chỉ hiện khi còn key chưa tìm ra giá trị, gom các chữ dư trong khung để người xem tự tìm. Tìm ra đủ các key thì bỏ chữ dư (vd số tín chỉ nằm giữa môn và điểm).
- Trình xem không còn ô xám Máy đọc được, vì chữ đó đã hiện ở dòng Máy đọc.
- Không hiện tên tệp, số trang ở từng mục: bấm vào mục là trình xem mở đúng tệp, đúng chỗ.

### Sửa Nhập tay ngay trong trình xem

```
Tên người học
  Nhập tay   [ Phạm Gia Hân      ]
  Máy đọc    Phạm Gia Hân   (Khớp)
Ngày sinh
  Nhập tay   [ 07/05/2003        ]
  Máy đọc    06/05/2003     (Lệch)
               [Xoá đoạn trích] [Bỏ] [Lưu]
```

- Bấm vào mục nào thì dòng **Nhập tay** của mục đó thành ô điền, bỏ các ô rời bên dưới.
- Key của câu trả lời: ô cùng loại với câu đó. Trả lời ngắn: ô chữ · Số: ô số · Ngày: ô ngày · Chọn một, Danh sách chọn, Chọn nhiều: ô chọn (Chọn nhiều: mỗi lựa chọn đã tick một ô, lựa chọn đã tick thì không chọn trùng) · Đoạn văn: ô kiểu Notion · Bảng: theo loại của cột.
- Key tự đặt, câu Tải tệp: ô chữ thường, máy điền sẵn, người nộp sửa.
- Họ tên, MSSV: lấy từ hồ sơ, chỉ là chữ, không sửa.
- **Lưu**: câu trả lời bên ngoài đổi theo. **Bỏ**: về như cũ. Mục đã trích thì sửa chữ rồi Lưu được luôn, không phải trích lại.
- Cán bộ xem đơn: chỉ là chữ.
- Luật so giữ nguyên.

### Dữ liệu

- Câu hỏi thêm `evidence` (có key, key của câu trả lời, key thêm, đuôi tệp, dung lượng); cột của bảng thêm key của cột. Mọi key cùng một khuôn: list nhãn, số nhóm (cùng số là chung một khung). Loại đơn cũ không có thì coi như không bật.
- Lá đơn thêm `evidence`: id câu hỏi → các tệp kèm đoạn trích, **tách khỏi `answers`**. Câu trả lời giữ nguyên hình dạng, nên xuất Word / Excel, thống kê, giới hạn lựa chọn không phải sửa. Cần một migration thêm cột, đơn cũ mặc định trống.
- Mỗi mục trích (một ô, hoặc một nhóm ô cùng dòng) lưu một đoạn trích kèm các key của nó, và chữ người nộp ghi của key tự đặt.
- Mọi chỗ gom tệp của đơn (lưu, xóa, quyền xem) phải tính cả tệp minh chứng.

### Các bước

Mỗi bước xong thì báo cậu xem, cậu cho phép mới commit, rồi mới làm bước sau.

| # | Bước | Gồm | |
|---|---|---|---|
| 1 | Luật dùng chung | `shared`: schema `evidence` ở câu hỏi, cột, lá đơn · hàm sinh key (kèm nhãn, kiểu, giá trị) · bỏ / đánh số lại đoạn trích khi xóa dòng, bỏ tick · nhóm cột · so khớp ba bước (ghép nhãn, so giá trị, cùng hàng) · định danh · kiểm đủ minh chứng, đủ key lúc gửi · dữ liệu mẫu: đơn Xét miễn học phần chuyển key từ câu Tải tệp sang bảng môn · test | ✓ |
| 2 | Sửa độ tự tin trong ai-service | repo `ai-service`, Cổng xử lí đơn không phải sửa gì; gồm những gì xem **Chi tiết bước 2** ngay dưới bảng | ✓ |
| 3 | Đọc cả trang lúc tải lên | `api/src/ocr`: tải tệp thì VietOCR đọc cả trang một lượt, lưu kết quả theo tệp, xóa ảnh sạch ngay · kéo khung chỉ tra kết quả đã lưu · test | ✓ |
| 4 | Bỏ Tesseract | ba số đo tính từ kết quả VietOCR, ngưỡng thành 79 / 80 / 85 · xóa Tesseract (code, Dockerfile, tài liệu) · test | ✓ |
| 5 | Nhãn minh chứng | vùng bảng, header, nhãn của từng box: chuyển từ `experiments/evidence-labels/labels.ts`, chạy cùng lượt đọc lúc tải lên, lưu chung kết quả · kéo khung: ra chữ kèm nhãn · test | ✓ |
| 6 | Máy chủ | migration cột `evidence` · nộp, sửa đơn nhận, kiểm, đọc lại chữ máy cho minh chứng · lưu, xóa, tải tệp tính cả minh chứng · test | ✓ |
| 7 | Trình soạn loại đơn | bộ tùy chọn minh chứng dùng chung cho mọi loại câu · list nhãn câu hỏi · bảng: tick cột có key, gom nhóm cột đi đôi · chọn định danh (Họ tên, MSSV) | ✓ |
| 7b | So khớp bằng BFS | `label-cells.ts`: giữ từng mảnh tên cột, thôi nối chữ cùng ô header; ghi thêm box nằm trong hay ngoài bảng · `forms--evidence-match.ts`: trong bảng BFS, ngoài bảng so từng nhãn, đếm mảnh thừa; thừa từ 1 mảnh mà khác giá trị thì Cần xem lại · kết quả đọc đã lưu theo cách cũ (tệp thử trên máy dev) phải đọc lại · test · đo lại trên 30 ảnh chưa dùng. Số đo thử: `experiments/evidence-labels/README.md`, Kết quả 4 tới 6 | ✓ |
| 7c | Một danh sách key | trình soạn: gộp cột cần khớp và định danh thành một danh sách key cho mọi loại câu, thêm key tự đặt, Gom key thay Gom cột · key thêm chỉ trích một lần cho mỗi câu · test | ✓ |
| 7d | Câu Tải tệp dùng chung danh sách key | trình soạn: bỏ khối Thông tin cần xác minh riêng, dùng danh sách key chung (thêm key, gom key, nhiều nhãn); key nào cũng có ô tick và ô tên, tên có sẵn thì ô xám khóa, tên tự gõ thì ô trắng; bỏ tick key tự thêm thì giữ lại tên, nhãn · key gom chung một khung thì trích một lần, mỗi key một ô chữ máy điền sẵn · loại đơn cũ chưa có list nhãn thì lấy tên key làm nhãn · test · 390 / 360 / desktop | ✓ |
| 8 | Nộp đơn, sửa đơn | khối Minh chứng dưới câu trả lời, tách từ phần tệp + danh sách trích của câu Tải tệp để dùng chung · trình xem: ghi rõ mục đang trích gồm những gì · nhãn kết quả ngay lúc nộp, sửa đơn (cả câu Tải tệp) · lỗi thiếu minh chứng · nháp, Hoàn tác, tệp hết hạn · tab Xem trước của trình soạn · 390 / 360 / desktop | ✓ |
| 9 | Xem, xử lí đơn | câu có minh chứng: danh sách kết quả từng mục dưới câu trả lời, nút Xem mở đúng chỗ trích, y như câu Tải tệp đang có · nhãn kết quả cả đơn: cột **Kết quả khớp** ở mọi bảng đơn (lọc, sắp xếp được), dòng Kết quả khớp ở khung Thông tin đơn; máy chủ tính lúc trả đơn (`formMatchOf`), không lưu · 390 / 360 / desktop | ✓ |
| 9b | Một luật so cho mọi key | giao diện: gom Nhập tay / Máy đọc / Chưa xác định theo từng key · so giá trị theo mục **Thế nào là giống**, bỏ các luật cũ: chứa một phần, sót dấu chấm, dấu ngàn, ô nhiều số, sửa chữ O thành số 0 · key tự đặt: điền sẵn, người nộp sửa, lưu chữ đó, so như mọi key; bỏ luật chỉ cần có chữ trong khung · gửi đơn: key tự đặt chưa ghi chữ thì báo lỗi · sửa Nhập tay ngay trong trình xem (mục **Sửa Nhập tay ngay trong trình xem**) · test · 390 / 360 / desktop · làm xong chụp hình đủ từng loại cho cậu xem (danh sách ngay dưới bảng), cậu duyệt giao diện rồi mới commit | ✓ |
| 10 | Đo thử | 30 ảnh chưa dùng, Claude đọc giá trị thật trên ảnh rồi gõ đúng, gõ sai · gõ sai 410 lần: Khớp nhầm 3, đều là gõ điểm hệ 4 · gõ đúng 226 lần: Khớp 54%, Lệch oan 7,5%, còn lại cán bộ phải coi · số đo, nguyên nhân: `experiments/evidence-labels/README.md`, Kết quả 8 | ✓ |
| 11 | Tài liệu | `docs/business-rules.md` theo luật mới, sửa câu nói kết quả chỉ để người xử lí đơn xem, sửa câu nói đọc khung có lọc kí tự rác (VietOCR không lọc) · chú thích ở `api/src/ocr/frame/cells-in-frame.ts` đang trỏ tới mục đã xóa của tệp này | ✓ |

### Hình phải chụp ở bước 9b

| Loại | Key mẫu | So với |
|---|---|---|
| Nhập trước | Môn học + Điểm (bảng), một câu trả lời thường | câu trả lời |
| Hồ sơ | Họ tên, MSSV | hồ sơ của đơn |
| Nhập sau, câu có minh chứng | key tự đặt, vd Số quyết định | chữ người nộp nhập lúc trích |
| Nhập sau, câu Tải tệp | vd Số CCCD | chữ người nộp nhập lúc trích |

- Mỗi loại chụp ở ba chỗ: lúc nộp (danh sách dưới ô tệp), lúc đang trích trong trình xem, lúc cán bộ xem đơn.
- Có đủ các kết quả: Khớp, Lệch, Cần xem lại kèm Chưa xác định, Không đọc được, Chưa trích.
- Máy tính và điện thoại (390, 360).

### Chi tiết bước 2: sửa độ tự tin trong ai-service

**Lỗi**: đọc nhiều ô một lượt thì ô ngắn phải chờ ô dài, máy viết thêm kí tự thừa sau khi ô ngắn đã hết chữ, rồi tính luôn điểm của các kí tự thừa đó. Ô ngắn bị điểm thấp oan, dưới 0,5 thì bị lật 180° đọc lại: `63` thành `E9`.

**Cách mới (đã chốt)**: chỉ tính điểm các kí tự trước dấu hết chữ. Đã thử trên 546 ảnh (`experiments/vietocr/README.md`, Kết quả 3j):

| | Đang chạy | Cách mới |
|---|---|---|
| Độ tự tin / từ đúng cấu tạo / độ phủ chữ | 80,6 / 91,3 / 95,1 | 81,0 / 91,5 / 95,2 |
| Ảnh nhận ở 79 / 80 / 85 | 417 | 420 |

**Không đổi**: cách tách ô, cách đọc theo lô, mức 0,5 để lật đọc lại, API `/v1/split`, `/v1/read`, ngưỡng 79 / 80 / 85. Cổng xử lí đơn không phải sửa gì.

- **Lấy code**: đã clone `ai-service` về ngang hàng thư mục `ULAW PDTDH`, dịch vụ trên máy này chạy từ đó · tạo nhánh `do-tu-tin-vietocr`
- **Sửa**: tệp mới `services/vietocr/app/decode.py`: hàm `translate` của mình, vòng lặp đọc giống thư viện, chỉ khác phần tính điểm · `models.py`: `load()` thay `translate` của thư viện bằng hàm này (không sửa vào thư viện) · ô không có chữ: vẫn trả 0
- **Test**: `services/vietocr/tests/`: ô ngắn nằm chung lô với ô dài thì điểm không đổi · ô không có chữ ra 0 · thêm vào job Kiểm thử của CI
- **Đo lại**: bằng code thật, chạy ở container thử, dịch vụ đang chạy để yên: 24 ảnh trong 546, chữ và điểm phải giống kết quả đã đo của cách mới · thời gian đọc cũ / mới trên cùng 24 ảnh · nếu chậm hơn rõ (quá 5%) thì dừng, báo cậu
- **Tài liệu**: ai-service `docs/05-vietocr.md`: cách tính `prob`, thời gian đo được · bên này: ghi thời gian vào Kết quả 3j
- **Đưa lên**: cậu xem rồi cho phép mới commit, merge `main`, push (CI chỉ build lại image VietOCR) · máy dev: `git pull`, `docker restart ai-vietocr` (ai-service chỉ deploy lên `psc05`, lúc nào máy đó cần VietOCR thì cài)
- **Kiểm sau khi bật bản mới**: `/v1/health` chạy · gửi lại 1 ảnh có ô `E9`, phải ra `63`

Hỏng thì quay về bản cũ: `git revert`, push, `docker restart ai-vietocr` trên máy dev.

### Lọc ảnh lúc tải lên theo cách chụp (đã xong)

**Vì sao:** ba số OCR 79 / 80 / 85 loại oan nhiều, và không nói được ảnh bị gì để sinh viên chụp lại. Hạ ngưỡng OCR, thêm mục đo cách chụp.

**Thứ tự lọc:**

1. Làm sạch ảnh, cắt ô như đang làm.
2. Đo **nghiêng, chữ nhỏ** trên **ảnh gốc** (ảnh làm sạch rồi thì không còn thấy lỗi chụp). Dính thì loại luôn, không chạy OCR.
3. OCR đọc trên ảnh đã xử lí. Dưới ngưỡng thì loại.
4. Còn lại thì nhận. Bị mờ hoặc tối thì kèm cảnh báo, vẫn nộp được.

| Mục | Dính khi | Xử lí |
|---|---|---|
| Nghiêng | đường kẻ, dòng chữ lệch quá 4° so với ngang / dọc (chụp xoay ngang hẳn 90° không tính) | Loại |
| Chữ nhỏ | chữ thấp hơn 12 px trên ảnh gốc | Loại |
| Dính dòng (01/01/2027) | quá 60% số chữ nằm trong các ô cao hơn 4 lần cỡ chữ, biết ngay lúc tách ô | Loại |
| OCR | độ tự tin, từ đúng cấu tạo, độ phủ chữ dưới **60 / 65 / 65** | Loại |
| Nét | từ 15% số chữ bị mờ. Một chữ là mờ khi mép nhòe rộng hơn 1/4 chiều cao chữ và trên 3,5 px, đo trên ảnh gốc | Cảnh báo |
| Tối | độ sáng nền dưới 155 (thang 255), đo trên ảnh gốc | Cảnh báo |

**Đo trên 177 ảnh có nhãn** (30/12/2026). Một ô là đọc được khi khung máy chồng khung đáp án từ 50% và chữ giống nguyên ô theo luật so của app. Ảnh **tốt**: đọc được từ 80% số ô (125 ảnh); còn lại là **xấu** (52 ảnh).

| | Tốt, cho qua | Xấu, bị loại | Tốt, bị loại (oan) | Xấu, cho qua (lọt) |
|---|---|---|---|---|
| Ba số OCR cũ 79 / 80 / 85 | 105 | 33 | 20 | 19 |
| Bộ mới, kiểm chéo theo sinh viên | 123 | 25 | 2 | 27 |

Chấp nhận lọt thêm 8 ảnh xấu để bớt oan 18 ảnh tốt.

**Ngưỡng cảnh báo** (cậu đã duyệt):

- **Nét 15%**: bộ ảnh hầu như không có ảnh mờ thật nên làm mờ giả 28 ảnh rõ (lệch nét, rung tay) rồi cho OCR đọc lại. Mờ tới mức đọc sai trên 10% số ô: bắt được 161 / 186 lần; còn đọc tốt (từ 97%) mà báo nhầm: 6 / 146 lần. Trên 177 ảnh thật: 6 ảnh dính, phần lớn đã bị loại vì chữ nhỏ.
- **Tối 155**: đặt bằng mắt. 10 ảnh dính, khoảng 8 ảnh nhìn tối thật.

**Đã thử và bỏ:**

- **Bị cắt**: gần như không giúp lọc, hay báo nhầm sổ mở đôi bị xén trang bên cạnh.
- **Loại theo nét, sáng tối**: tăng oan nhiều hơn phần bắt thêm, nên chỉ cảnh báo.
- **Lóa**: 18 ảnh bị chấm lóa nhất chỉ khoảng 2 ảnh lóa thật, không có ngưỡng nào đúng.
- **Sáng không đều, chữ nhạt**: hay chê nhầm bìa màu, nền bàn tối.
- **Độ xéo (không trực diện)**: thêm vào không lọc tốt hơn; cách đo còn thô, không thấy giấy cong.
- **Gộp các mục thành một điểm**: không hơn xét từng mục, lại khó nói ảnh bị gì.
- **OCR đọc ảnh chưa làm sạch**: tự cắt ô thì chỉ đọc đúng 65,5% số ô (đã xử lí: 85,6%); mượn vị trí ô của ảnh đã xử lí thì gần như nhau (85,0%) mà phải chạy OCR hai lần.

**Câu báo khi loại** (màu đỏ, chỉ có nút **Chụp lại**):

| Lỗi | Câu |
|---|---|
| Nghiêng | **Ảnh chưa nhận được:** ảnh bị nghiêng. Chụp lại thẳng tờ giấy rồi tải lên lại. |
| Chữ nhỏ | **Ảnh chưa nhận được:** chữ quá nhỏ. Chụp gần hơn rồi tải lên lại. |
| Dính dòng | **Ảnh chưa nhận được:** các dòng chữ bị nghiêng hoặc cong nên dính vào nhau. Để tờ giấy phẳng, chụp thẳng rồi tải lên lại. |
| OCR | giữ câu đang có |

**Câu cảnh báo** (màu vàng, hai nút **Vẫn dùng ảnh này** và **Chụp lại**). Phải nói rõ ảnh nộp được, ảnh bị gì, máy có thể đọc sai:

> **Ảnh đã nhận, nhưng hơi mờ.**
> Bạn vẫn nộp được, nhưng máy có thể đọc sai một số chỗ. Nếu được, hãy giữ chắc máy, chụp lại cho rõ hơn.

| Lỗi | Dòng đầu | Cách chụp lại |
|---|---|---|
| Nét | Ảnh đã nhận, nhưng hơi mờ. | giữ chắc máy, chụp lại cho rõ hơn |
| Tối | Ảnh đã nhận, nhưng hơi tối. | chụp lại ở chỗ đủ sáng |

Dính cả hai thì gộp một câu ("hơi mờ và hơi tối"), không hiện hai cảnh báo chồng nhau.

**Tệp PDF: báo rõ trang nào bị lỗi nào.** Trang scan được đổi thành ảnh 300 dpi rồi đo như ảnh chụp, cùng ngưỡng; trang chữ không đo. Gặp trang bị loại đầu tiên thì dừng cho nhanh, báo số trang đó.

Bị loại (màu đỏ, nút **Tải tệp khác**), không hiện thêm cảnh báo của các trang trước:

> **Tệp chưa nhận được:** trang 2 bị nghiêng. Scan hoặc chụp lại trang này rồi tải tệp lên lại.

Mọi trang đều đạt mà có trang mờ, tối thì cảnh báo, liệt kê đủ các trang đó (màu vàng, nút **Vẫn dùng tệp này** và **Tải tệp khác**):

> **Tệp đã nhận, nhưng có trang chưa rõ:**
> - Trang 3: hơi mờ
> - Trang 4: hơi mờ và hơi tối
>
> Bạn vẫn nộp được, nhưng máy có thể đọc sai một số chỗ ở các trang này. Nếu được, hãy scan hoặc chụp lại cho rõ hơn.

**Các bước:**

- [x] Chép code đo thử vào `experiments/photo-quality/`, không kèm ảnh, nhãn, kết quả có thông tin sinh viên
- [x] Chốt ngưỡng cảnh báo nét, tối
- [x] `api`: đo trên ảnh gốc trước khi đọc, ngưỡng OCR 60 / 65 / 65, trả lí do loại và cảnh báo từng trang, PDF dừng ở trang bị loại đầu tiên · test
- [x] `web`: câu báo loại, câu cảnh báo, hai nút, PDF ghi số trang · 390 / 360 / desktop
- [x] Chấm lại trên 177 ảnh bằng code thật: 124 / 25 / 1 / 27, khớp bản đo thử khi chấm thẳng, không chia kiểm chéo (chạy lại phần đo cách chụp, dùng lại kết quả OCR đã lưu)
- [x] `docs/business-rules.md` và các chỗ ghi 79 / 80 / 85

### Để sau

- Nhãn minh chứng cho PDF chữ, Word: người nộp bôi đen, không kéo khung, nên chưa có nhãn. Chưa làm thì các đoạn trích này ra Cần xem lại.
- Xuất Excel để lọc (chưa bàn): có kết quả của từng câu hỏi. Xuất Word: không làm.
- Tệp minh chứng dùng chung cho cả đơn (tải một lần, nhiều câu trích).
- Nhận diện bảng phức tạp (gộp ô, header nhiều hàng, đường kẻ đôi): nghi là nguyên nhân chính làm nhãn minh chứng sai. Đếm trước trên các trang chấm mắt chưa đúng (`experiments/evidence-labels/README.md`, Kết quả 7: cột điểm đúng 85 / 130 trang) rồi mới sửa. Trong lúc chờ, phần lớn các trang này ra Cần xem lại. Ca đường kẻ đôi (hai bảng sát nhau, tờ mẫu của Trường Đại học Nha Trang): bước tìm kẻ (`erase-table-lines`) bỏ sót hai đường dọc sát nhau, hai vạch còn sót ở header bị coi là chữ nên ô `Điểm` và `STT` dính thành `Điểm 11 stt`, cả cột điểm bảng trái ra Cần xem lại.
- Gợi ý nhãn câu hỏi lúc soạn đơn mới: tra từ một kho từ, không dùng danh sách cứng. Chưa chốt cách làm; đang nghiêng về hai hướng: Elasticsearch, hoặc `pg_trgm` trong Postgres đang có (nhẹ hơn). Cả hai chỉ tìm theo mặt chữ nên kho phải lưu thêm nhóm từ cùng nghĩa (`Điểm`, `ĐTK`, `Thang 10`). Nguồn từ: tên cột trên giấy thật, nhãn người soạn đã chọn; tên cột phải gặp ở nhiều hồ sơ mới gợi ý, để không lọt dữ liệu cá nhân.
- Bản thật ở `psc05`: chạy thêm `ai-vietocr` (khoảng 900 MB RAM), thêm `VIETOCR_URL` vào `.env.prod`; bỏ Tesseract rồi thì chưa có nó là không nhận được tệp cần trích.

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

Bước 0 đến 5 đã xong. Bước 7 chờ thông tin từ bên ngoài, đến lúc có thì chỉ việc đưa lên.
Bước 6 (CI/CD) thử trọn vẹn trên máy cá nhân trước. Khi lên máy chủ trường chỉ đổi nơi chạy runner và `.env.prod`, quy trình giữ nguyên.

| # | Bước | Nhánh | Gồm | |
|---|---|---|---|---|
| 6 | CI/CD | `trien-khai-ci-cd` | GitHub Actions, chạy khi merge vào `main`: ① **CI**: chạy `pnpm --filter shared test`, `api test`, `web test` trên máy sạch (api cần Postgres tạm làm service container, chạy luôn migration); bỏ E2E Playwright cho nhẹ · đỏ thì dừng, không deploy ② **Build**: dựng image `api` và `nginx + web` rồi đẩy lên registry (GHCR); `VITE_USE_MOCK_BACKEND=false` và `VITE_APP_ENV=` đã đặt sẵn trong `web/Dockerfile`, CI không cần `.env.dev` ③ **Deploy**: máy đích kéo image mới → sao lưu Postgres → `migrate deploy` → `up -d` · thử deploy lên **máy cá nhân** bằng **self-hosted runner** (GitHub không tự với tới máy nằm sau mạng nhà / LAN) · secret để trong GitHub Secrets hoặc `.env` trên máy đích · tuỳ chọn: bấm Approve tay (GitHub Environments) trước khi deploy · đã viết: `.github/workflows/deploy.yml` (PR chỉ kiểm thử; push `main` thì kiểm thử → build đẩy GHCR tag theo commit → tự deploy lên `dev-machine` (máy cá nhân); Run workflow chọn `dev-machine` / `prod-machine` (máy chủ trường) thì deploy image đã build của commit mới nhất; mỗi máy một runner gắn nhãn và một Environment cùng tên), `docker/deploy.sh` (sao lưu bằng chức năng Sao lưu của cổng: lệnh `backup-before-update` trong container api đang chạy, vào mọi nơi lưu kiểu thư mục máy chủ, lịch sử ghi "Trước cập nhật" → `pull` → `up -d --no-build --wait`), compose dùng `API_IMAGE` / `WEB_IMAGE` có sẵn, README mục CI/CD · đã cài runner dev-machine-2 (nhãn `dev-machine,dev-machine-2`, chạy dạng dịch vụ) · đã cài runner `prod-machine` trên máy chủ `psc05` (mục **Máy chủ psc05** bên dưới), Run workflow chọn `prod-machine` deploy thành công 03/12/2026 · `DEPLOY_DIR` chỉ cần `.env.prod` và chứng chỉ: `docker/postgres/init` lấy từ mã nguồn runner tải về (`SOURCE_DIR` trong `deploy.sh`) · còn: máy trên trường (mục **Việc còn lại: máy trên trường** bên dưới) | |
| 7 | Lên máy chủ thật | (không có nhánh) | **đang chạy thử** trên máy chủ `psc05` ở `https://congpdtdh.medomedone.com` qua Cloudflare Tunnel (mục **Máy chủ psc05** bên dưới) · **chờ bên ngoài**: máy chủ Linux có Docker ✓ · domain / subdomain (vd `donthi.hcmulaw.edu.vn`) · chứng chỉ HTTPS thật · mở cổng 80/443 · thêm redirect `https://<domain>/api/auth/google/callback` vào OAuth client Google của trường (đã có) · máy chủ tới được database trường (192.168.3.25:1433) · xác nhận tên miền email thật để điền `SCHOOL_EMAIL_DOMAINS` · khi đủ thì: tạo `.env.prod` thật, mount chứng chỉ, `up -d`, đăng nhập Google bằng email trường, chạy lại các luồng chính | |

### Máy chủ psc05

Máy chủ trường `192.168.67.18` (tên `psc05`): Ubuntu 24.04, 8 nhân, RAM 15 GB, ổ `/` 48 GB. Tài khoản đăng nhập `administrator` (có `sudo`); thông tin ở tệp `Linux-Server-Info.txt` trên Drive. Tới được database trường (192.168.3.25:1433) và Internet. Tường lửa `ufw` đang tắt.

- **Docker**: cài từ repo chính thức của Docker (Engine + Compose), tự bật khi khởi động máy.
- **Tài khoản `deploy`**: chỉ để chạy Docker và deploy, thuộc nhóm `docker`, không có `sudo`. Dùng chung cho các app sau này trên máy này (mỗi app một thư mục, một tệp compose, một runner).
- **Runner**: `/home/deploy/actions-runner`, tên `psc05`, nhãn `prod-machine`, chạy dạng dịch vụ systemd bằng `deploy`; `.env` của runner: `DEPLOY_DIR=/home/deploy/cong-xu-li-don`.
- **`DEPLOY_DIR`** `/home/deploy/cong-xu-li-don`: `.env.prod` (chép từ bản thử trên máy mình, mật khẩu Postgres đặt mới; chỉ `deploy` đọc được) · `docker/nginx/certs` chứng chỉ tự kí (chỉ để nginx chạy được; người dùng thấy chứng chỉ của Cloudflare).
- **Cloudflare Tunnel** (từ 18/12/2026, thay quick tunnel): địa chỉ cố định `https://congpdtdh.medomedone.com` (`medomedone.com` là domain riêng của cậu, mua ở Cloudflare). Tunnel tên `Cong PDTDH` (id `8e049cf3-75a0-4d65-a2d0-2b26bacdcf16`), **quản lí bằng tệp** (dashboard chỉ xem, không sửa route ở đó). Chỉ `nginx` nhận request, máy chủ không mở cổng ra ngoài.
  - Tệp ở `DEPLOY_DIR/cloudflared/` (chỉ `deploy` đọc được): `config.yml` (route `congpdtdh.medomedone.com` → `https://localhost:443`, `noTLSVerify` vì nginx dùng chứng chỉ tự kí, đoạn này không ra khỏi máy) · `8e049cf3-….json` (credentials của tunnel, bí mật). `cert.pem` đã xóa: chỉ cần khi tạo tunnel bằng lệnh, cần thì `cloudflared tunnel login` lại.
  - Container `cloudflared-cong-pdtdh` (`--network host`, `restart unless-stopped`, gắn thư mục trên vào `/etc/cloudflared`, chạy `tunnel --config /etc/cloudflared/config.yml run`), không nằm trong compose.
  - Sửa route: sửa `config.yml` rồi `docker restart cloudflared-cong-pdtdh`. Thêm subdomain: thêm rule vào `config.yml` và thêm CNAME `<tên> → 8e049cf3-75a0-4d65-a2d0-2b26bacdcf16.cfargotunnel.com` (Proxied) trên dashboard. Xóa tunnel: dashboard → Networking → Tunnels.
  - Đã đặt theo địa chỉ mới: `WEB_BASE_URL_PRODUCTION` trong `.env.prod` (bản trước lưu ở `.env.prod.bak-truoc-doi-domain`) · redirect URI Google (đăng nhập `/api/auth/google/callback`, Google Drive `/api/backups/google-drive/callback`). Quick tunnel `cloudflared-quick` đã xóa.
- Đã thử 03/12/2026: deploy bằng Run workflow `prod-machine` · migration, `seed:production` · trang chủ, F5 trang con, `/api/health` qua tunnel · container api tới được database trường · đăng nhập Google bằng Admin đầu tiên.
- Đã thử 18/12/2026 qua `congpdtdh.medomedone.com`: trang chủ, `/api/health`, đăng nhập Google.
- Còn lại: xin phép trường trước khi mở cho sinh viên dùng qua Internet · thử nộp, xử lí đơn, xuất Word, gửi thư trên máy chủ.

### Việc còn lại: máy trên trường (dev-machine-1)

Workflow đã đổi (commit `aa00be2`): push vào `main` thì máy dev nào đang bật nhận deploy; `DEPLOY_DIR` lấy từ `.env` trong thư mục runner của từng máy, không còn ở GitHub Environment.

- [ ] `git switch main && git pull`
- [ ] GitHub → Settings → Actions → Runners → runner của máy trường: thêm nhãn `dev-machine-1`, giữ `dev-machine`
- [ ] Tạo tệp `.env` trong thư mục runner (chỗ có `run.sh` / `run.cmd`), một dòng `DEPLOY_DIR=<thư mục repo trên máy trường>`, rồi chạy lại runner
- [ ] Docker tự bật khi mở máy (Docker Desktop → Settings → General → Start Docker Desktop when you sign in)
- [ ] Runner tự bật: Linux / WSL thì `sudo ./svc.sh install && sudo ./svc.sh start`; Windows thì chạy `run.cmd` bằng tài khoản đang mở Docker Desktop (README: không cài thành service)
- [ ] Thử: Actions → CI/CD → Run workflow → chọn `dev-machine-1`

### Việc còn lại: api tự khởi động lại khi đơ, dọn bản deploy cũ (chưa làm)

**Vì sao:** 20:09 ngày 29/12/2026 api trên `psc05` bị đơ: tiến trình còn chạy nhưng không gọi được Google, không nối được database, nên không ai đăng nhập được tới 08:01 ngày 30/12 (khởi động lại container api thì hết). Docker đã ghi `unhealthy` nhưng không tự khởi động lại: `restart: unless-stopped` chỉ bật lại khi tiến trình chính tắt hẳn. RAM còn 13/15 GB, ổ đĩa còn 26/48 GB nên không phải do cạn máy. Nguyên nhân gốc chưa rõ (nghi glibc 2.36 trong image, chưa chứng minh).

Ổ đĩa `psc05`: image của các lần deploy cũ chiếm khoảng 12 GB sau 4 tuần (69 image, chỉ dùng 4). `docker image prune -f` trong `docker/deploy.sh` chỉ xóa image không còn tên nên không dọn được bản cũ.

Làm ở máy dev trước, **không sửa thẳng trên máy chủ**. Nhánh riêng tách từ `main`, không chung với nhánh minh chứng.

- [ ] Thêm container `autoheal` vào `docker-compose.prod.yml`: ghim một phiên bản, chỉ canh `api` (theo nhãn), thấy `unhealthy` thì khởi động lại. Nó cần quyền điều khiển Docker (gần như toàn quyền trên máy)
- [ ] `docker/deploy.sh`: deploy xong thì chỉ giữ 3 bản (bản đang chạy và 2 bản trước), xóa image cũ hơn của cổng; không đụng image của app khác, không đụng volume
- [ ] Thử trên máy dev: cố tình làm api đơ, xem có tự khởi động lại · deploy vài lần, xem còn đúng 3 bản
- [ ] Cậu xem ổn → merge vào `main` → Run workflow `prod-machine`
- [ ] Sau khi deploy: kiểm `/api/health`, đăng nhập Google, đủ container, dung lượng ổ đĩa

### Lưu ý khi triển khai

- `VITE_*` được nhúng vào `dist/` lúc build. Bản thật đặt cố định trong `web/Dockerfile`; dev lấy từ `.env.dev`.
- `API_PROXY_TARGET` chỉ dùng ở dev (Vite làm proxy). Bản thật thì nginx làm việc này.
- Khi `ENABLE_DEMO_APIS=false`, chỉ còn đăng nhập Google: phải có OAuth client và tên miền email đúng trước khi mở cho người dùng.
- Backend không cần `trust proxy`: cookie `secure` theo `APP_ENV`, không đọc `req.protocol` / `req.ip` (đã kiểm ở bước 0).
- Compose tự dựng `DATABASE_URL` từ biến Postgres trong tệp env (host `postgres`), không ghi chuỗi kết nối hai lần.
- `api` và `postgres` bản thật không mở cổng ra ngoài, nginx gọi backend bằng tên service (`http://api:3000`), không dùng `127.0.0.1`.
- Mật khẩu SMTP, `GOOGLE_CLIENT_SECRET`, mật khẩu Postgres bản thật chỉ nằm trong `.env.prod` trên máy chủ, không commit, không đóng gói vào image.
- Không dùng `down -v` (`pnpm prod:wipe`) trên máy chủ thật: xóa luôn volume, mất dữ liệu và tệp tải lên (dev thì không sao, bật lại là seed lại).
