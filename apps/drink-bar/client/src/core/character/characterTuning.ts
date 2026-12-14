/**
 * Cấu hình kích thước xương, độ bo khuỷu tay và độ lò xo tập trung cho nhân vật Barista.
 * Mọi thông số được tách riêng để có thể tự chỉnh tay trực tiếp mà không phải sửa logic vẽ.
 */

export const CHARACTER_TUNING = {
  /** Cánh tay trên: chiều dài (px) và độ dày nét thịt tay (px). */
  upperArm: {
    length: 50,
    width: 10.4,
  },
  /** Cẳng tay: chiều dài (px) và độ dày nét (px, mặc định đồng bộ với cánh tay trên). */
  forearm: {
    length: 48,
    width: 10.4,
  },
  /** Tỉ lệ phóng to/thu nhỏ bàn tay (1 = mặc định). */
  handScale: 1,
  /** Đùi: chiều dài (px) và độ dày (px). */
  thigh: {
    length: 28,
    width: 14,
  },
  /** Cẳng chân: chiều dài (px) và độ dày (px, mặc định đồng bộ với đùi). */
  shin: {
    length: 28,
    width: 14,
  },
  /** Tỉ lệ kích thước đầu nhân vật (1 = mặc định 37x33 px). */
  headScale: 1,
  /** Độ bo tròn khuỷu tay (nhân với độ dày tay, lớn hơn = khuỷu tay bo cong mềm hơn). */
  elbowCurveTension: 1.2,
  /** Độ cứng lò xo tóc / phụ kiện đung đưa (lớn hơn = bật về vị trí gốc nhanh hơn). */
  springStiffness: 60,
  /** Độ cản dao động lò xo tóc / phụ kiện (lớn hơn = ít rung lắc hơn). */
  springDamping: 7,
} as const;

/** Chuyển đổi góc từ Độ (`-180°` đến `180°`) sang Radian cho Canvas/IK. */
export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Chuyển đổi góc từ Radian sang Độ (`deg`) để hiển thị thanh trượt & xuất keyframe. */
export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}
