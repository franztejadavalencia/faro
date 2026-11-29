import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';

import { PantallaService } from '@services/sistema/pantalla.service';
import { ComboboxVariosComponent } from './combobox-varios.component';

/** D8: `app-combobox-varios` en el celular: casillas en el diálogo de selección y «Listo». */
interface Opcion {
  id: number;
  nombre: string;
  motivo?: string;
}

const OPCIONES: Opcion[] = [
  { id: 1, nombre: 'Ana' },
  { id: 2, nombre: 'Beto' },
  { id: 3, nombre: 'Carla', motivo: 'Sin contrato' },
  { id: 4, nombre: 'Diego' },
];

const esperar = (ms = 60) => new Promise((r) => setTimeout(r, ms));

@Component({
  imports: [ReactiveFormsModule, ComboboxVariosComponent],
  template: `
    <form [formGroup]="form">
      <app-combobox-varios
        formControlName="ids"
        label="Personal asignado"
        [options]="opciones"
        [displayWith]="display"
        [disabledReason]="motivo"
        [minimo]="minimo"
      />
    </form>
  `,
})
class AnfitrionVariosComponent {
  form = new FormGroup({
    ids: new FormControl<number[]>([], { nonNullable: true }),
  });
  opciones: Opcion[] = OPCIONES;
  minimo = 0;
  display = (o: Opcion) => o.nombre;
  motivo = (o: Opcion) => o.motivo ?? null;
}

describe('Combobox varios en el celular: casillas y «Listo» (D8)', () => {
  const celular = signal(true);
  let dialog: MatDialog;

  async function crear() {
    await TestBed.configureTestingModule({
      imports: [AnfitrionVariosComponent, MatDialogModule],
      providers: [
        provideSinAnimaciones(),
        {
          provide: PantallaService,
          useValue: { celular, angosta: signal(true) },
        },
      ],
    }).compileComponents();
    dialog = TestBed.inject(MatDialog);
    const fixture = TestBed.createComponent(AnfitrionVariosComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    return { fixture, anfitrion: fixture.componentInstance };
  }

  const $ = <E extends Element>(sel: string) =>
    document.querySelector(sel) as E | null;
  const $$ = (sel: string) => Array.from(document.querySelectorAll(sel));
  const campo = (f: { nativeElement: HTMLElement }) =>
    f.nativeElement.querySelector('mat-form-field') as HTMLElement;
  const marcadas = () =>
    $$('.selector-opcion[aria-selected="true"]').map((f) =>
      (f.textContent ?? '')
        .replace(/\s+/g, ' ')
        .replace('check_box', '')
        .trim(),
    );
  const tocar = (i: number) =>
    $$('.selector-opcion')[i].dispatchEvent(new Event('click'));
  const boton = (texto: string) =>
    $$('.selector-acciones button').find((b) =>
      (b.textContent ?? '').includes(texto),
    ) as HTMLButtonElement;

  async function abrir(f: {
    nativeElement: HTMLElement;
    detectChanges(): void;
  }) {
    campo(f).click();
    f.detectChanges();
    await esperar();
  }

  beforeEach(() => celular.set(true));
  afterEach(async () => {
    dialog?.closeAll();
    await esperar(80);
  });

  it('el campo es de solo lectura y un toque abre el diálogo con casillas, sin foco en el filtro', async () => {
    const { fixture } = await crear();
    const entrada = fixture.nativeElement.querySelector(
      'input',
    ) as HTMLInputElement;
    expect(entrada.readOnly).toBeTrue();
    await abrir(fixture);
    expect($('.selector-titulo-texto')?.textContent).toContain(
      'Personal asignado',
    );
    expect($$('.selector-casilla').length).toBe(4);
    expect(document.activeElement?.tagName).not.toBe('INPUT');
    expect($('.mat-mdc-autocomplete-panel')).toBeNull();
  });

  it('los elegidos se abren marcados; tocar marca y desmarca, y «Listo» aplica en el orden de elección', async () => {
    const { fixture, anfitrion } = await crear();
    anfitrion.form.controls.ids.setValue([4]);
    fixture.detectChanges();
    await abrir(fixture);
    expect(marcadas()).toEqual(['Diego']);

    tocar(0); // Ana
    tocar(1); // Beto
    tocar(0); // Ana otra vez: se desmarca
    fixture.detectChanges();
    expect(marcadas()).toEqual(['Beto', 'Diego']);
    // El dialogo sigue abierto mientras se marca.
    expect($('app-selector-dialog')).not.toBeNull();
    expect(anfitrion.form.controls.ids.value).toEqual([4]);

    boton('Listo').click();
    await esperar();
    fixture.detectChanges();
    expect($('app-selector-dialog')).toBeNull();
    // Lo que ya estaba conserva su lugar y lo nuevo va al final.
    expect(anfitrion.form.controls.ids.value).toEqual([4, 2]);
    expect(anfitrion.form.controls.ids.dirty).toBeTrue();
  });

  it('la X del título y «Cancelar» descartan los cambios', async () => {
    const { fixture, anfitrion } = await crear();
    await abrir(fixture);
    tocar(0);
    $<HTMLButtonElement>('.selector-titulo button')!.click();
    await esperar();
    expect(anfitrion.form.controls.ids.value).toEqual([]);

    await abrir(fixture);
    tocar(1);
    boton('Cancelar').click();
    await esperar();
    expect(anfitrion.form.controls.ids.value).toEqual([]);
  });

  it('CB4: una opción con motivo va en rojo, deshabilitada, con su motivo, y no se marca', async () => {
    const { fixture } = await crear();
    await abrir(fixture);
    const carla = $$('.selector-opcion')[2] as HTMLButtonElement;
    expect(carla.disabled).toBeTrue();
    expect(carla.textContent).toContain('Sin contrato');
    carla.click();
    expect(marcadas()).toEqual([]);
  });

  it('con `minimo`, «Listo» queda deshabilitado mientras haya menos elegidos y lo dice', async () => {
    const { fixture, anfitrion } = await crear();
    anfitrion.minimo = 2;
    fixture.detectChanges();
    await abrir(fixture);
    expect(boton('Listo').disabled).toBeTrue();
    expect($('.selector-minimo')?.textContent).toContain('al menos 2');

    tocar(0);
    tocar(1);
    fixture.detectChanges();
    expect(boton('Listo').disabled).toBeFalse();
    expect($('.selector-minimo')).toBeNull();
  });

  it('un id que no está entre las opciones (chip «No disponible») se conserva al aplicar', async () => {
    const { fixture, anfitrion } = await crear();
    anfitrion.form.controls.ids.setValue([99]);
    fixture.detectChanges();
    await abrir(fixture);
    tocar(0);
    boton('Listo').click();
    await esperar();
    expect(anfitrion.form.controls.ids.value).toEqual([99, 1]);
  });

  it('quitar un chip (su X) no abre el diálogo', async () => {
    const { fixture, anfitrion } = await crear();
    anfitrion.form.controls.ids.setValue([1, 2]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const quitar = fixture.nativeElement.querySelector(
      'button[matChipRemove]',
    ) as HTMLButtonElement;
    quitar.click();
    await esperar();
    fixture.detectChanges();
    expect($('app-selector-dialog')).toBeNull();
    expect(anfitrion.form.controls.ids.value).toEqual([2]);
  });

  it('desde 600 px el campo escribe y no abre el diálogo', async () => {
    celular.set(false);
    const { fixture } = await crear();
    const entrada = fixture.nativeElement.querySelector(
      'input',
    ) as HTMLInputElement;
    expect(entrada.readOnly).toBeFalse();
    campo(fixture).click();
    await esperar();
    expect($('app-selector-dialog')).toBeNull();
  });
});
