import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { HarnessLoader, TestKey } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatAutocompleteHarness } from '@angular/material/autocomplete/testing';

import { ComboboxComponent } from './combobox.component';
import { ComboboxVariosComponent } from './combobox-varios.component';
import { ComboboxArbolComponent } from './combobox-arbol.component';
import { armarNodosArbol } from './combobox-arbol.util';

interface Opcion {
  id: number;
  nombre: string;
}
const OPCIONES: Opcion[] = [
  { id: 1, nombre: 'Árbol' },
  { id: 2, nombre: 'Banco' },
  { id: 3, nombre: 'Casa' },
];
const NODOS = armarNodosArbol<Opcion, Opcion>(
  [{ id: 1, nombre: 'Obra gruesa' }],
  [{ id: 10, nombre: 'Excavación' }],
  {
    componente: {
      id: (c) => c.id,
      idPadre: () => null,
      texto: (c) => c.nombre,
    },
    item: {
      id: (i) => i.id,
      idComponente: () => 1,
      codigo: () => '1.1',
      texto: (i) => i.nombre,
    },
  },
);

/** Los tres combobox, uno debajo del otro. */
@Component({
  imports: [
    ReactiveFormsModule,
    ComboboxComponent,
    ComboboxVariosComponent,
    ComboboxArbolComponent,
  ],
  template: `
    <app-combobox
      [formControl]="uno"
      [options]="opciones"
      [displayWith]="display"
    />
    <app-combobox-varios
      [formControl]="varios"
      [options]="opciones"
      [displayWith]="display"
    />
    <app-combobox-arbol [formControl]="arbol" [nodos]="nodos" />
  `,
})
class AnfitrionTresComponent {
  uno = new FormControl<number | null>(2);
  varios = new FormControl<number[]>([]);
  arbol = new FormControl<number | null>(10);
  opciones = OPCIONES;
  nodos = NODOS;
  display = (o: Opcion) => o.nombre;
}

/** Diálogo cuyo primer campo es un combobox con valor (Registrar asistencia). */
@Component({
  imports: [ReactiveFormsModule, ComboboxComponent],
  template: `
    <app-combobox
      [formControl]="campo"
      [options]="opciones"
      [displayWith]="display"
    />
  `,
})
class DialogoConComboboxComponent {
  campo = new FormControl<number | null>(2);
  opciones = OPCIONES;
  display = (o: Opcion) => o.nombre;
}

@Component({ template: '' })
class AbreDialogoComponent {
  readonly dialog = inject(MatDialog);
}

describe('Combobox: el foco no despliega la lista (SPEC-25 R2)', () => {
  let loader: HarnessLoader;
  let autos: MatAutocompleteHarness[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AnfitrionTresComponent],
      providers: [provideSinAnimaciones()],
    }).compileComponents();
    const fixture = TestBed.createComponent(AnfitrionTresComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    loader = TestbedHarnessEnvironment.loader(fixture);
    autos = await loader.getAllHarnesses(MatAutocompleteHarness);
  });

  it('en los tres, enfocar no abre y un clic (con el foco ya puesto) abre', async () => {
    expect(autos.length).toBe(3);
    for (const a of autos) {
      await a.focus();
      expect(await a.isFocused()).toBeTrue();
      expect(await a.isOpen()).toBeFalse();
      await (await a.host()).click();
      expect(await a.isOpen()).toBeTrue();
      await (await a.host()).sendKeys(TestKey.ESCAPE);
      expect(await a.isOpen()).toBeFalse();
    }
  });

  it('escribir abre y filtra', async () => {
    const [uno] = autos;
    await uno.clear();
    await uno.enterText('cas');
    expect(await uno.isOpen()).toBeTrue();
    const opciones = await uno.getOptions();
    expect(await Promise.all(opciones.map((o) => o.getText()))).toEqual([
      'Casa',
    ]);
  });

  it('↓ y Alt+↓ abren', async () => {
    const [uno, varios] = autos;
    await uno.focus();
    await (await uno.host()).sendKeys(TestKey.DOWN_ARROW);
    expect(await uno.isOpen()).toBeTrue();
    await varios.focus();
    await (await varios.host()).sendKeys({ alt: true }, TestKey.DOWN_ARROW);
    expect(await varios.isOpen()).toBeTrue();
  });
});

describe('Combobox en un diálogo con autoFocus (SPEC-25 R2)', () => {
  it('el combobox con valor recibe el foco y queda cerrado', async () => {
    await TestBed.configureTestingModule({
      imports: [AbreDialogoComponent, DialogoConComboboxComponent],
      providers: [provideSinAnimaciones()],
    }).compileComponents();
    const fixture = TestBed.createComponent(AbreDialogoComponent);
    fixture.componentInstance.dialog.open(DialogoConComboboxComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 50));
    const raiz = TestbedHarnessEnvironment.documentRootLoader(fixture);
    const a = await raiz.getHarness(MatAutocompleteHarness);
    expect(await a.isFocused()).toBeTrue();
    expect(await a.isOpen()).toBeFalse();
    expect(await a.getValue()).toBe('Banco');
  });
});
