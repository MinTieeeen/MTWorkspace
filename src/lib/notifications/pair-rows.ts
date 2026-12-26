// Ghép hàng cũ / mới giữa hai lần đồng bộ myBK (thuần).

export interface RowPairs<T> {
  /** Cùng một đối tượng ở hai lần đồng bộ */
  kept: [before: T, after: T][];
  added: T[];
  /** Đã xóa khỏi CSDL và không có hàng nào thay thế */
  removed: T[];
}

/**
 * Ghép theo id trước. myBK đôi khi cấp id mới cho cùng một đối tượng, nên hàng mới chưa ghép được sẽ thử
 * các khóa tự nhiên (`keys`, từ chặt tới lỏng) với các hàng cũ đang vắng mặt.
 */
export function pairRows<T>(opts: {
  before: T[];
  after: T[];
  /** Hàng bị xóa thật trong lần này (đã vắng đủ lâu) */
  deleted: T[];
  id: (r: T) => number;
  keys: ((r: T) => string)[];
}): RowPairs<T> {
  const { before, after, deleted, id, keys } = opts;
  const oldById = new Map(before.map((r) => [id(r), r]));
  const newIds = new Set(after.map(id));
  const kept: [T, T][] = [];
  let added: T[] = [];
  for (const r of after) {
    const old = oldById.get(id(r));
    if (old) kept.push([old, r]);
    else added.push(r);
  }
  let missing = before.filter((r) => !newIds.has(id(r)));
  for (const key of keys) {
    const rest: T[] = [];
    for (const r of added) {
      const i = missing.findIndex((m) => key(m) === key(r));
      if (i < 0) rest.push(r);
      else {
        kept.push([missing[i], r]);
        missing = missing.filter((_, j) => j !== i);
      }
    }
    added = rest;
  }
  // Hàng bị xóa mà myBK đang có hàng cùng khóa lỏng nhất: đã được thay thế ở lần trước, không báo mất
  const loose = keys[keys.length - 1];
  const present = new Set(after.map(loose));
  const gone = new Set(deleted.map(id));
  return { kept, added, removed: missing.filter((r) => gone.has(id(r)) && !present.has(loose(r))) };
}

/**
 * Hàng còn hiệu lực để nhắc: bỏ hàng đang vắng trên myBK nếu đã có hàng khác cùng khóa.
 * `gone` = hàng đang vắng mà chưa có gì thay thế (vẫn nhắc, kèm lời nhắc kiểm tra lại).
 */
export function currentRows<T>(rows: T[], missing: (r: T) => boolean, key: (r: T) => string): { row: T; gone: boolean }[] {
  const present = new Set(rows.filter((r) => !missing(r)).map(key));
  return rows.map((row) => ({ row, gone: missing(row) })).filter((x) => !x.gone || !present.has(key(x.row)));
}
