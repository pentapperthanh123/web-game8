# Phân Tích Chi Tiết Cơ Chế Gameplay — Drink Bar (`apps/drink-bar`)

Tài liệu này phân tích toàn bộ logic, công thức toán học, luồng xử lý trạng thái và thông số cân bằng của **Drink Bar** (TikTok LIVE Interactive Bartender Game).

---

## 1. Vòng Lặp Trò Chơi Cốt Lõi (Core Gameplay Loop)

```mermaid
flowchart TD
    A["Viewer Chat (Tên món, Đường, Đá)"] --> B{"Bộ lọc Anti-Spam & Quota"}
    B -- Hợp lệ --> C["Hàng Chờ Thường (normalQueue)"]
    B -- Spam / Quá hạn ngạch --> A
    
    D["Viewer Tặng Gift (TikTok Coins)"] --> E{"Xác định Tier Gift"}
    E --> F["Nâng cấp đơn thành VIP / Thêm Topping"]
    F --> G["Đưa vào Hàng Chờ VIP (vipQueue)"]
    E --> H["Kích hoạt TikTok Dance (Pause pha chế)"]
    E --> I["Bù kho +500ml nguyên liệu thấp nhất"]
    
    C --> J{"Quầy Bartender (activeDrink)"}
    G --> J
    
    J --> K["Pha chế 5 công đoạn (10s - 30s)"]
    K --> L["Đạt 100% -> Showcase (2.2s) & Kệ Thành Phẩm"]
    L --> M["Khách Chibi bước lên nhận ly -> Cảm ơn -> Rời quán"]
    M --> J
```

---

## 2. Cơ Chế Đặt Món Qua Live Chat (`shared/recipes.ts` & `shared/queue.ts`)

### 2.1. Phân Tích Ý Định & Menu 8 Món
Hệ thống sử dụng hàm `parseDrinkChat(cleanText)` chuẩn hóa regex không dấu và hỗ trợ đa từ khóa:
1. **Matcha** (`matcha`, `trà xanh`, `mat cha`, `latte`...) -> Dụng cụ: `chasen` (chổi đánh trà).
2. **Trà Sữa / Milk Tea** (`trà sữa`, `tra sua`, `trasua`, `milk tea`, `hồng trà`, `ts`...) -> Dụng cụ: `shaker` (máy lắc).
3. **Trà Đào** (`trà đào`, `tra dao`, `tradaocamsa`, `peach tea`...) -> Dụng cụ: `shaker`.
4. **Trà Chanh** (`trà chanh`, `tra chanh`, `trà tắc`, `lemon tea`...) -> Dụng cụ: `shaker`.
5. **Cà Phê** (`cà phê`, `cafe`, `cf`, `bạc xỉu`, `espresso`, `đen đá`...) -> Dụng cụ: `coffee_machine` (máy pha espresso).
6. **Cacao Đá** (`cacao`, `ca cao`, `socola`, `milo`, `chocolate`...) -> Dụng cụ: `chasen`.
7. **Berry Soda** (`soda`, `soda dâu`, `so da`, `sparkling`...) -> Dụng cụ: `soda_pour` (vòi rót có ga).
8. **Nước Cam Tươi** (`nước cam`, `cam ép`, `cam vắt`, `nuoc cam`, `orange`...) -> Dụng cụ: `juicer` (máy vắt cam).

### 2.2. Nhận Diện Số Lượng & Đặt Nhiều Ly (Multi-Drink Intent)
- Cho phép viewer đặt nhiều ly trong cùng 1 câu chat (ví dụ: *"cho em 1 matcha, 2 cf ít đá"*).
- **Giới hạn an toàn**: `MAX_CUPS_PER_COMMENT = 3` ly/lần chat để chống làm nghẽn hàng chờ.

### 2.3. Tùy Biến Đường & Đá (Custom Modifiers)
- **Mức đường (`SugarLevel`)**: `LESS` (Ít đường), `NORMAL` (Bình thường), `SWEET` (Nhiều đường).
- **Mức đá (`IceLevel`)**: `NONE` (Không đá), `LESS` (Ít đá), `NORMAL` (Đá vừa), `EXTRA` (Nhiều đá).
- Không chọn thì mặc định là `NORMAL`. Khi chọn `NONE`, công đoạn thả đá sẽ bỏ qua SFX va chạm đá `ice_clink`.

### 2.4. Chống Spam & Hạn Ngạch Đơn (Anti-Spam & Quota Rules)
Hệ thống tính toán số lượng đơn đang chờ của những người khác (`countOtherUsersQueuedOrders`):
- **Trường hợp quán vắng / không ai chờ (`isQueueFreeForUser = true`)**:
  - Cooldown trùng chat: giảm xuống **1.2s** (cho phép viewer test hoặc spam đặt liên tục).
  - Cooldown giữa 2 lần đặt: giảm xuống **1.2s**.
  - Hạn ngạch: cho phép 1 viewer đặt tối đa **10 ly**.
- **Trường hợp quán đông / có người khác đang chờ (`isQueueFreeForUser = false`)**:
  - Cooldown trùng chat (`DUPLICATE_CHAT_COOLDOWN_MS`): **10.0s**.
  - Cooldown đặt món (`ORDER_SPAM_COOLDOWN_MS`): **5.0s**.
  - Hạn ngạch: áp dụng nghiêm ngặt theo cấu hình `maxOrdersPerUser` (mặc định 1 ly, hoặc 2, 3, 5 ly; `0` là không giới hạn).

### 2.5. Đổi Món Khi Đang Chờ (Queued Flavor Switching)
- Nếu viewer đã có đơn trong hàng chờ (chưa lên quầy pha), họ có thể đổi món hoặc đổi lượng đường/đá bằng cách comment món mới (ví dụ đang chờ matcha đổi sang cà phê).
- **Cooldown đổi món**: `FLAVOR_SWITCH_COOLDOWN_MS = 2500ms`.
- Tự động hoàn trả tồn kho món cũ và trừ kho món mới (`refundDrinkStock` + `deductDrinkStock`).

---

## 3. Cơ Chế Quà Tặng (TikTok Gift), VIP & Nhảy TikTok (`shared/queue.ts`)

### 3.1. Phân Hạng Quà (Gift Tiers) — `GIFT_TIER_THRESHOLDS`
| Tier | TikTok Coins | Quyền lợi ly của người tặng |
|---|---|---|
| **SMALL** | 1 – 4 | Nâng VIP + thêm topping |
| **MEDIUM** | 5 – 9 | VIP + ly phát sáng (`isGlowUpgraded`) + topping cao cấp |
| **LARGE** | 10 – 19 | VIP + ly Signature (`isSignature`) + đủ topping |
| **SUPER** | 20+ | Như LARGE |

Mỗi quà trên bảng DANCE có điệu nhảy riêng (`shared/danceCatalog.ts`); quà khác chọn một điệu cùng nhóm giá.
Hạng được tính theo **tổng xu của cả combo** (xem 3.2), không theo từng nhịp. Riêng combo quà rẻ hơn `GIFT_COMBO_REWARD_MIN_UNIT_COINS` (10 xu/quà) chỉ tính bằng giá 1 quà: spam Rose không lên Giờ Vàng / Chủ Quán.

### 3.2. Combo Quà (`GIFT_COMBO_RULES`)
- Server gửi `game:gift` cho **từng nhịp** combo (`coins` = số xu tăng thêm, kèm `streakCount`, `isComboFinal`).
- Các nhịp cùng người, cùng quà, cách nhau ≤ `BURST_WINDOW_MS` (3s) gộp thành một **đợt quà** (`GiftBurst` trong `giftBursts`):
  nhịp đầu kích nhảy / cảm ơn / bù kho như một quà; các nhịp sau chỉ cộng số lượng, tổng xu, bảng VIP và nâng hạng ly nếu tổng xu lên hạng.
- Đợt kết thúc khi nhận `isComboFinal` hoặc 3s không có nhịp mới; combo từ `SUMMARY_MIN_COUNT` (5) quà được đọc tổng kết ("Cảm ơn Lan đã tặng 30 Rose!").
- Bộ đếm combo hiển thị trên thẻ thông báo quà của lớp phủ quà (xem 3.2.1).
- **Trần hàng nhảy chờ**: tối đa `MAX_PENDING_DANCES` (1) điệu chờ; quà vượt trần chỉ được ếch cổ vũ + lời cảm ơn (`gift_thanks`), không dừng thêm việc pha.

#### 3.2.1. Lớp phủ quà (`GiftOverlayLayer`, `GIFT_OVERLAY_RULES`)
- **Thẻ thông báo**: avatar thật, tên người tặng, icon + tên quà, số lượng. Nằm giữa bảng MENU và DANCE, ngay dưới thanh pha chế (y = 92); bong bóng lời thoại phía trên tạm ẩn khi có thẻ.
- **Gộp combo**: cùng người + cùng quà trong `COMBO_MERGE_WINDOW_MS` (3,5s) cộng vào thẻ đang hiện (`COMBO xN`). Từ x5 thẻ viền vàng phát sáng + nhiều hạt hơn; từ x10 số combo rung + pháo hoa 2 bên màn hình (lặp lại mỗi +10).
- **Hàng chờ**: tối đa `MAX_VISIBLE_CARDS` (2) thẻ cùng lúc; thẻ sau xếp hàng (tối đa 12, bỏ quà chờ quá 20s). Mỗi thẻ giữ 3,5s sau quà cuối rồi mờ dần.
- **Điệu nhảy**: khi quà thật sự bắt đầu điệu nhảy, hiện ruy-băng `🎵 KÍCH HOẠT: <điệu>` trên kệ (3,6s) và bong bóng "Cảm ơn <tên> đã tặng quà!" cạnh nhân vật (2,5s).
- **Hạt theo quà** (canvas riêng, tối đa `MAX_PARTICLES` = 90 hạt, hết chỗ thì bỏ hạt mới): Hoa Hồng = cánh hoa + tim bay lên từ 2 đầu quầy; TikTok = nốt nhạc + khung nháy theo nhịp; GG = lá bay + tia năng lượng; Kem = pháo giấy + sao; Bắn Tim Tay = mưa tim nảy theo nhịp; Cà Phê Phin = 2 đèn spotlight quét + pháo hoa 2 góc + mưa kim tuyến. Hạt mờ đi quanh ly/tên khách và tắt trước vùng chat TikTok (y ≥ 960).
- **Âm thanh**: "pop" khi thẻ hiện, "ting" cao dần theo combo, "pháo giấy" ở x10. Âm lượng riêng `giftOverlaySfxVolume` (Admin → "Âm lượng hiệu ứng quà"), tối đa 5 tiếng/giây.
- **Thử nghiệm**: `Shift+1…6` tặng từng quà, `Shift+7` combo x12, `Shift+8` 3 người tặng cùng lúc; `?giftTest=1` hiện bảng nút thử. Chỉ chạy lớp phủ (không đổi đơn, bảng VIP, điệu nhảy) và tự tắt khi stage nhận sự kiện TikTok thật.

### 3.3. Trình Diễn Quà Lớn (`GIFT_SPECTACLE_LADDER`)
Kích một lần cho mỗi mốc mà tổng xu của một đợt quà đạt tới:

| Mốc | Trình diễn | Hiệu ứng | Thời gian |
|---|---|---|---|
| ≥ 100 xu | **Giờ vàng** | Đèn vàng + tia sáng, dải "GIỜ VÀNG · tên · đếm ngược", mọi ly pha Turbo | 60s |
| ≥ 200 xu | **Tiệc cả quán** | Giờ vàng + mọi ly đang chờ phát sáng, nhân vật đội vương miện + tạp dề vàng, kim tuyến rơi | 120s |
| ≥ 500 xu | **Chủ quán danh dự** | Tiệc cả quán + tiêu đề quán thành "QUÁN CỦA [tên]" | 120s, bảng hiệu 30 phút |

- Mốc cao thay mốc thấp đang chạy; cùng mốc thì cộng dồn thời gian (tối đa 5 phút từ lúc bắt đầu).
- Admin có nút thử 100 / 200 / 500 xu và nút "Tắt chủ quán danh dự" (`CLEAR_HONORARY_OWNER`).

### 3.4. Nguyên Tắc Nâng Cấp Đơn Hàng Thật (No Phantom Orders)
- Khi có quà, hệ thống nâng cấp ly đang pha và các đơn đang chờ của chính người tặng.
- Người tặng chưa có đơn nào được tạo một ly Signature VIP.
- Thứ tự hàng chờ VIP: hạng cao trước (`LARGE`/`SUPER` > `MEDIUM` > `SMALL`).

### 3.5. Tạm Dừng Pha Chế Khi Nhảy (Dance Pausing)
- Trong lúc nhảy, tiến trình pha dừng lại. Mỗi điệu dài đúng một bài (`getDanceRoutineMs`, trần `DANCE_MAX_DURATION_MS` = 12s).
- Quà đến khi đang nhảy được xếp vào `pendingDances` (tối đa 1, xem 3.2) và nhảy sau khi lời cảm ơn trước đọc xong.

### 3.5.1. Biến Thể Điệu Nhảy (`shared/danceVariant.ts`)
- Mỗi lần nhảy có một biến thể riêng, nên cùng một món quà không lặp lại y hệt màn trước.
- Biến thể được chọn từ `danceStartedAt` + điệu (`resolveDanceVariant`). Vì vậy OBS và bản preview của admin luôn ra cùng biến thể, không cần đồng bộ thêm trạng thái.
- Một biến thể gồm:
  - Lật gương trái/phải toàn bộ vũ đạo (tỉ lệ 50%). Bắn Tim không lật, vì cung đã tự quay về phía mục tiêu.
  - Bảng màu đèn/hạt/vòng sàn: 4 kiểu đổi sắc độ × thứ tự màu của `accentColors`.
  - Tốc độ đèn quét: ×0.8, ×1 hoặc ×1.25.
  - Nhạc synth đổi tông: 0, ±2 hoặc ±3 nửa cung.
  - Trống fill (snare roll / tom run / clap stutter) ở phách cuối mỗi 2 hoặc 4 ô nhịp. Có thể thêm lớp shaker 1/16.
- Không đổi: BPM, số đếm và mốc cue (`DANCE_CUES`). Vì vậy vũ đạo, SFX và nhạc vẫn khớp nhịp.

### 3.6. Cảm Ơn Follow & Share (`SOCIAL_THANKS_RULES`)
- Follow/Share mở topping miễn phí cho người đó, đồng thời hiện ngay câu cảm ơn trên bong bóng lời thoại (trừ khi đang nhảy) + ếch cổ vũ + chùm tim.
- Nhiều follow/share trong vài giây được gộp ("Cảm ơn Lan, Minh +3 bạn đã follow!"); lời đọc phát sau khi im `BATCH_QUIET_MS` (2.5s), tối đa `BATCH_MAX_MS` (4s); không đọc khi đang nhảy hoặc bão đơn.
- Mỗi người được cảm ơn follow một lần mỗi buổi live; share tối đa một lần mỗi 5 phút.

---

## 4. Quản Lý Tồn Kho & Tiếp Liệu (`shared/inventory.ts`)

```plaintext
Dung tích mặc định: 1500ml / món (1000ml - 3000ml, bước nhảy 250ml)
Tiêu hao mỗi ly:    250ml
Số ly tối đa/bình:  6 ly (với bình 1500ml)
```

1. **Khấu trừ tồn kho**: Mỗi ly khi được đưa vào hàng chờ sẽ trừ ngay `250ml`.
2. **Cảnh báo sắp hết (`LOW_STOCK_THRESHOLD_ML`)**: Khi bình còn `≤ 250ml` (còn đúng 1 ly), icon sẽ hiển thị cảnh báo nhấp nháy.
3. **Tự động nấu mới (Auto-Restock)**:
   - Khi bình về `0ml`, nếu bật `autoRestockEnabled = true`, hệ thống đếm ngược **45 giây** (`AUTO_RESTOCK_DELAY_MS`).
   - Sau 45 giây, bình tự động đầy lại mức tối đa.
4. **Tiếp tế nhờ Quà Tặng (Gift Resupply)**: Mỗi lượt tặng quà TikTok bất kỳ tự động bơm **+500ml** (`GIFT_RESUPPLY_ML`) vào món đang có lượng tồn thấp nhất hoặc đang hết hàng.
5. **Cơ chế chống kẹt stream (Deadlock Safeguard)**: Nếu tất cả 8 món đều cạn kiệt cùng lúc, hệ thống lập tức kích hoạt `restockAllRecipes` hồi phục toàn bộ về 100%.

---

## 5. Quy Trình 5 Công Đoạn Pha Chế & Hoạt Họa Canvas (`recipes.ts`, `drawBartender.ts`, `brewEffects.ts`)

Tiến trình mỗi ly chạy từ `0%` đến `100%` trong khoảng thời gian cấu hình `brewDurationSec` (10s – 30s, mặc định **18s**):

| Giai đoạn | Khoảng % | Hành Động Kỹ Thuật | Động Tác Bartender & Hiệu Ứng | Âm Thanh (SFX) |
|---|---|---|---|---|
| **1. Dispense** | 0% – 20% | Lấy ly, hứng cốt trà/sữa, bấm syrup đường | Bartender đi sang kệ lấy ly (`0%–7%`), đặt lên lót ly và dán tem tên khách (`7%`, VIP phát sáng, Signature tem vàng + nhãn tên 11px dưới ly), ấn vòi syrup, rót lớp nền | `cup_place`, `sugar_click`, `pour` / `cafe_drip` |
| **2. Tool Prep** | 20% – 42% | Chế biến nguyên liệu đặc thù theo từng món | Đánh chasen bọt mịn + bọt matcha bắn (`Matcha`/`Cacao`), máy lắc shaker đôi phủ sương lạnh & hơi lạnh khi mở nắp (`Trà sữa`/`Trà đào`), máy ép cam bắn giọt nước ép | `chasen`, `shaker`, `juicer`, `whip_froth` |
| **3. Add Ice** | 42% – 56% | Thêm đá viên & trân châu/thạch | Kẹp gắp đá viên trong suốt thả vào ly; ly lạnh bắt đầu đọng giọt nước trượt chậm; múc trân châu bóng đáy ly | `ice_clink` (bỏ qua nếu không đá), `topping` |
| **4. Pour & Mix** | 56% – 84% | Rót hòa trộn phân tầng (Layering) | Dòng rót thon có sóng + vương miện nước & giọt văng trong ly; mây sữa loang tan dần; bọt ga soda tăng gấp đôi; đá lắc lư & trân châu dập dềnh | `pour`, `soda_fizz` |
| **5. Seal & Serve**| 84% – 100%| Đậy nắp ly, cắm ống hút & hoàn thiện | Bartender gài nắp nhựa "pop" nảy (`89%`) + vòng sáng, cắm ống hút nảy lò xo (`96%`), vệt sáng quét chéo qua thân ly và nắp (`94%–100%`) | `lid_snap`, `straw_insert` |

### Showcase & Trả Ly Hoàn Tất:
- **Showcase (2.2s)**: Khi đạt `100%`, ly phát sáng hào quang hạt kim tuyến, lắc nhẹ `±4°` khi Bartender giơ ly (tem tên đi cùng ly) ra chào khán giả, đưa vào kệ thành phẩm `finishedShelf` (lưu tối đa 4 ly gần nhất). Nhãn dưới ly chuyển sang `"Xong rồi"`.
- **Handoff Chibi**: Khách hàng ở hàng chờ tiến lên quầy `x = 360` cầm ly, hiển thị bong bóng chat *"Cảm ơn! ♡"*, sau đó rẽ sang cánh gà đi về.

---

## 6. Mô Hình Khách Chibi Trên Sàn Quán (`WaitingGuestsStrip.tsx`)

Sàn quán (`720×1080`) bố trí tối đa **24 vị trí khách đứng lưng**:
1. **Khu Vực Order Mặt Tiền (Slots 0..5)**:
   - Tọa độ: `y = 746`, scale phóng to `0.80`, phân bổ cân đối 2 bên counter (`x = [248, 472, 146, 574, 54, 666]`), chừa lối đi giữa `x = 360` để nhận ly.
2. **Khu Vực Đám Đông Phía Sau (Slots 6..23)**:
   - Tọa độ: `y = 844 – 922`, scale `0.56`, chia thành lưới 9 cột × 2 hàng kèm độ rung hữu cơ (`hashString(orderId)`).
3. **Danh Sách Tràn (> 24 đơn)**:
   - Thu gọn thành chuỗi avatar tròn kèm số lượng đơn `x2, x3...`.
4. **Bong Bóng Hội Thoại (Guest Bubbles)**:
   - Bất kỳ comment nào của khách đang đứng chờ sẽ hiện bong bóng thoại trên đầu trong **3.8s** (`GUEST_BUBBLE_TTL_MS`), tối đa 26 ký tự.

---

## 7. Âm Thanh & Hàng Đợi Ưu Tiên Giọng Nói TTS (`ttsEngine.ts`, `soundEngine.ts`)

### 7.1. Bậc Ưu Tiên Giọng Nói (Priority Scheduler)
```plaintext
Cấp 1: DONATE      (Cảm ơn người tặng quà & hô tên điệu nhảy) -> Ưu tiên tuyệt đối, ngắt lời idle
Cấp 2: READY       (chuông "ting ting" + Ly [món] của [bạn] đã xong!)
Cấp 3: START_BREW  (Bắt đầu pha [món] cho [bạn])
Cấp 4: ORDER       (Chốt đơn ly [món] cho [bạn])
Cấp 5: IDLE        (Câu mời gọi tương tác định kỳ 5.5s - 7.5s khi quán vắng)
```

### 7.2. Gộp Đơn Thông Minh (Coalescing)
Khi lượng comment dồn dập trong 1 giây, TTS không đọc từng câu rời rạc mà gộp lại:
- Tối đa 3 người tặng: *"Cảm ơn Minh Anh, Tuấn Kiệt và Bảo Ngọc đã tặng quà!"*
- Tối đa 3 món: *"Chốt đơn 2 ly Trà Đào và 1 ly Cà Phê cho Khánh Vy nè!"*

### 7.3. Âm Nhạc BGM & Tự Động Giảm Tiếng (Ducking)
- **BGM Quán Cafe**: Playlist Noel/Lofi MP3 phát ở mức gain `0.42`.
- **Ducking khi nói**: Khi Chị Google phát âm, âm lượng BGM tự động nén xuống còn **28%** (`TTS_DUCK_FACTOR = 0.28`) để giọng nói luôn rõ ràng.
- **Mic Mode**: Chế độ dành cho Streamer nói chuyện qua mic ngoài -> BGM giảm xuống còn `0.30` cố định.

---

## 8. Bảng Tổng Hợp Tham Số Gameplay (`shared/config.ts`)

| Hằng Số | Giá Trị | Ý Nghĩa / Mục Đích |
|---|---|---|
| `DEFAULT_BREW_DURATION_SEC` | 18 giây | Thời gian pha chế mặc định 1 ly |
| `MIN_BREW_DURATION_SEC` | 10 giây | Giới hạn pha nhanh nhất có thể chỉnh trên Admin |
| `MAX_BREW_DURATION_SEC` | 30 giây | Giới hạn pha chậm nhất có thể chỉnh trên Admin |
| `SHOWCASE_DURATION_MS` | 2200 ms | Thời gian giơ ly khoe thành phẩm trước khi trả khách |
| `ORDER_SPAM_COOLDOWN_MS` | 5000 ms | Cooldown giữa 2 lần đặt khi quán có người chờ |
| `DUPLICATE_CHAT_COOLDOWN_MS` | 10000 ms | Cooldown chat nội dung trùng lặp |
| `FLAVOR_SWITCH_COOLDOWN_MS` | 2500 ms | Cooldown giữa các lần đổi món trong hàng chờ |
| `MAX_CUPS_PER_COMMENT` | 3 ly | Giới hạn số ly tối đa phân tích từ 1 dòng chat |
| `DEFAULT_CAPACITY_ML` | 1500 ml | Dung tích bình nguyên liệu mặc định |
| `COST_PER_DRINK_ML` | 250 ml | Định lượng tiêu hao cho mỗi ly nước |
| `GIFT_RESUPPLY_ML` | 500 ml | Lượng nước bù vào kho khi nhận được gift |
| `AUTO_RESTOCK_DELAY_MS` | 45000 ms | Thời gian tự động nấu mới bình nước khi cạn |
| `MAX_QUEUE_TOTAL` | 80 đơn | Sức chứa tối đa của toàn bộ hàng chờ |
| `MAX_GUEST_SLOTS` | 24 khách | Số lượng nhân vật Chibi tối đa đứng trên sàn |
| `DANCE_MAX_DURATION_MS` | 12000 ms | Trần an toàn cho một điệu nhảy (bình thường dài đúng một bài) |
| `SPEECH_TTL_MS` | 3200 ms | Thời gian hiển thị bong bóng thoại của Bartender |
| `GUEST_BUBBLE_TTL_MS` | 3800 ms | Thời gian hiển thị bong bóng chat của khách |
