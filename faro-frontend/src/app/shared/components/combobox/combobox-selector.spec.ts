import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';

import { PantallaService } from '@services/sistema/pantalla.service';
import { ComboboxComponent } from './combobox.component';
import { COMBOBOX_TOPE_OPCIONES } from './combobox.util';

/**
 * D8: en el celular los combobox se eligen en un diálogo de selección a pantalla completa, sin teclado al abrir.
 * Estas pruebas simulan `celular` con un `PantallaService` falso; el panel de Material no se usa.
 */
interface Opcion {
  id: number;
  nombre: string;
  motivo?: string;
}

const OPCIONES: Opcion[] = [
  { id: 1, nombre: 'Árbol' },
  { id: 2, nombre: 'Banco' },
  { id: 3, nombre: 'Casa', motivo: 'Sin costeo' },
  { id: 4, nombre: 'Dedo' },
];

const esperar = (ms = 60) => new Promise((r) => setTimeout(r, ms));

@Component({
  imports: [ReactiveFormsModule, ComboboxComponent],
  template: `
    <form [formGroup]="form">
      <app-combobox
        formControlName="valor"
        label="Persona"
        hint="Ayuda del campo"
        [options]="opciones"
        [displayWith]="display"
        [disabledReason]="motivo"
        [busquedaExterna]="externa"
        (opcionElegida)="elegidas.push($event)"
        (textoEscrito)="escritos.push($event)"
      />
    </form>
  `,
})
class AnfitrionUnoComponent {
  form = new FormGroup({ valor: new FormControl<number | null>(null) });
  opciones: Opcion[] = OPCIONES;
  externa = false;
  elegidas: (Opcion | null)[] = [];
  escritos: string[] = [];
  display = (o: Opcion) => o.nombre;
  motivo = (o: Opcion) => o.motivo ?? null;
}

@Component({
  imports: [ReactiveFormsModule, ComboboxComponent],
  template: `
    <form [formGroup]="form">
      <app-combobox
        formControlName="valor"
        label="Persona"
        [options]="opciones"
        [displayWith]="display"
      >
        <ng-template #opcion let-o>
          <b class="plantilla-propia">{{ o.nombre }}!</b>
        </ng-template>
      </app-combobox>
    </form>
  `,
})
class AnfitrionPlantillaComponent {
  form = new FormGroup({ valor: new FormControl<number | null>(null) });
  opciones: Opcion[] = OPCIONES;
  display = (o: Opcion) => o.nombre;
}

describe('Combobox en el celular: diálogo de selección (D8)', () => {
  const celular = signal(true);
  let dialog: MatDialog;

  async function crear<A>(tipo: new () => A) {
    await TestBed.configureTestingModule({
      imports: [tipo, MatDialogModule],
      providers: [
        provideSinAnimaciones(),
        {
          provide: PantallaService,
          useValue: { celular, angosta: signal(true) },
        },
      ],
    }).compileComponents();
    dialog = TestBed.inject(MatDialog);
    const fixture = TestBed.createComponent(tipo);
    fixture.detectChanges();
    await fixture.whenStable();
    return { fixture, anfitrion: fixture.componentInstance };
  }

  const $ = <E extends Element>(sel: string) =>
    document.querySelector(sel) as E | null;
  const $$ = (sel: string) => Array.from(document.querySelectorAll(sel));
  const filas = () =>
    $$('.selector-opcion').map((f) =>
      (f.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
  const campo = (f: { nativeElement: HTMLElement }) =>
    f.nativeElement.querySelector('mat-form-field') as HTMLElement;
  const entrada = (f: { nativeElement: HTMLElement }) =>
    f.nativeElement.querySelector('input') as HTMLInputElement;

  async function abrir(f: {
    nativeElement: HTMLElement;
    detectChanges(): void;
  }) {
    campo(f).click();
    f.detectChanges();
    await esperar();
  }

  async function filtrar(texto: string) {
    const filtro = $<HTMLInputElement>('.selector-filtro input')!;
    filtro.value = texto;
    filtro.dispatchEvent(new Event('input'));
    await esperar(20);
  }

  beforeEach(() => celular.set(true));
  afterEach(async () => {
    dialog?.closeAll();
    await esperar(80);
  });

  it('el campo no abre el teclado: es de solo lectura y un toque abre el diálogo con el nombre del campo', async () => {
    const { fixture } = await crear(AnfitrionUnoComponent);
    expect(entrada(fixture).readOnly).toBeTrue();
    expect(entrada(fixture).getAttribute('inputmode')).toBe('none');

    await abrir(fixture);
    expect($('app-selector-dialog')).not.toBeNull();
    expect($('.selector-titulo-texto')?.textContent).toContain('Persona');
    expect($('.selector-contenido')?.classList).toContain('content-form');
    // Sin el panel de Material.
    expect($('.mat-mdc-autocomplete-panel')).toBeNull();
  });

  it('el filtro se abre SIN foco (el teclado sale solo al tocarlo)', async () => {
    const { fixture } = await crear(AnfitrionUnoComponent);
    await abrir(fixture);
    const filtro = $<HTMLInputElement>('.selector-filtro input')!;
    expect(document.activeElement).not.toBe(filtro);
    expect(document.activeElement?.tagName).not.toBe('INPUT');
  });

  it('lista las opciones, filtra sin tildes ni mayúsculas y avisa «Sin resultados»', async () => {
    const { fixture } = await crear(AnfitrionUnoComponent);
    await abrir(fixture);
    expect(filas().length).toBe(4);

    await filtrar('ARBOL');
    expect(filas()).toEqual(['Árbol']);

    await filtrar('zzz');
    expect(filas()).toEqual([]);
    expect($('.selector-aviso')?.textContent).toContain('Sin resultados');
  });

  it('un toque elige, cierra el diálogo y deja el valor, el texto y el aviso de la opción', async () => {
    const { fixture, anfitrion } = await crear(AnfitrionUnoComponent);
    await abrir(fixture);
    $$('.selector-opcion')[1].dispatchEvent(new Event('click'));
    await esperar();
    fixture.detectChanges();

    expect($('app-selector-dialog')).toBeNull();
    expect(anfitrion.form.controls.valor.value).toBe(2);
    expect(anfitrion.form.controls.valor.dirty).toBeTrue();
    expect(entrada(fixture).value).toBe('Banco');
    expect(anfitrion.elegidas.map((o) => o?.id)).toEqual([2]);
  });

  it('CB4: la opción con motivo va deshabilitada, con su motivo, y no se elige', async () => {
    const { fixture, anfitrion } = await crear(AnfitrionUnoComponent);
    await abrir(fixture);
    const casa = $$('.selector-opcion')[2] as HTMLButtonElement;
    expect(casa.disabled).toBeTrue();
    expect(casa.textContent).toContain('Sin costeo');
    casa.click();
    await esperar();
    expect($('app-selector-dialog')).not.toBeNull();
    expect(anfitrion.form.controls.valor.value).toBeNull();
  });

  it('el valor actual se abre marcado y a la vista, con el filtro vacío', async () => {
    const { fixture, anfitrion } = await crear(AnfitrionUnoComponent);
    anfitrion.form.controls.valor.setValue(4);
    fixture.detectChanges();
    await abrir(fixture);
    const marcadas = $$('.selector-fila-marcada');
    expect(marcadas.length).toBe(1);
    expect(marcadas[0].textContent).toContain('Dedo');
    expect($<HTMLInputElement>('.selector-filtro input')!.value).toBe('');
  });

  it('CB2: cerrar con la X del título no cambia el valor', async () => {
    const { fixture, anfitrion } = await crear(AnfitrionUnoComponent);
    anfitrion.form.controls.valor.setValue(1);
    fixture.detectChanges();
    await abrir(fixture);
    $<HTMLButtonElement>('.selector-titulo button')!.click();
    await esperar();
    expect($('app-selector-dialog')).toBeNull();
    expect(anfitrion.form.controls.valor.value).toBe(1);
    expect(anfitrion.form.controls.valor.touched).toBeTrue();
  });

  it('CB3: la X del campo limpia el valor sin abrir el diálogo', async () => {
    const { fixture, anfitrion } = await crear(AnfitrionUnoComponent);
    anfitrion.form.controls.valor.setValue(2);
    fixture.detectChanges();
    const x = fixture.nativeElement.querySelector(
      'button[aria-label="Limpiar"]',
    ) as HTMLButtonElement;
    x.click();
    await esperar();
    fixture.detectChanges();
    expect(anfitrion.form.controls.valor.value).toBeNull();
    expect($('app-selector-dialog')).toBeNull();
  });

  it('CB9: con más opciones que el tope, avisa «Escriba para ver más»', async () => {
    const { fixture, anfitrion } = await crear(AnfitrionUnoComponent);
    anfitrion.opciones = Array.from(
      { length: COMBOBOX_TOPE_OPCIONES + 20 },
      (_, i) => ({ id: i + 1, nombre: `Opción ${i + 1}` }),
    );
    fixture.detectChanges();
    await abrir(fixture);
    expect(filas().length).toBe(COMBOBOX_TOPE_OPCIONES);
    expect($$('.selector-aviso').map((a) => a.textContent)).toContain(
      'Escriba para ver más',
    );
  });

  it('muestra la ayuda del campo bajo el filtro', async () => {
    const { fixture } = await crear(AnfitrionUnoComponent);
    await abrir(fixture);
    expect($('.selector-filtro mat-hint')?.textContent).toContain(
      'Ayuda del campo',
    );
  });

  it('una opción con plantilla propia se dibuja con esa plantilla', async () => {
    const { fixture } = await crear(AnfitrionPlantillaComponent);
    await abrir(fixture);
    const propias = $$('.plantilla-propia').map((p) => p.textContent);
    expect(propias).toEqual(['Árbol!', 'Banco!', 'Casa!', 'Dedo!']);
  });

  describe('búsqueda en el servidor (busquedaExterna)', () => {
    it('lo escrito en el filtro llega a textoEscrito y no filtra la lista por su cuenta', async () => {
      const { fixture, anfitrion } = await crear(AnfitrionUnoComponent);
      anfitrion.externa = true;
      fixture.detectChanges();
      await abrir(fixture);
      await filtrar('sintesis');
      expect(anfitrion.escritos.at(-1)).toBe('sintesis');
      expect(filas().length).toBe(4);
    });

    it('si las opciones cambian con el diálogo abierto, la lista se actualiza en vivo', async () => {
      const { fixture, anfitrion } = await crear(AnfitrionUnoComponent);
      anfitrion.externa = true;
      fixture.detectChanges();
      await abrir(fixture);
      anfitrion.opciones = [{ id: 9, nombre: 'Del servidor' }];
      fixture.detectChanges();
      await esperar();
      expect(filas()).toEqual(['Del servidor']);
    });
  });

  it('desde 600 px no cambia: el campo escribe y no abre el diálogo', async () => {
    celular.set(false);
    const { fixture } = await crear(AnfitrionUnoComponent);
    expect(entrada(fixture).readOnly).toBeFalse();
    campo(fixture).click();
    await esperar();
    expect($('app-selector-dialog')).toBeNull();
  });
});
