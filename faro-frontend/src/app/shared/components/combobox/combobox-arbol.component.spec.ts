import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { TestKey } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatAutocompleteHarness } from '@angular/material/autocomplete/testing';

import { ComboboxArbolComponent } from './combobox-arbol.component';
import {
  armarNodosArbol,
  ComboboxArbolNivel,
  ComboboxArbolNodo,
  filasDelArbol,
  indexarArbol,
} from './combobox-arbol.util';

/** Abre la lista con clic: el foco solo no la abre (SPEC-25 R2). */
const abrirConClic = async (a: MatAutocompleteHarness) => {
  await a.focus();
  await (await a.host()).click();
};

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
  sub?: string;
}

const COMPONENTES: Comp[] = [
  { id: 1, nombre: 'Obra gruesa', padre: null },
  { id: 2, nombre: 'Bloque A', padre: 1 },
  { id: 3, nombre: 'Acabados', padre: null },
  { id: 4, nombre: 'Sin ítems', padre: null },
];
const ITEMS: Item[] = [
  { id: 10, codigo: '1.1', descripcion: 'Excavación', comp: 2 },
  { id: 11, codigo: '1.2', descripcion: 'Muro de ladrillo', comp: 2 },
  {
    id: 12,
    codigo: '2.1',
    descripcion: 'Pintura',
    comp: 3,
    sub: 'Sin personal',
  },
  {
    id: 13,
    codigo: '1.3',
    descripcion: 'Cimiento',
    comp: 1,
    motivo: 'Cancelado',
  },
];

const armar = (nivel: ComboboxArbolNivel) =>
  armarNodosArbol<Comp, Item>(
    COMPONENTES,
    nivel === 'componente' ? [] : ITEMS,
    {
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
    },
  );

@Component({
  imports: [ReactiveFormsModule, ComboboxArbolComponent],
  template: `
    <form [formGroup]="form">
      <app-combobox-arbol
        formControlName="valor"
        label="Ítem"
        hint="Ayuda"
        [nodos]="nodos"
        [nivel]="nivel"
        [expandido]="expandido"
        [disabledReason]="motivo"
        [subtextWith]="subtexto"
        (opcionElegida)="elegidas.push($event)"
      />
    </form>
  `,
})
class AnfitrionArbolComponent {
  form = new FormGroup({
    valor: new FormControl<number | string | null>(null, Validators.required),
  });
  nivel: ComboboxArbolNivel = 'item';
  expandido = false;
  nodos: ComboboxArbolNodo<Comp | Item>[] = armar('item');
  elegidas: (Comp | Item | null)[] = [];
  motivo = (n: ComboboxArbolNodo<Comp | Item>) =>
    (n.origen as Item).motivo ?? null;
  subtexto = (n: ComboboxArbolNodo<Comp | Item>) =>
    (n.origen as Item).sub ?? '';
  get control() {
    return this.form.controls.valor;
  }
}

async function crear(configurar?: (a: AnfitrionArbolComponent) => void) {
  await TestBed.configureTestingModule({
    imports: [AnfitrionArbolComponent],
    providers: [provideSinAnimaciones()],
  }).compileComponents();
  const fixture: ComponentFixture<AnfitrionArbolComponent> =
    TestBed.createComponent(AnfitrionArbolComponent);
  configurar?.(fixture.componentInstance);
  fixture.detectChanges();
  await fixture.whenStable();
  const loader = TestbedHarnessEnvironment.loader(fixture);
  const auto = () => loader.getHarness(MatAutocompleteHarness);
  const textos = async () => {
    const opciones = await (await auto()).getOptions();
    return Promise.all(opciones.map((o) => o.getText()));
  };
  return { fixture, anfitrion: fixture.componentInstance, auto, textos };
}

describe('Combobox de árbol: util (SPEC-23 C)', () => {
  it('con nivel ítem quita los componentes sin ítems; con nivel componente ignora los ítems', () => {
    const conItems = indexarArbol(armar('item'), 'item');
    expect([...conItems.nodo.keys()].sort()).toEqual([
      'componente:1',
      'componente:2',
      'componente:3',
      'item:10',
      'item:11',
      'item:12',
      'item:13',
    ]);
    const soloComponentes = indexarArbol(armar('item'), 'componente');
    expect([...soloComponentes.nodo.keys()].sort()).toEqual([
      'componente:1',
      'componente:2',
      'componente:3',
      'componente:4',
    ]);
  });

  it('el id se repite entre componentes e ítems sin chocar', () => {
    const nodos = armarNodosArbol<Comp, Item>(
      [{ id: 1, nombre: 'C', padre: null }],
      [{ id: 1, codigo: 'x', descripcion: 'I', comp: 1 }],
      {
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
      },
    );
    const indice = indexarArbol(nodos, 'item');
    expect(indice.hijos.get('componente:1')).toEqual(['item:1']);
  });

  it('sin texto baja solo por los abiertos; con texto muestra coincidencias con antecesores', () => {
    const indice = indexarArbol(armar('item'), 'item');
    const sin = filasDelArbol(indice, new Set(['componente:1']), '');
    expect(sin.filas.map((f) => f.clave)).toEqual([
      'componente:1',
      'componente:2',
      'item:13',
      'componente:3',
    ]);
    const con = filasDelArbol(indice, new Set(), 'LADRILLO');
    expect(con.filas.map((f) => f.clave)).toEqual([
      'componente:1',
      'componente:2',
      'item:11',
    ]);
  });

  it('si coincide un componente se ve todo lo que contiene', () => {
    const indice = indexarArbol(armar('item'), 'item');
    const filas = filasDelArbol(indice, new Set(), 'bloque');
    expect(filas.filas.map((f) => f.clave)).toEqual([
      'componente:1',
      'componente:2',
      'item:10',
      'item:11',
    ]);
  });

  it('con texto, las ramas cerradas por el usuario se pliegan (R1)', () => {
    const indice = indexarArbol(armar('item'), 'item');
    const filas = filasDelArbol(
      indice,
      new Set(),
      'ladrillo',
      100,
      new Set(['componente:2']),
    );
    expect(filas.filas.map((f) => f.clave)).toEqual([
      'componente:1',
      'componente:2',
    ]);
    expect(filas.filas[1].abierto).toBeFalse();
  });

  it('corta en el tope (CB9)', () => {
    const indice = indexarArbol(armar('item'), 'item');
    const r = filasDelArbol(indice, new Set(['componente:1']), '', 2);
    expect(r.filas.length).toBe(2);
    expect(r.hayMas).toBeTrue();
  });
});

describe('Combobox de árbol (SPEC-23 C)', () => {
  it('al abrir, primer nivel abierto: raíces y sus hijos, sin los ítems de un subcomponente cerrado', async () => {
    const { auto, textos } = await crear();
    await abrirConClic(await auto());
    const t = (await textos()).join('|');
    expect(t).toContain('Obra gruesa');
    expect(t).toContain('Bloque A');
    expect(t).toContain('Cimiento');
    expect(t).toContain('Acabados');
    expect(t).toContain('Pintura');
    expect(t).not.toContain('Excavación');
    expect(t).not.toContain('Sin ítems');
  });

  it('elige un ítem: valor = id, emite el origen y el campo muestra código · texto con la ruta como ayuda', async () => {
    const { fixture, anfitrion, auto } = await crear();
    const a = await auto();
    await abrirConClic(a);
    await a.selectOption({ text: /Pintura/ });
    expect(anfitrion.control.value).toBe(12);
    expect(anfitrion.elegidas).toEqual([ITEMS[2]]);
    expect(await a.getValue()).toBe('2.1 · Pintura');
    fixture.detectChanges();
    const ayuda = fixture.nativeElement.querySelector('mat-hint').textContent;
    expect(ayuda).toContain('Acabados');
    expect(ayuda).toContain('Ayuda');
  });

  it('un componente (contexto) no se elige: se abre y el panel sigue abierto', async () => {
    const { anfitrion, auto, textos } = await crear();
    const a = await auto();
    await abrirConClic(a);
    await a.selectOption({ text: /Bloque A/ });
    await new Promise((r) => setTimeout(r, 0));
    expect(anfitrion.control.value).toBeNull();
    expect(anfitrion.elegidas).toEqual([]);
    expect(await a.isOpen()).toBeTrue();
    expect((await textos()).join('|')).toContain('Excavación');
  });

  it('la flecha de la fila abre y cierra sin elegir', async () => {
    const { fixture, anfitrion, auto, textos } = await crear();
    const a = await auto();
    await abrirConClic(a);
    const flecha = () =>
      Array.from(
        document.querySelectorAll<HTMLButtonElement>('.arbol-flecha'),
      ).find((b) =>
        b.closest('mat-option')?.textContent?.includes('Bloque A'),
      )!;
    flecha().click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect((await textos()).join('|')).toContain('Excavación');
    expect(await a.isOpen()).toBeTrue();
    flecha().click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect((await textos()).join('|')).not.toContain('Excavación');
    expect(anfitrion.control.value).toBeNull();
  });

  it('escribir filtra con antecesores, abiertos', async () => {
    const { auto, textos } = await crear();
    const a = await auto();
    await a.enterText('ladrillo');
    const t = await textos();
    expect(t.length).toBe(3);
    expect(t[0]).toContain('Obra gruesa');
    expect(t[1]).toContain('Bloque A');
    expect(t[2]).toContain('Muro de ladrillo');
  });

  it('R1: con texto, la flecha, el clic en el componente y ← cierran las ramas; escribir otra letra las vuelve a abrir', async () => {
    const { fixture, auto, textos } = await crear();
    const a = await auto();
    await a.enterText('ladrill');
    expect((await textos()).length).toBe(3);
    const flecha = () =>
      Array.from(
        document.querySelectorAll<HTMLButtonElement>('.arbol-flecha'),
      ).find((b) =>
        b.closest('mat-option')?.textContent?.includes('Bloque A'),
      )!;
    // Flecha.
    flecha().click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect((await textos()).join('|')).not.toContain('Muro');
    flecha().click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect((await textos()).join('|')).toContain('Muro');
    // Clic en el componente de contexto.
    await a.selectOption({ text: /Bloque A/ });
    await new Promise((r) => setTimeout(r, 0));
    expect((await textos()).join('|')).not.toContain('Muro');
    expect(await a.isOpen()).toBeTrue();
    // Otra letra: vuelve abierta.
    await a.enterText('o');
    expect((await textos()).join('|')).toContain('Muro');
    // ← sobre la fila activada con ↓.
    const host = await a.host();
    await host.sendKeys(TestKey.DOWN_ARROW);
    await host.sendKeys(TestKey.LEFT_ARROW);
    expect((await textos()).join('|')).not.toContain('Muro');
  });

  it('una opción con motivo se ve deshabilitada, con el motivo (CB4); la segunda línea informa', async () => {
    const { auto } = await crear();
    const a = await auto();
    await abrirConClic(a);
    const opciones = await a.getOptions();
    const textos = await Promise.all(opciones.map((o) => o.getText()));
    const cimiento = opciones[textos.findIndex((t) => t.includes('Cimiento'))];
    expect(await cimiento.isDisabled()).toBeTrue();
    expect(textos.find((t) => t.includes('Cimiento'))).toContain('Cancelado');
    expect(textos.find((t) => t.includes('Pintura'))).toContain('Sin personal');
  });

  it('CB2: escribir y salir sin elegir vuelve al valor anterior', async () => {
    const { anfitrion, auto } = await crear((a) => a.control.setValue(12));
    const a = await auto();
    expect(await a.getValue()).toBe('2.1 · Pintura');
    await abrirConClic(a);
    await a.clear();
    await a.enterText('xyz');
    await (await a.host()).sendKeys(TestKey.ESCAPE);
    expect(await a.getValue()).toBe('2.1 · Pintura');
    expect(anfitrion.control.value).toBe(12);
  });

  it('CB5: un valor fuera de los nodos se ve «No disponible»', async () => {
    const { auto } = await crear((a) => a.control.setValue(999));
    expect(await (await auto()).getValue()).toBe('No disponible');
  });

  it('con valor, abre la rama del elegido', async () => {
    const { auto, textos } = await crear((a) => a.control.setValue(10));
    await abrirConClic(await auto());
    expect((await textos()).join('|')).toContain('Excavación');
  });

  it('la X borra el valor y emite null (D4)', async () => {
    const { fixture, anfitrion } = await crear((a) => a.control.setValue(12));
    (
      fixture.nativeElement.querySelector(
        'button[aria-label="Limpiar"]',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(anfitrion.control.value).toBeNull();
    expect(anfitrion.elegidas).toEqual([null]);
  });

  it('nivel componente: se eligen componentes y los ítems no aparecen', async () => {
    const { anfitrion, auto, textos } = await crear((a) => {
      a.nivel = 'componente';
      a.nodos = armar('componente');
    });
    const a = await auto();
    await abrirConClic(a);
    const t = (await textos()).join('|');
    expect(t).toContain('Sin ítems');
    expect(t).not.toContain('Pintura');
    await a.selectOption({ text: /Acabados/ });
    expect(anfitrion.control.value).toBe(3);
    expect(anfitrion.elegidas).toEqual([COMPONENTES[2]]);
    expect(await a.getValue()).toBe('Acabados');
  });

  it('P3: con una fila activada por ↑/↓, → abre y ← cierra; sin fila activada mueven el cursor', async () => {
    const { auto, textos } = await crear();
    const a = await auto();
    await abrirConClic(a);
    const host = await a.host();
    // Sin ↑/↓ previo, → no abre nada (la fila activa es la que deja autoActiveFirstOption).
    await host.sendKeys(TestKey.RIGHT_ARROW);
    expect((await textos()).join('|')).not.toContain('Excavación');
    // Fila 2 = «Bloque A».
    await host.sendKeys(TestKey.DOWN_ARROW);
    await host.sendKeys(TestKey.RIGHT_ARROW);
    expect((await textos()).join('|')).toContain('Excavación');
    await host.sendKeys(TestKey.LEFT_ARROW);
    expect((await textos()).join('|')).not.toContain('Excavación');
  });

  it('P4: cada fila lleva aria-label con nombre, tipo, nivel y estado', async () => {
    const { auto } = await crear();
    const a = await auto();
    await abrirConClic(a);
    const etiquetas = Array.from(document.querySelectorAll('mat-option')).map(
      (o) => o.getAttribute('aria-label'),
    );
    expect(etiquetas).toContain('Obra gruesa, componente, nivel 1, abierto');
    expect(etiquetas).toContain('Bloque A, componente, nivel 2, cerrado');
    expect(etiquetas).toContain('2.1 · Pintura, item, nivel 2');
  });

  it('CB11: requerido vacío y tocado se ve en error', async () => {
    const { fixture, auto } = await crear();
    const a = await auto();
    await abrirConClic(a);
    await a.blur();
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('.mat-form-field-invalid'),
    ).not.toBeNull();
  });
});

describe('Combobox de árbol: nivel mixto (SPEC-25 A)', () => {
  const mixto = (a: AnfitrionArbolComponent) => {
    a.nivel = 'mixto';
    a.nodos = armar('mixto');
  };

  it('indexa componentes e ítems y conserva los componentes sin ítems (P2)', () => {
    const indice = indexarArbol(armar('mixto'), 'mixto');
    expect([...indice.nodo.keys()]).toContain('componente:4');
    expect([...indice.nodo.keys()]).toContain('item:10');
  });

  it('un componente se elige: valor = su clave, emite el origen y el panel se cierra', async () => {
    const { anfitrion, auto } = await crear(mixto);
    const a = await auto();
    await abrirConClic(a);
    await a.selectOption({ text: /Bloque A/ });
    expect(anfitrion.control.value).toBe('componente:2');
    expect(anfitrion.elegidas).toEqual([COMPONENTES[1]]);
    expect(await a.getValue()).toBe('Bloque A');
    expect(await a.isOpen()).toBeFalse();
  });

  it('un ítem se elige con su clave', async () => {
    const { anfitrion, auto } = await crear(mixto);
    const a = await auto();
    await abrirConClic(a);
    await a.selectOption({ text: /Pintura/ });
    expect(anfitrion.control.value).toBe('item:12');
    expect(await a.getValue()).toBe('2.1 · Pintura');
  });

  it('un componente sin ítems se ve y se elige (P2)', async () => {
    const { anfitrion, auto } = await crear(mixto);
    const a = await auto();
    await abrirConClic(a);
    await a.selectOption({ text: /Sin ítems/ });
    expect(anfitrion.control.value).toBe('componente:4');
  });

  it('un componente y un ítem con el mismo id no se confunden', async () => {
    const { anfitrion, auto } = await crear((a) => {
      a.nivel = 'mixto';
      a.nodos = armarNodosArbol<Comp, Item>(
        [{ id: 1, nombre: 'Componente uno', padre: null }],
        [{ id: 1, codigo: '9.9', descripcion: 'Ítem uno', comp: 1 }],
        {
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
        },
      );
      a.control.setValue('item:1');
    });
    const a = await auto();
    expect(await a.getValue()).toBe('9.9 · Ítem uno');
    await abrirConClic(a);
    await a.selectOption({ text: /Componente uno/ });
    expect(anfitrion.control.value).toBe('componente:1');
  });

  it('la X vuelve a null', async () => {
    const { fixture, anfitrion } = await crear((a) => {
      mixto(a);
      a.control.setValue('componente:2');
    });
    (
      fixture.nativeElement.querySelector(
        'button[aria-label="Limpiar"]',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(anfitrion.control.value).toBeNull();
    expect(anfitrion.elegidas).toEqual([null]);
  });

  it('una clave que no existe se ve «No disponible» (CB5)', async () => {
    const { auto } = await crear((a) => {
      mixto(a);
      a.control.setValue('item:999');
    });
    expect(await (await auto()).getValue()).toBe('No disponible');
  });
});

describe('Combobox de árbol: expandido (A11)', () => {
  const botones = () =>
    document.querySelectorAll('.arbol-panel button.arbol-flecha').length;

  it('con expandido todas las ramas están abiertas y las filas no tienen botón', async () => {
    const { auto, textos } = await crear((a) => {
      a.nivel = 'componente';
      a.nodos = armar('componente');
      a.expandido = true;
    });
    const a = await auto();
    await abrirConClic(a);
    expect((await textos()).length).toBe(4);
    expect((await textos()).join('|')).toContain('Bloque A');
    expect(botones()).toBe(0);
  });

  it('sin expandido las filas con hijos siguen con su botón (como Estructura)', async () => {
    const { auto } = await crear((a) => {
      a.nivel = 'componente';
      a.nodos = armar('componente');
    });
    const a = await auto();
    await abrirConClic(a);
    expect(botones()).toBeGreaterThan(0);
  });
});
