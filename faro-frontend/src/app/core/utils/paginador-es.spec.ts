import { TestBed } from '@angular/core/testing';
import { MatPaginatorIntl } from '@angular/material/paginator';

import { appConfig } from '../../app.config';
import { paginadorEnEspanol } from './paginador-es';

describe('paginador en español', () => {
  it('cuenta el rango con «de»', () => {
    const { getRangeLabel } = paginadorEnEspanol();
    expect(getRangeLabel(0, 50, 10)).toBe('1 – 10 de 10');
    expect(getRangeLabel(1, 50, 120)).toBe('51 – 100 de 120');
    expect(getRangeLabel(0, 50, 0)).toBe('0 de 0');
  });

  it('la aplicación lo usa', () => {
    TestBed.configureTestingModule({ providers: appConfig.providers });
    const intl = TestBed.inject(MatPaginatorIntl);
    expect(intl.nextPageLabel).toBe('Página siguiente');
    expect(intl.getRangeLabel(0, 50, 2)).toBe('1 – 2 de 2');
  });
});
