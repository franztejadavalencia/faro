import { TextUtil } from './text.util';

type FieldAccessor<T> = keyof T | ((data: T) => string);

export class TableFilterUtil {
  static byFields<T>(
    fields: FieldAccessor<T>[],
  ): (data: T, filter: string) => boolean {
    return (data: T, filter: string) => {
      const search = TextUtil.normalize(filter);

      return fields.some((field) => {
        const rawValue =
          typeof field === 'function' ? field(data) : String(data[field] ?? '');

        return TextUtil.normalize(rawValue).includes(search);
      });
    };
  }
}
