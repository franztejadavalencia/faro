import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Observable, of } from 'rxjs';

import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { AvisoService } from '@services/sistema/aviso.service';
import {
  ModoPersona,
  PersonaBase,
  PersonaSelectorComponent,
  personaCompleta,
} from './persona-selector.component';

@Component({
  imports: [PersonaSelectorComponent, ReactiveFormsModule],
  template: `
    <form>
      <app-persona-selector
        [idPersona]="idPersona"
        [persona]="persona"
        [buscarPersonas]="buscar"
        [permitirJuridica]="juridica()"
        [(modo)]="modo"
      />
    </form>
  `,
})
class HostComponent {
  readonly juridica = signal(false);
  readonly modo = signal<ModoPersona>('existente');
  readonly idPersona = new FormControl<number | null>(null);
  readonly persona = new FormGroup(
    {
      tipo: new FormControl('NATURAL', { nonNullable: true }),
      nombre: new FormControl('', { nonNullable: true }),
      paterno: new FormControl('', { nonNullable: true }),
      materno: new FormControl('', { nonNullable: true }),
      tipoDocumento: new FormControl('', { nonNullable: true }),
      documento: new FormControl('', { nonNullable: true }),
      correo: new FormControl('', { nonNullable: true }),
      telefono: new FormControl('', { nonNullable: true }),
    },
    { validators: [personaCompleta] },
  );
  readonly buscar = (): Observable<PersonaBase[]> => of([]);
}

describe('PersonaSelectorComponent', () => {
  let f: ComponentFixture<HostComponent>;
  const el = () => f.nativeElement as HTMLElement;
  const enlace = (texto: string) =>
    Array.from(el().querySelectorAll('button')).find((b) =>
      b.textContent?.includes(texto),
    ) as HTMLButtonElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideSinAnimaciones(),
        {
          provide: AvisoService,
          useValue: jasmine.createSpyObj('AvisoService', ['errorApi']),
        },
      ],
    });
    f = TestBed.createComponent(HostComponent);
    f.detectChanges();
  });

  it('empieza buscando: el grupo de la persona nueva queda deshabilitado y el id habilitado', () => {
    expect(f.componentInstance.modo()).toBe('existente');
    expect(f.componentInstance.persona.disabled).toBeTrue();
    expect(f.componentInstance.idPersona.enabled).toBeTrue();
    expect(el().textContent).toContain('crear persona nueva');
  });

  it('sin permitirJuridica (usuarios) no ofrece el tipo de persona', () => {
    enlace('crear persona nueva').click();
    f.detectChanges();
    expect(f.componentInstance.modo()).toBe('nueva');
    expect(el().textContent).not.toContain('Tipo de persona');
    expect(el().textContent).toContain('Apellido paterno');
  });

  it('con permitirJuridica ofrece Natural o Jurídica; una empresa pide razón social y no lleva apellidos', () => {
    f.componentInstance.juridica.set(true);
    f.detectChanges();
    expect(el().textContent).toContain('crear persona o empresa nueva');
    enlace('crear persona o empresa nueva').click();
    f.detectChanges();
    expect(el().textContent).toContain('Tipo de persona');
    expect(el().textContent).toContain('Apellido paterno');
    f.componentInstance.persona.controls.paterno.setValue('Perez');
    f.componentInstance.persona.controls.tipo.setValue('JURIDICA');
    f.detectChanges();
    expect(el().textContent).toContain('Razón social');
    expect(el().textContent).not.toContain('Apellido paterno');
  });

  it('volver a buscar descarta lo escrito y deshabilita la persona nueva', () => {
    enlace('crear persona nueva').click();
    f.componentInstance.persona.controls.nombre.setValue('Rosa');
    f.detectChanges();
    enlace('Buscar una persona que ya existe').click();
    f.detectChanges();
    expect(f.componentInstance.persona.controls.nombre.value).toBe('');
    expect(f.componentInstance.persona.disabled).toBeTrue();
    expect(f.componentInstance.idPersona.enabled).toBeTrue();
  });

  it('el documento va con su tipo: uno solo es un error del grupo', () => {
    enlace('crear persona nueva').click();
    f.componentInstance.persona.patchValue({ documento: '123' });
    f.detectChanges();
    expect(
      f.componentInstance.persona.hasError('documentoIncompleto'),
    ).toBeTrue();
    expect(el().textContent).toContain(
      'Indique el tipo y el número de documento',
    );
  });
});
