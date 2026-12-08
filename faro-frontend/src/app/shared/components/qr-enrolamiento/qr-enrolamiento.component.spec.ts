import { Clipboard } from '@angular/cdk/clipboard';
import { TestBed } from '@angular/core/testing';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { AvisoService } from '@services/sistema/aviso.service';
import { QrEnrolamientoComponent } from './qr-enrolamiento.component';

describe('QrEnrolamientoComponent', () => {
  function crear() {
    const copy = jasmine.createSpy('copy').and.returnValue(true);
    const aviso = jasmine.createSpyObj('AvisoService', ['exito', 'error']);
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        { provide: Clipboard, useValue: { copy } },
        { provide: AvisoService, useValue: aviso },
      ],
    });
    const fixture = TestBed.createComponent(QrEnrolamientoComponent);
    fixture.componentRef.setInput('qr', 'data:image/png;base64,iVBORw0KGgo=');
    fixture.componentRef.setInput('claveManual', 'JBSW Y3DP EHPK 3PXP');
    fixture.detectChanges();
    return { fixture, copy, aviso };
  }

  it('copia la clave sin espacios', () => {
    const { fixture, copy, aviso } = crear();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('.qr-alternar') as HTMLButtonElement).click();
    fixture.detectChanges();
    const copiar = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Copiar'),
    ) as HTMLButtonElement;
    copiar.click();
    expect(copy).toHaveBeenCalledOnceWith('JBSWY3DPEHPK3PXP');
    expect(aviso.exito).toHaveBeenCalled();
  });
});
