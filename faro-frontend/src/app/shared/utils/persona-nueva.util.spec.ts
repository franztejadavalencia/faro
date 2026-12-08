import { armarPersonaNueva, documentoCompleto } from './persona-nueva.util';

const VACIA = {
  nombre: '',
  paterno: '',
  materno: '',
  tipoDocumento: '' as const,
  documento: '',
  correo: '',
  telefono: '',
};

describe('armarPersonaNueva', () => {
  it('solo manda lo que tiene valor y recorta', () => {
    expect(
      armarPersonaNueva({ ...VACIA, nombre: '  Ana ', correo: ' ana@x.com ' }),
    ).toEqual({ nombre: 'Ana', correo: 'ana@x.com' });
  });

  it('el documento va con su tipo; sin tipo no se manda', () => {
    expect(
      armarPersonaNueva({
        ...VACIA,
        nombre: 'Ana',
        tipoDocumento: 'CI',
        documento: ' 123 ',
      }),
    ).toEqual({ nombre: 'Ana', tipoDocumento: 'CI', documento: '123' });
    expect(
      armarPersonaNueva({ ...VACIA, nombre: 'Ana', documento: '123' }),
    ).toEqual({ nombre: 'Ana' });
  });
});

describe('armarPersonaNueva con tipo', () => {
  it('sin tipo no lo manda (la persona es natural)', () => {
    expect(armarPersonaNueva({ ...VACIA, nombre: 'Ana' })).toEqual({
      nombre: 'Ana',
    });
  });

  it('una natural lleva sus apellidos y el tipo', () => {
    expect(
      armarPersonaNueva({
        ...VACIA,
        tipo: 'NATURAL',
        nombre: 'Ana',
        paterno: 'Paz',
      }),
    ).toEqual({ tipo: 'NATURAL', nombre: 'Ana', paterno: 'Paz' });
  });

  it('una jurídica lleva la razón social y no los apellidos, aunque hayan quedado escritos', () => {
    expect(
      armarPersonaNueva({
        ...VACIA,
        tipo: 'JURIDICA',
        nombre: ' Lácteos SRL ',
        paterno: 'Paz',
        materno: 'Rojas',
        tipoDocumento: 'NIT',
        documento: '1020304',
      }),
    ).toEqual({
      tipo: 'JURIDICA',
      nombre: 'Lácteos SRL',
      tipoDocumento: 'NIT',
      documento: '1020304',
    });
  });
});

describe('documentoCompleto', () => {
  it('tipo y número juntos o ninguno', () => {
    expect(documentoCompleto('', '')).toBeTrue();
    expect(documentoCompleto('CI', '123')).toBeTrue();
    expect(documentoCompleto('CI', '')).toBeFalse();
    expect(documentoCompleto('', '123')).toBeFalse();
    expect(documentoCompleto('', '   ')).toBeTrue();
  });
});
