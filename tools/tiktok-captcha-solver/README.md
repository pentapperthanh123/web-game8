# TikTok Captcha Solver (`tools/tiktok-captcha-solver`)

Tool desktop Python có giao diện (CustomTkinter, dark mode). Tool tự phát hiện, phân loại và giải **4 loại captcha TikTok** trên:

- **TikTok LIVE Studio** (app Windows): chụp màn hình bằng `mss`, tìm cửa sổ bằng `pygetwindow`, điều khiển chuột bằng `pyautogui`.
- **TikTok Studio Web**: dùng Playwright gắn vào Chrome của bạn qua CDP. Tool đọc DOM để lấy vị trí phần tử, câu hỏi và ảnh gốc.

| # | Loại | Cách giải | Cần API? |
|---|---|---|---|
| 1 | Slide Puzzle | OpenCV local (NCC trên ảnh high-pass / khớp viền mảnh ghép). Nếu độ tin cậy thấp thì gọi provider pool | Không (API dự phòng) |
| 2 | Rotate / Whirl | Lấy góc từ local ring-match nếu đủ tự tin, nếu không thì từ API/LLM. Tool đổi góc sang quãng kéo `(track − handle) × góc / 360` | Nên có |
| 3 | 3D Same-Object | API hoặc Vision LLM trả về 2 điểm, tool click 2 điểm rồi bấm Confirm | Có |
| 4 | Icon / Character Click | API hoặc Vision LLM trả về các điểm theo thứ tự, tool click lần lượt rồi bấm Confirm | Có |

> ⚠️ Tự động giải captcha có thể vi phạm Điều khoản dịch vụ của TikTok và có rủi ro bị khoá tài khoản. Chỉ dùng trên tài khoản của chính bạn và tự chịu trách nhiệm.

## Cài đặt & chạy

Yêu cầu: Windows, Python 3.10 trở lên (đã có tkinter).

```bash
pnpm captcha:setup   # tạo .venv, cài requirements, tạo config.local.json từ config.example.json
pnpm captcha:start   # mở giao diện
pnpm captcha:test    # chạy unit test offline
```

Bạn cũng có thể nháy đúp `run.bat`. Lần chạy đầu, file này tự cài đặt.

**Chạy cùng game Drink Bar:** `pnpm dev:drink:all` mở tool trong một cửa sổ riêng (thu nhỏ, qua lệnh `pnpm captcha:launch`), rồi chạy server + client + admin như cũ. Nếu tool không mở được, game vẫn chạy bình thường.

## Kết nối TikTok LIVE

Panel **🔗 KẾT NỐI TIKTOK LIVE** điều khiển **chính kết nối TikTok của server game** (`server/`, cổng 4000, dùng `tiktok-live-connector`). Tool không tự mở kết nối thứ hai, vì TikTok sẽ chặn hoặc giới hạn khi có nhiều client, và game cũng cần theo dõi đúng một phòng LIVE.

| Nút | API server | Tác dụng |
|---|---|---|
| Kiểm tra | `POST /api/tiktok/check` | Cho biết kênh có đang LIVE không, kèm room id và độ trễ |
| ▶ Kết nối | `POST /api/tiktok/connect` | Kết nối vào phòng. Nếu kênh chưa lên LIVE, server tự chờ và tự kết nối lại |
| ■ Ngắt | `POST /api/tiktok/disconnect` | Ngắt kết nối |

- Trạng thái được cập nhật mỗi 3 giây qua `GET /api/status`. Mỗi lần trạng thái đổi, tool ghi một dòng vào nhật ký.
- Kết nối từ tool hay từ trang admin Drink Bar đều là cùng một kết nối, nên hai bên luôn thấy trạng thái giống nhau.
- Tuỳ chọn trong cấu hình:
  - **Tự kết nối TikTok khi mở app**: tool đợi server chạy xong rồi mới kết nối. Nếu server đã kết nối sẵn thì tool không làm gì.
  - **Tự chạy giải captcha khi mở app**.
  - **Server game**: đổi URL nếu server không chạy ở cổng 4000.

## Cách dùng

### Desktop (LIVE Studio)
1. Chọn **Chế độ = desktop**. Ô **Tên cửa sổ chứa** để mặc định là `TikTok LIVE Studio`.
2. Nên làm (lúc captcha đang hiện): bấm **Chọn vùng (ROI)** rồi kéo chuột quanh hộp thoại captcha. Có ROI thì tool quét nhanh hơn và ít nhận nhầm hơn.
3. Bấm **Quét 1 lần** để kiểm tra, sau đó bấm **▶ Bắt đầu tự động**.

Cửa sổ LIVE Studio không được thu nhỏ (minimize) vì tool chụp đúng những gì hiện trên màn hình. Muốn dừng khẩn cấp: kéo chuột thật nhanh vào một góc màn hình (pyautogui FAILSAFE).

### Web (TikTok Studio)
1. Bấm **Mở Chrome (CDP)**. Tool mở Chrome/Edge với `--remote-debugging-port=9222` và profile riêng trong `.chrome-profile/`. Chrome 136 trở lên chặn CDP trên profile mặc định, nên phải dùng profile riêng.
2. Đăng nhập TikTok Studio trong cửa sổ Chrome đó.
3. Chọn **Chế độ = web**, rồi bấm **▶ Bắt đầu tự động**.

### Provider & API keys (provider pool)
Bấm **🔑 Provider & Keys...** ở đầu cột Cấu hình. Mỗi provider có loại, Base URL, Model, độ ưu tiên và **nhiều API key** (mỗi dòng 1 key).

| Loại (`type`) | Giải được | Ghi chú |
|---|---|---|
| `gemini` | Cả 4 loại | Vision LLM, `POST {base}/models/{model}:generateContent`. Key lấy ở aistudio.google.com |
| `openrouter` | Cả 4 loại | Vision LLM, chuẩn OpenAI `/chat/completions`. Có model `:free` |
| `openai_compatible` | Cả 4 loại | Base URL tuỳ chỉnh: Qwen DashScope, vLLM, LM Studio, ... |
| `sadcaptcha` | Cả 4 loại | Dịch vụ riêng cho TikTok, chính xác nhất. Loại Icon cần câu hỏi: lấy từ DOM (web) hoặc `rapidocr-onnxruntime` (desktop) |
| `capsolver` | Slide, Rotate | VisionEngine (`slider_1`, `rotate_1`). Ở mức best-effort vì tên module có thể bị đổi |
| `2captcha` | Rotate, 3D, Icon | Người thật giải, chậm (10–30s) |

Không bật provider nào thì tool chỉ giải local: Slide bằng OpenCV, Rotate bằng ring-match thử nghiệm.

**Xoay vòng và dự phòng** (`core/provider_pool.py`):
- Provider có số **ưu tiên** nhỏ hơn được thử trước. Mỗi provider dùng key theo **round-robin**, nên các lần giải liên tiếp chia đều cho các key.
- Khi một key gặp lỗi, key đó bị tạm nghỉ và tool chuyển ngay sang key tiếp theo. Nếu hết key, tool chuyển sang provider kế tiếp:

  | Lỗi | Thời gian nghỉ |
  |---|---|
  | `429` (rate limit) | 60s, hoặc theo `Retry-After` nếu dài hơn |
  | `402` (hết credit) | 1h |
  | `401/403` (key sai) | 6h |
  | Timeout | 15s |
  | `5xx` | 30s |

- Nếu provider trả lời sai định dạng hoặc không hỗ trợ loại captcha, tool chuyển thẳng sang provider kế tiếp (không thử các key còn lại của provider đó).
- Mỗi lần đổi key hoặc đổi provider, tool ghi một dòng 🔑/🔀 vào Nhật ký. Key luôn được che (`AIza…1234`).
- Nút **Kiểm tra keys** gọi thử từng key bằng lệnh rẻ nhất của provider: Gemini lấy metadata model (không tốn token), các provider OpenAI-compatible gửi prompt 5 token, các dịch vụ captcha gọi `getBalance`/`credits`.
- Thứ tự giải: Slide và Rotate thử OpenCV local trước. Nếu local đủ tự tin (`rotate_local_trust_confidence`) thì không gọi API. 3D và Icon luôn cần provider.

Cấu trúc trong `config.local.json`:
```json
"providers": [
  { "id": "gemini-main", "name": "Google Gemini Vision", "type": "gemini",
    "base_url": "https://generativelanguage.googleapis.com/v1beta", "model": "gemini-3.1-flash-lite",
    "api_keys": ["AIza...1", "AIza...2"], "enabled": true, "priority": 1 }
]
```
**Tương thích ngược:** config cũ có `api.provider` + `api.api_key` sẽ tự chuyển thành 1 provider khi mở app. Nếu config local chưa có `providers`, tool thêm sẵn 3 preset (Gemini, OpenRouter, Qwen) với danh sách key rỗng. Biến môi trường `CAPTCHA_API_KEY` vẫn được dùng với `api.provider` cũ khi chưa có provider nào. Key nằm trong `config.local.json`, file này đã được gitignore.

### Giả lập Captcha (test end-to-end không cần TikTok)
Bấm **🧪 Giả lập Captcha** trên thanh nút. Tool mở cửa sổ `TikTok LIVE Studio — Captcha Simulator`. Tiêu đề này chứa từ khoá mặc định, nên chế độ desktop tự nhận ra cửa sổ.

| Loại | Đề | PASS khi |
|---|---|---|
| Slide Puzzle | Ảnh có lỗ ghép tối màu; mảnh ghép nằm sát trái và chạy theo nút trượt | Nhả chuột khi mảnh ghép lệch lỗ không quá ±8px |
| Rotate / Whirl | Vòng trong bị xoay lệch 40°–320°; nút trượt xoay vòng trong theo thời gian thực | Nhả chuột khi góc lệch không quá ±15° |
| 3D Same-Object | 5–6 khối 3D (lập phương, cầu, chóp, trụ, nón, sao), trong đó đúng 2 khối cùng hình dạng | Click đúng 2 khối đó rồi bấm Confirm |
| Icon / Character Click | Đầu hộp thoại có 3 ký tự mẫu; ảnh chính có 5–6 ký tự | Click đúng 3 ký tự theo thứ tự rồi bấm Confirm |

- Chọn **Ngẫu nhiên (Auto)** hoặc một loại cụ thể. Nút **↻ Đổi đề mới** đổi sang đề khác.
- Khi PASS, hộp thoại biến mất. Bước Verify của pipeline vì vậy ghi nhận là đã giải được. Nếu bật **Tự bung đề mới sau PASS**, đề mới hiện ra sau `verify_delay_s + 1.5s` (khi Verify đã chụp xong màn hình).
- Khi FAIL, hộp thoại rung lên và sau 1.2s tự sinh đề mới. Pipeline sẽ coi đây là lần thử lại.
- Thanh trạng thái hiện sai số (ví dụ `Lệch +3px — PASS`, `Sai góc 28° — FAIL`) và số lần PASS/FAIL. Mỗi kết quả cũng được ghi vào Nhật ký.
- **Mô phỏng khoá sau 4 lần sai liên tiếp** (mặc định bật): giống TikTok, sai liên tiếp 4 lần thì giả lập hiện 🔒 và ngừng ra đề cho đến khi bạn bấm **↻ Đổi đề mới**. Với cấu hình mặc định, tool phải tự dừng sau 3 lần sai, trước khi giả lập bị khoá. Nếu giả lập bị khoá trong lúc tool chạy, nghĩa là giới hạn an toàn đang đặt quá lỏng.

Để chạy test end-to-end:
1. Đặt **Chế độ = desktop**, tắt **Dry-run**, và xoá ROI nếu đang đặt. Tắt **Chỉ báo động**. Nếu máy chưa có OCR, tạm đặt `general.require_prompt_text = false` trong `config.local.json` khi test giả lập, rồi đặt lại `true` trước khi dùng với LIVE Studio thật.
2. Bấm **Quét 1 lần** hoặc **▶ Bắt đầu tự động**, rồi đừng động vào chuột.

Slide và Rotate được giải bằng OpenCV trên máy. 3D và Icon cần provider có key (Gemini, OpenRouter, ...). Cửa sổ giả lập luôn nằm trên cùng để app chính không che mất hộp thoại khi tool chụp màn hình.

## Chế độ chỉ báo động (mặc định)
Khi phát hiện treo máy, LIVE Studio hiện hộp **"We have detected inactivity during your current LIVE"** (nền tối, đếm ngược khoảng 5 phút, có câu đố kéo mảnh ghép). Đây là bước TikTok kiểm tra có người đang trực LIVE, nên **phải do người giải**. Không giải kịp thì LIVE bị tắt và TikTok tính là một lần xác minh thất bại. Thất bại nhiều lần sẽ bị khoá LIVE Studio.

Khi bật **Chỉ báo động** (`general.alert_only`, mặc định bật), tool không bao giờ di chuột. Tool chỉ quét cửa sổ LIVE Studio và:
- kêu bíp `alert.beep_count` lần, lặp lại mỗi `alert.repeat_s` giây (mặc định 30s) chừng nào hộp xác minh còn trên màn hình;
- gửi thông báo về điện thoại qua **Telegram** (`alert.telegram_bot_token` + `alert.telegram_chat_id`, hoặc biến môi trường `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID`): lần đầu phát hiện sẽ gửi kèm ảnh chụp hộp xác minh, lặp lại nhắc bằng chữ mỗi `repeat_s` giây và báo khi hộp xác minh đã đóng. Test kết nối nhanh bằng `python -m core.telegram_alert`.
- hoặc gửi qua **Webhook báo điện thoại** (`alert.webhook_url`):
  - `ntfy` (mặc định): cài app ntfy trên điện thoại, đăng ký một topic khó đoán, rồi điền `https://ntfy.sh/<topic>`. Thông báo được gửi với mức ưu tiên khẩn cấp.
  - `discord`: điền URL webhook của một kênh Discord, đồng thời đặt `alert.webhook_kind = "discord"`.
- ghi Nhật ký và lưu ảnh `debug/*-verification-raw.png`, để kiểm tra lại lần nhận diện đó.

Cách nhận diện: tìm panel nền tối, phẳng màu, có ảnh và thanh trượt bên dưới. Ngưỡng hiện được chỉnh trên ảnh giả lập. Hãy chụp màn hình thật (PNG) lúc hộp xác minh hiện và chạy **Thử trên ảnh...**: nếu nhận đúng, báo cáo sẽ có dòng `Hộp xác minh LIVE (nền tối)`. Nếu không có, gửi ảnh đó để chỉnh ngưỡng.

## An toàn tài khoản
Mỗi lần trả lời sai đều bị TikTok tính vào tài khoản. Sai nhiều lần có thể dẫn tới khoá LIVE Studio ("Repeated failure of our verification"). Vì vậy tool có hai lớp chặn:
- **Chỉ giải khi đọc được đề** (chỉnh trong config: `general.require_prompt_text`, mặc định bật): tool chỉ di chuột khi đọc được câu hỏi của captcha (từ DOM ở chế độ web, hoặc bằng OCR ở chế độ desktop). Trước đây, khung preview game trong LIVE Studio từng bị nhận nhầm là captcha và tool đã kéo chuột lên đó. Nếu máy chưa có OCR, chế độ desktop sẽ không thao tác gì và Nhật ký sẽ báo rõ. Gói `rapidocr-onnxruntime` chỉ hỗ trợ Python < 3.13.
- **Tạm ngừng tự giải sau N lượt sai** (chỉnh trong config: `general.max_failed_episodes`, mặc định 1, tính trong `failure_window_s` = 3600s): khi số lượt đã di chuột mà vẫn thất bại đạt mốc này, tool **không tắt** mà thôi di chuột, gửi cảnh báo (Telegram, webhook, bíp) và tiếp tục canh: hễ hộp xác minh còn hiện thì cứ `alert.repeat_s` giây lại báo một lần để bạn vào giải tay. Khi các lượt sai cũ đã quá `failure_window_s`, tool tự giải lại và báo qua Telegram. Lượt mà tool bỏ cuộc trước khi di chuột không bị tính.
- Detector bỏ qua những thanh ngang nằm sát mép trái, phải hoặc dưới của panel. Đó là viền hoặc toolbar của khung preview, không phải thanh trượt captcha. Ảnh mẫu dùng cho test nằm trong `tests/fixtures/not_captcha/`.

## Tinh chỉnh
- **Dry-run**: tool chỉ nhận diện và vẽ kế hoạch, không di chuột. Nên bật khi mới thử.
- **Lưu ảnh debug**: mỗi lần giải, tool lưu `debug/*-raw.png` và `*-annotated.png` (khung ảnh, thanh trượt, nút xác nhận, mũi tên kéo, thứ tự click).
- **Thử trên ảnh...**: chạy nhận diện + giải trên một ảnh chụp đã lưu để chỉnh thông số mà không cần đợi captcha thật.
- **Tự đo tỉ lệ khi kéo slide**: TikTok không phải lúc nào cũng cho mảnh ghép chạy 1:1 với nút kéo (trang test: 0,957px mảnh ghép cho mỗi 1px nút kéo). Vì vậy tool kéo khoảng 35–50% quãng đường, dừng một nhịp ngắn khi vẫn giữ chuột, chụp lại màn hình để xem mảnh ghép đã đi bao xa, rồi kéo nốt đúng tới khe. Nhật ký ghi dòng `[SLIDE_CALIB]`. Nếu không đo được (mảnh ghép bị che, chế độ web), tool dùng tỉ lệ đo được lần trước, chưa có thì dùng `slide_ratio`.
- **Hệ số kéo slide** (`solver.slide_ratio`, chỉ dùng khi không tự đo được): nếu lần nào cũng kéo hụt hoặc kéo lố theo cùng một tỉ lệ thì chỉnh số này (ví dụ 0.97 hoặc 1.03).
- **Nhích khi thử lại** (`solver.slide_retry_nudge_px`, mặc định 5): nếu lần kéo đầu chưa khớp, lần thử lại thứ nhất kéo ngắn hơn chừng này px, lần thứ hai kéo dài hơn chừng này px, rồi gấp đôi bước (trái, phải)... thay vì kéo lại đúng khoảng cũ. Đặt 0 để tắt.
- **Selector web**: TikTok hay đổi tên class. Bạn có thể ghi đè trong `config.local.json`:
  ```json
  "web": { "selectors": { "container": ["#captcha-verify-container-main-page"], "slider_handle": [".my-new-handle"] } }
  ```
  Danh sách các key nằm trong `DEFAULT_SELECTORS` ở `drivers/web_driver.py`.
- **Rotate local**: `rotate_relative_factor` (đặt 2 nếu vòng ngoài quay ngược chiều vòng trong) và `rotate_inner_clockwise`.

## Kiến trúc

```
main.py                  bật DPI awareness rồi mở ui.app_window.AppWindow
core/
  detector.py            tìm hộp thoại + bố cục (ảnh, track, handle, nút Confirm, vòng tròn)
  classifier.py          ép loại > gợi ý từ DOM > từ khoá trong câu hỏi > dấu hiệu hình ảnh
  human_mouse.py         đường Bezier, tốc độ minimum-jerk, thời gian theo Fitts, rung nhẹ, kéo lố rồi chỉnh lại
  pipeline.py            Detect → Classify → Solve → Act → Verify → Retry (+ thử trên ảnh offline)
  tiktok_link.py         client REST tới server game (status / check / connect / disconnect)
  provider_pool.py       xoay vòng key round-robin, cooldown theo lỗi, fallback giữa các provider
  config.py, types.py, constants.py, imaging.py, ocr.py, debug_artifacts.py
solvers/
  api_client.py          interface CaptchaApiProvider, IconRequest, HTTP + phân loại lỗi 429/402/401/timeout
  captcha_services.py    SadCaptcha, 2Captcha, CapSolver
  llm_vision_solver.py   Gemini, OpenRouter, OpenAI-compatible (prompt → JSON → toạ độ 0..1)
  provider_router.py     PooledCaptchaApi: solver gọi 1 API, pool chọn provider + key
  slide_opencv, rotate_solver, object3d_solver, icon_click_solver
drivers/                 desktop_driver (mss + pygetwindow + pyautogui), web_driver (Playwright CDP)
ui/                      app_window, panels, provider_dialog, tiktok_panel, roi_picker, strings,
                         simulator_window (cửa sổ giả lập) + simulator_scenes (vẽ 4 loại đề + chấm PASS/FAIL, thuần numpy)
tests/                   test offline: captcha giả lập + provider pool (không cần màn hình, mạng hay trình duyệt)
```

Quy ước toạ độ: mọi Box/Point trong layout và kế hoạch giải đều tính theo khung hộp thoại (`snapshot.frame`). Driver đổi sang toạ độ màn hình (desktop) hoặc toạ độ CSS của trang (web) bằng `snapshot.to_capture_point()`.

## Giới hạn đã biết
- Bộ dò hình ảnh dùng heuristic. Nó giả định hộp thoại captcha sáng (trắng) nằm trên nền app tối hơn. Nếu tool không nhận ra, hãy đặt ROI rồi xem ảnh trong `debug/`.
- Chế độ desktop phân biệt 3D và Icon bằng các icon có màu trong dòng câu hỏi (nếu không có OCR). Nếu nhận nhầm, dùng **Ép loại captcha**.
- Endpoint của SadCaptcha, 2Captcha và CapSolver được viết theo tài liệu công khai tại thời điểm viết. Nếu nhà cung cấp đổi API, chỉ cần sửa `solvers/captcha_services.py`.
- Vision LLM giải kém chính xác hơn dịch vụ chuyên dụng, nhất là Rotate và Slide. Nếu có cả hai, nên đặt SadCaptcha ưu tiên cao hơn (số nhỏ hơn).
