import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';

import { PantallaService } from '@services/sistema/pantalla.service';
import { ComboboxArbolComponent } from './combobox-arbol.component';
import { armarNodosArbol, ComboboxArbolNodo } from './combobox-arbol.util';

/** D8: `app-combobox-arbol` en el celular: el árbol en el diálogo de selección. */
interface Comp {
  id: number;
  nombre: string;
  padre: number | null;
}
interface Item {
  id: number;
  codigo: string;
  descripcion: string;
  comp: number;
  motivo?: string;
}

const COMPONENTES: Comp[] = [
  { id: 1, nombre: 'Obra gruesa', padre: null },
  { id: 2, nombre: 'Bloque A', padre: 1 },
  { id: 3, nombre: 'Acabados', padre: null },
];
const ITEMS: Item[] = [
  { id: 10, codigo: '1.1', descripcion: 'Excavación', comp: 2 },
  { id: 11, codigo: '1.2', descripcion: 'Muro de ladrillo', comp: 2 },
  { id: 12, codigo: '2.1', descripcion: 'Pintura', comp: 3 },
  {
    id: 13,
    codigo: '1.3',
    descripcion: 'Cimiento',
    comp: 1,
    motivo: 'Cancelado',
  },
];

const nodos = () =>
  armarNodosArbol<Comp, Item>(COMPONENTES, ITEMS, {
    componente: {
      id: (c) => c.id,
      idPadre: (c) => c.padre,
      texto: (c) => c.nombre,
    },
    item: {
      id: (i) => i.id,
      idComponente: (i) => i.comp,
      codigo: (i) => i.codigo,
      texto: (i) => i.descripcion,
    },
  });

const esperar = (ms = 60) => new Promise((r) => setTimeout(r, ms));

@Component({
  imports: [ReactiveFormsModule, ComboboxArbolComponent],
  template: `
    <form [formGroup]="form">
      <app-combobox-arbol
        formControlName="valor"
        label="Ítem"
        nivel="item"
        [nodos]="nodos"
        [expandido]="expandido"
        [disabledReason]="motivo"
        (opcionElegida)="elegidos.push($event)"
      />
    </form>
  `,
})
class AnfitrionArbolComponent {
  form = new FormGroup({ valor: new FormControl<number | null>(null) });
  nodos: ComboboxArbolNodo<Comp | Item>[] = nodos();
  expandido = false;
  elegidos: unknown[] = [];
  motivo = (n: ComboboxArbolNodo<Comp | Item>) =>
    (n.origen as Item).motivo ?? null;
}

describe('Combobox árbol en el celular: el árbol en el diálogo (D8)', () => {
  const celular = signal(true);
  let dialog: MatDialog;

  async function crear() {
    await TestBed.configureTestingModule({
      imports: [AnfitrionArbolComponent, MatDialogModule],
      providers: [
        provideSinAnimaciones(),
        {
          provide: PantallaService,
          useValue: { celular, angosta: signal(true) },
        },
      ],
    }).compileComponents();
    dialog = TestBed.inject(MatDialog);
    const fixture = TestBed.createComponent(AnfitrionArbolComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    return { fixture, anfitrion: fixture.componentInstance };
  }

  const $ = <E extends Element>(sel: string) =>
    document.querySelector(sel) as E | null;
  const $$ = (sel: string) => Array.from(document.querySelectorAll(sel));
  const textosFilas = () =>
    $$('.selector-opcion').map((f) =>
      (f.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
  const campo = (f: { nativeElement: HTMLElement }) =>
    f.nativeElement.querySelector('mat-form-field') as HTMLElement;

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

  const flecha = (i: number) => $$('.selector-flecha')[i] as HTMLButtonElement;

  beforeEach(() => celular.set(true));
  afterEach(async () => {
    dialog?.closeAll();
    await esperar(80);
  });

  it('el campo es de solo lectura; al abrir se ve el primer nivel abierto, con flechas y sin foco en el filtro', async () => {
    const { fixture } = await crear();
    const entrada = fixture.nativeElement.querySelector(
      'input',
    ) as HTMLInputElement;
    expect(entrada.readOnly).toBeTrue();
    await abrir(fixture);
    expect($('.selector-titulo-texto')?.textContent).toContain('Ítem');
    // Las raíces abiertas: sus hijos se ven.
    const filas = textosFilas();
    ['Obra', 'Bloque', 'Cimiento', 'Acabados', 'Pintura'].forEach((t, k) =>
      expect(filas[k]).toContain(t),
    );
    expect(filas.length).toBe(5);
    expect($$('.selector-flecha').length).toBe(3);
    expect(document.activeElement?.tagName).not.toBe('INPUT');
  });

  it('las flechas abren y cierran las ramas sin elegir ni cerrar el diálogo', async () => {
    const { fixture, anfitrion } = await crear();
    await abrir(fixture);
    expect(textosFilas().some((t) => t.includes('Excavación'))).toBeFalse();
    flecha(1).click(); // Bloque A
    await esperar();
    expect(textosFilas().some((t) => t.includes('Excavación'))).toBeTrue();
    flecha(0).click(); // cierra Obra gruesa
    await esperar();
    expect(textosFilas().length).toBe(3);
    flecha(0).click(); // la vuelve a abrir
    await esperar();
    expect(textosFilas().some((t) => t.includes('Bloque A'))).toBeTrue();
    expect($('app-selector-dialog')).not.toBeNull();
    expect(anfitrion.form.controls.valor.value).toBeNull();
  });

  it('un componente de contexto no se elige: tocarlo lo cierra o lo abre y el diálogo sigue abierto', async () => {
    const { fixture, anfitrion } = await crear();
    await abrir(fixture);
    const antes = textosFilas().length;
    ($$('.selector-opcion')[0] as HTMLButtonElement).click(); // Obra gruesa
    await esperar();
    expect(textosFilas().length).toBeLessThan(antes);
    expect($('app-selector-dialog')).not.toBeNull();
    expect(anfitrion.form.controls.valor.value).toBeNull();
  });

  it('un toque en un ítem lo elige, cierra el diálogo y emite el origen', async () => {
    const { fixture, anfitrion } = await crear();
    await abrir(fixture);
    const pintura = $$('.selector-opcion').find((f) =>
      (f.textContent ?? '').includes('Pintura'),
    ) as HTMLButtonElement;
    pintura.click();
    await esperar();
    fixture.detectChanges();
    expect($('app-selector-dialog')).toBeNull();
    expect(anfitrion.form.controls.valor.value).toBe(12);
    expect((anfitrion.elegidos[0] as Item).descripcion).toBe('Pintura');
    expect(
      (fixture.nativeElement.querySelector('input') as HTMLInputElement).value,
    ).toContain('Pintura');
  });

  it('CB4: un ítem con motivo va en rojo, deshabilitado, con su motivo', async () => {
    const { fixture } = await crear();
    await abrir(fixture);
    const cimiento = $$('.selector-opcion').find((f) =>
      (f.textContent ?? '').includes('Cimiento'),
    ) as HTMLButtonElement;
    expect(cimiento.disabled).toBeTrue();
    expect(cimiento.textContent).toContain('Cancelado');
  });

  it('el filtro abre las ramas con coincidencias y muestra sus antecesores', async () => {
    const { fixture } = await crear();
    await abrir(fixture);
    await filtrar('excav');
    const filas = textosFilas();
    expect(filas.length).toBe(3);
    expect(filas[0]).toContain('Obra gruesa');
    expect(filas[1]).toContain('Bloque A');
    expect(filas[2]).toContain('Excavación');
    await filtrar('zzz');
    expect($('.selector-aviso')?.textContent).toContain('Sin resultados');
  });

  it('con un valor, se abre en su rama, marcado y a la vista', async () => {
    const { fixture, anfitrion } = await crear();
    anfitrion.form.controls.valor.setValue(11);
    fixture.detectChanges();
    await abrir(fixture);
    const marcadas = $$('.selector-fila-marcada');
    expect(marcadas.length).toBe(1);
    expect(marcadas[0].textContent).toContain('Muro de ladrillo');
  });

  it('con `expandido` todas las ramas van abiertas y sin flechas', async () => {
    const { fixture, anfitrion } = await crear();
    anfitrion.expandido = true;
    fixture.detectChanges();
    await abrir(fixture);
    expect($$('.selector-flecha').length).toBe(0);
    expect(textosFilas().some((t) => t.includes('Excavación'))).toBeTrue();
  });

  it('cerrar con la X del título no cambia el valor', async () => {
    const { fixture, anfitrion } = await crear();
    anfitrion.form.controls.valor.setValue(12);
    fixture.detectChanges();
    await abrir(fixture);
    $<HTMLButtonElement>('.selector-titulo button')!.click();
    await esperar();
    expect(anfitrion.form.controls.valor.value).toBe(12);
  });

  it('desde 600 px el campo escribe y no abre el diálogo', async () => {
    celular.set(false);
    const { fixture } = await crear();
    campo(fixture).click();
    await esperar();
    expect($('app-selector-dialog')).toBeNull();
  });
});
