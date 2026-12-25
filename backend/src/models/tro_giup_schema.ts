import { Schema } from 'mongoose';
import { FIELD_MAP } from './ban_do_truong';

/* eslint-disable @typescript-eslint/no-explicit-any */

type ObjectIdOpts = {
  ref?: string;
  required?: boolean;
  index?: boolean;
  unique?: boolean;
  default?: unknown;
  alias?: string;
};

// H?m objectId: th?c hi?n nghi?p v? "objectId" (xem tham s?, gi? tr? tr? v? v? c?c b??c x? l? b?n trong).
export function objectId(opts: ObjectIdOpts = {}): any {
  return { type: Schema.Types.ObjectId, ...opts };
}

/**
 * Tạo Schema với tên path thật trong MongoDB và alias tiếng Việt.
 * `definition` dùng tên path thật, interface TypeScript dùng tên alias.
 */
export function vnSchema<T>(
  definition: Record<string, any>,
  options: Record<string, any> = {},
  schemaKey?: string,
): Schema<T> {
  return new Schema<T>(definition as any, {
    translateAliases: true,
    toJSON: { virtuals: true, transform: makeTransform(schemaKey) },
    toObject: { virtuals: true, transform: makeTransform(schemaKey) },
    ...options,
  } as any) as unknown as Schema<T>;
}

/**
 * Khi trả JSON, giữ alias tiếng Việt và bỏ tên field thật để API không lộ tên cũ.
 * Các field hệ thống vẫn giữ nguyên.
 */
export function makeTransform(schemaKey?: string) {
  const keep = new Set([
    '_id',
    'id',
    '__v',
    'createdAt',
    'updatedAt',
    // Các field giữ nguyên tên thật (không đổi sang tiếng Việt) nên không được xóa.
    'firebase_uid',
    'fcm_token',
    'code_hash',
    'client_request_id',
    'event_key',
  ]);
  return (_doc: any, ret: Record<string, any>) => {
    const mapped = schemaKey ? FIELD_MAP[schemaKey] ?? {} : {};
    for (const oldKey of Object.keys(mapped)) {
      if (!keep.has(oldKey) && Object.prototype.hasOwnProperty.call(ret, oldKey)) {
        delete ret[oldKey];
      }
    }
    delete ret.id;
    return ret;
  };
}
