import { MonedaPipe } from './moneda.pipe';

describe('MonedaPipe (architecture.md §12)', () => {
  const pipe = new MonedaPipe();

  it('agrupa miles y millones con punto y separa decimales con coma', () => {
    expect(pipe.transform('40740.00')).toBe('Bs 40.740,00');
    expect(pipe.transform('1234567.89')).toBe('Bs 1.234.567,89');
    expect(pipe.transform('1234.50')).toBe('Bs 1.234,50');
  });

  it('menos de mil no lleva punto', () => {
    expect(pipe.transform('999.99')).toBe('Bs 999,99');
    expect(pipe.transform('5.00')).toBe('Bs 5,00');
  });

  it('un negativo lleva − (U+2212) antes de Bs, con o sin conSigno', () => {
    expect(pipe.transform('-1234.50')).toBe('−Bs 1.234,50');
    expect(pipe.transform('-1234.50', true)).toBe('−Bs 1.234,50');
  });

  it('con conSigno un positivo lleva +; sin conSigno, nada', () => {
    expect(pipe.transform('40740.00', true)).toBe('+Bs 40.740,00');
    expect(pipe.transform('40740.00')).toBe('Bs 40.740,00');
  });

  it('el cero va sin signo, también "-0.00" (respuesta 8)', () => {
    expect(pipe.transform('0.00', true)).toBe('Bs 0,00');
    expect(pipe.transform('-0.00', true)).toBe('Bs 0,00');
    expect(pipe.transform('-0.00')).toBe('Bs 0,00');
  });

  it('muestra los decimales del string, mínimo 2, sin redondear (respuesta 9)', () => {
    expect(pipe.transform('12.5')).toBe('Bs 12,50');
    expect(pipe.transform('12')).toBe('Bs 12,00');
    expect(pipe.transform('3.4567')).toBe('Bs 3,4567');
    expect(pipe.transform('0.0001', true)).toBe('+Bs 0,0001');
  });

  it('sin valor o con un texto que no es número muestra una raya (respuesta 10)', () => {
    spyOn(console, 'warn');
    expect(pipe.transform(null)).toBe('—');
    expect(pipe.transform(undefined)).toBe('—');
    expect(pipe.transform('')).toBe('—');
    expect(pipe.transform('abc')).toBe('—');
    expect(pipe.transform('1e5')).toBe('—');
    expect(pipe.transform('1,5')).toBe('—');
    expect(pipe.transform(' 12.00')).toBe('—');
  });

  it('no pierde cifras en el tope de numeric(14,2): 12 enteros', () => {
    expect(pipe.transform('999999999999.99')).toBe('Bs 999.999.999.999,99');
    // Más allá de lo que un `number` representa exacto, sigue igual.
    expect(pipe.transform('12345678901234567.89')).toBe(
      'Bs 12.345.678.901.234.567,89',
    );
  });

  it('quita ceros a la izquierda de los enteros', () => {
    expect(pipe.transform('007.10')).toBe('Bs 7,10');
  });

  it('coincide con Intl es-BO (BOB) salvo el − tipográfico', () => {
    const intl = new Intl.NumberFormat('es-BO', {
      style: 'currency',
      currency: 'BOB',
    });
    const normalizar = (t: string) => t.replace(/\s/g, ' ').replace('-', '−');
    for (const valor of ['1234.5', '40740', '-1234.5', '0.99', '1000000']) {
      const conDecimales = valor.includes('.') ? valor : `${valor}.00`;
      expect(pipe.transform(conDecimales))
        .withContext(valor)
        .toBe(normalizar(intl.format(Number(valor))));
    }
  });
});
