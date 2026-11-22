export class TextUtil {
  static normalize(value: string | null | undefined): string {
    if (!value) return '';

    return value
      .toLocaleLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }
}
