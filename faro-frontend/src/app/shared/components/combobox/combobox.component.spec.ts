import { Component, effect, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { provideSinAnimaciones } from '../../../../testing/sin-animaciones';
import { HarnessLoader, TestKey } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatAutocompleteHarness } from '@angular/material/autocomplete/testing';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';

import { ComboboxComponent } from './combobox.component';
import { ComboboxVariosComponent } from './combobox-varios.component';
import { filtrarOpciones } from './combobox.util';

/** Abre la lista con clic: el foco solo no la abre (SPEC-25 R2). */
const abrirConClic = async (a: MatAutocompleteHarness) => {
  await a.focus();
  await (await a.host()).click();
};

interface Opcion {
  id: number;
  nombre: string;
  motivo?: string;
  alerta?: string;
}

const OPCIONES: Opcion[] = [
  { id: 1, nombre: 'Árbol' },
  { id: 2, nombre: 'Banco' },
  { id: 3, nombre: 'Casa', motivo: 'Sin costeo' },
  { id: 4, nombre: 'Dedo', alerta: 'Sin contrato' },
];

@Component({
  imports: [ReactiveFormsModule, ComboboxComponent],
  template: `
    <form [formGroup]="form">
      <app-combobox
        formControlName="valor"
        label="Persona"
        [options]="opciones"
        [displayWith]="display"
        [disabledReason]="motivo"
        [subtextWith]="subtexto"
        [optionClass]="clase"
        [placeholder]="placeholder"
        [clearable]="clearable"
        (opcionElegida)="elegidas.push($event)"
      />
    </form>
  `,
})
class AnfitrionUnoComponent {
  form = new FormGroup({ valor: new FormControl<number | null>(null) });
  opciones: Opcion[] = OPCIONES;
  placeholder = '';
  clearable = true;
  elegidas: (Opcion | null)[] = [];
  display = (o: Opcion) => o.nombre;
  motivo = (o: Opcion) => o.motivo ?? null;
  subtexto = (o: Opcion) => o.alerta ?? '';
  clase = (o: Opcion) => (o.alerta ? 'opcion-alerta' : '');
  get control() {
    return this.form.controls.valor;
  }
}

@Component({
  imports: [ReactiveFormsModule, ComboboxComponent],
  template: `
    <app-combobox
      [formControl]="control"
      [options]="nuevas()"
      [displayWith]="display"
    />
  `,
})
class AnfitrionA1Component {
  control = new FormControl<number | null>(2);
  llamadas = 0;
  display = (o: Opcion) => o.nombre;
  /** Un arreglo nuevo en cada detección de cambios (la causa de A1). */
  nuevas(): Opcion[] {
    this.llamadas++;
    return OPCIONES.slice(0, 2);
  }
}

@Component({
  imports: [ReactiveFormsModule, ComboboxVariosComponent],
  template: `
    <app-combobox-varios
      [formControl]="control"
      label="Unidades"
      [options]="opciones"
      [displayWith]="display"
      [chipWith]="corto"
      [disabledReason]="motivo"
      [minimo]="minimo"
    />
  `,
})
class AnfitrionVariosComponent {
  control = new FormControl<number[]>([], {
    nonNullable: true,
    validators: Validators.required,
  });
  opciones: Opcion[] = OPCIONES;
  minimo = 0;
  display = (o: Opcion) => o.nombre;
  corto = (o: Opcion) => o.nombre.slice(0, 2);
  motivo = (o: Opcion) => o.motivo ?? null;
}

@Component({
  imports: [ReactiveFormsModule, ComboboxComponent, ComboboxVariosComponent],
  template: `
    <form [formGroup]="form" (ngSubmit)="enviado = true">
      <app-combobox
        formControlName="uno"
        label="Uno"
        [options]="opciones"
        [displayWith]="display"
      />
      <app-combobox-varios
        formControlName="varios"
        label="Varios"
        [options]="opciones"
        [displayWith]="display"
      />
      <button type="submit">Guardar</button>
    </form>
  `,
})
class AnfitrionEnvioComponent {
  form = new FormGroup({
    uno: new FormControl<number | null>(null, Validators.required),
    varios: new FormControl<number[]>([], {
      nonNullable: true,
      validators: Validators.required,
    }),
  });
  enviado = false;
  opciones: Opcion[] = OPCIONES;
  display = (o: Opcion) => o.nombre;
}

@Component({
  imports: [ReactiveFormsModule, ComboboxComponent, ComboboxVariosComponent],
  template: `
    <app-combobox
      [formControl]="uno"
      [options]="opciones"
      [displayWith]="display"
      hint="Ayuda uno"
      appearance="outline"
    />
    <app-combobox-varios
      [formControl]="varios"
      [options]="opciones"
      [displayWith]="display"
      hint="Ayuda varios"
    />
  `,
})
class AnfitrionAyudaComponent {
  uno = new FormControl<number | null>(null);
  varios = new FormControl<number[]>([], { nonNullable: true });
  opciones: Opcion[] = OPCIONES;
  display = (o: Opcion) => o.nombre;
}

@Component({
  imports: [ReactiveFormsModule, ComboboxComponent, ComboboxVariosComponent],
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
    <app-combobox
      [formControl]="uno"
      [options]="opciones"
      [displayWith]="display"
      subscriptSizing="dynamic"
    />
  `,
})
class AnfitrionSubtextoComponent {
  uno = new FormControl<number | null>(null);
  varios = new FormControl<number[]>([], { nonNullable: true });
  opciones: Opcion[] = OPCIONES;
  display = (o: Opcion) => o.nombre;
}

/** Un padre que escribe el formulario dentro de un `effect`, como Registro (SPEC-23 7.1). */
@Component({
  imports: [ReactiveFormsModule, ComboboxComponent, ComboboxVariosComponent],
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
  `,
})
class AnfitrionEffectComponent {
  uno = new FormControl<number | null>(null);
  varios = new FormControl<number[]>([], { nonNullable: true });
  opciones: Opcion[] = OPCIONES;
  corridas = 0;
  disparo = signal(0);
  display = (o: Opcion) => o.nombre;
  constructor() {
    effect(() => {
      this.disparo();
      this.corridas++;
      this.uno.setValue(2);
      this.varios.setValue([1]);
      this.uno.disable();
      this.uno.enable();
    });
  }
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function crear<A>(tipo: new () => A, configurar?: (a: A) => void) {
  await TestBed.configureTestingModule({
    imports: [tipo],
    providers: [provideSinAnimaciones()],
  }).compileComponents();
  const fixture = TestBed.createComponent(tipo);
  configurar?.(fixture.componentInstance);
  fixture.detectChanges();
  await fixture.whenStable();
  return {
    fixture,
    anfitrion: fixture.componentInstance,
    loader: TestbedHarnessEnvironment.loader(fixture),
  };
}

const textos = async (auto: MatAutocompleteHarness) =>
  Promise.all((await auto.getOptions()).map((o) => o.getText()));

describe('ComboboxComponent (SPEC-22)', () => {
  let fixture: ComponentFixture<AnfitrionUnoComponent>;
  let anfitrion: AnfitrionUnoComponent;
  let loader: HarnessLoader;

  async function iniciar(configurar?: (a: AnfitrionUnoComponent) => void) {
    ({ fixture, anfitrion, loader } = await crear(
      AnfitrionUnoComponent,
      configurar,
    ));
  }

  const entrada = () =>
    fixture.nativeElement.querySelector('input') as HTMLInputElement;
  const botonX = () =>
    fixture.nativeElement.querySelector(
      'button[aria-label="Limpiar"]',
    ) as HTMLButtonElement | null;
  const estable = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const auto = () => loader.getHarness(MatAutocompleteHarness);

  describe('CB1 abrir, filtrar y elegir', () => {
    beforeEach(() => iniciar());

    it('un clic abre la lista completa, sin escribir', async () => {
      const a = await auto();
      await abrirConClic(a);
      expect(await a.isOpen()).toBeTrue();
      expect((await a.getOptions()).length).toBe(4);
    });

    it('teclear solo filtra (sin tildes ni mayúsculas) y no cambia el control', async () => {
      const a = await auto();
      await a.enterText('ARBOL');
      expect(await textos(a)).toEqual(['Árbol']);
      expect(anfitrion.control.value).toBeNull();
    });

    it('elegir con clic fija el id, el texto y marca el control', async () => {
      const a = await auto();
      await a.enterText('ban');
      await a.selectOption({ text: 'Banco' });
      await estable();
      expect(anfitrion.control.value).toBe(2);
      expect(anfitrion.control.dirty).toBeTrue();
      expect(entrada().value).toBe('Banco');
    });

    it('CB10: Enter elige la primera opción activa (autoActiveFirstOption)', async () => {
      const a = await auto();
      await a.enterText('ban');
      await (await a.host()).sendKeys(TestKey.ENTER);
      await estable();
      expect(anfitrion.control.value).toBe(2);
      expect(entrada().value).toBe('Banco');
    });
  });

  describe('CB2 salir sin elegir', () => {
    beforeEach(() => iniciar((a) => a.control.setValue(2)));

    it('con clic afuera vuelve al texto del valor y no lo cambia', async () => {
      await estable();
      const a = await auto();
      await a.enterText('xyz');
      await a.blur();
      document.body.click();
      await estable();
      expect(await a.isOpen()).toBeFalse();
      expect(entrada().value).toBe('Banco');
      expect(anfitrion.control.value).toBe(2);
    });

    it('con Esc vuelve al texto del valor', async () => {
      await estable();
      const a = await auto();
      await a.enterText('xy');
      await (await a.host()).sendKeys(TestKey.ESCAPE);
      await estable();
      expect(entrada().value).toBe('Banco');
      expect(anfitrion.control.value).toBe(2);
    });

    it('abrir y cerrar sin tocar nada no cambia el valor ni lo marca', async () => {
      await estable();
      const a = await auto();
      await abrirConClic(a);
      await a.blur();
      document.body.click();
      await estable();
      expect(anfitrion.control.value).toBe(2);
      expect(anfitrion.control.dirty).toBeFalse();
      expect(entrada().value).toBe('Banco');
    });

    it('perder el foco hacia el panel no es salir: la opción se elige', async () => {
      await estable();
      const a = await auto();
      await (await a.host()).clear();
      await a.enterText('ár');
      entrada().dispatchEvent(new FocusEvent('blur'));
      await estable();
      expect(await a.isOpen()).toBeTrue();
      expect(await textos(a)).toEqual(['Árbol']);
      await a.selectOption({ text: 'Árbol' });
      await estable();
      expect(anfitrion.control.value).toBe(1);
    });
  });

  describe('CB3 X y vacío con significado', () => {
    it('la X limpia valor y texto y emite null', async () => {
      await iniciar((a) => a.control.setValue(2));
      await estable();
      botonX()!.click();
      await estable();
      expect(anfitrion.control.value).toBeNull();
      expect(entrada().value).toBe('');
      expect(anfitrion.elegidas).toEqual([null]);
    });

    it('con texto escrito y sin valor la X borra el texto', async () => {
      await iniciar();
      expect(botonX()).toBeNull();
      const a = await auto();
      await a.enterText('xy');
      await estable();
      botonX()!.click();
      await estable();
      expect(entrada().value).toBe('');
      expect(anfitrion.elegidas).toEqual([]);
    });

    it('vacío muestra el placeholder con la etiqueta arriba', async () => {
      await iniciar((a) => (a.placeholder = 'Todos'));
      expect(entrada().placeholder).toBe('Todos');
      expect(
        fixture.nativeElement.querySelector('.mdc-floating-label--float-above'),
      ).not.toBeNull();
    });

    it('clearable=false no muestra la X', async () => {
      await iniciar((a) => {
        a.clearable = false;
        a.control.setValue(2);
      });
      await estable();
      expect(botonX()).toBeNull();
    });

    it('después de la X, al reabrir ninguna opción queda marcada', async () => {
      await iniciar();
      const a = await auto();
      await a.enterText('ban');
      await a.selectOption({ text: 'Banco' });
      await estable();
      botonX()!.click();
      await estable();
      await a.blur();
      await abrirConClic(a);
      const marcadas = await Promise.all(
        (await a.getOptions()).map((o) => o.isSelected()),
      );
      expect(marcadas.some(Boolean)).toBeFalse();
    });
  });

  describe('CB4 opciones en rojo', () => {
    beforeEach(() => iniciar());

    it('con motivo: visible, con el motivo, deshabilitada y no se elige', async () => {
      const a = await auto();
      await abrirConClic(a);
      const [casa] = await a.getOptions({ text: /Casa/ });
      expect(await casa.getText()).toContain('Sin costeo');
      expect(await casa.isDisabled()).toBeTrue();
      expect(await (await casa.host()).hasClass('opcion-alerta')).toBeTrue();
      await casa.click();
      await estable();
      expect(anfitrion.control.value).toBeNull();
    });

    it('rojo elegible: optionClass + subtextWith, y se elige', async () => {
      const a = await auto();
      await abrirConClic(a);
      const [dedo] = await a.getOptions({ text: /Dedo/ });
      expect(await dedo.getText()).toContain('Sin contrato');
      expect(await dedo.isDisabled()).toBeFalse();
      expect(await (await dedo.host()).hasClass('opcion-alerta')).toBeTrue();
      await dedo.click();
      await estable();
      expect(anfitrion.control.value).toBe(4);
    });
  });

  describe('CB5 valor fuera de las opciones', () => {
    it('con opciones cargadas muestra «No disponible» en rojo y no borra el valor', async () => {
      await iniciar((a) => a.control.setValue(99));
      await estable();
      expect(entrada().value).toBe('No disponible');
      expect(entrada().classList).toContain('combobox-no-disponible');
      expect(anfitrion.control.value).toBe(99);
    });

    it('con la lista vacía (carga en curso) queda vacío, y al llegar las opciones muestra el texto', async () => {
      await iniciar((a) => {
        a.opciones = [];
        a.control.setValue(2);
      });
      await estable();
      expect(entrada().value).toBe('');
      expect(entrada().classList).not.toContain('combobox-no-disponible');
      anfitrion.opciones = OPCIONES;
      await estable();
      expect(entrada().value).toBe('Banco');
    });
  });

  it('CB6: sin resultados, una línea no elegible', async () => {
    await iniciar();
    const a = await auto();
    await a.enterText('zzz');
    const opciones = await a.getOptions();
    expect(opciones.length).toBe(1);
    expect(await opciones[0].getText()).toBe('Sin resultados');
    expect(await opciones[0].isDisabled()).toBeTrue();
  });

  it('CB8: bloqueado es solo lectura y sin X', async () => {
    await iniciar((a) => a.control.setValue(2));
    anfitrion.control.disable();
    await estable();
    expect(entrada().disabled).toBeTrue();
    expect(botonX()).toBeNull();
    anfitrion.control.enable();
    await estable();
    expect(entrada().disabled).toBeFalse();
  });

  it('CB9: pinta 100 opciones como máximo y avisa que hay más', async () => {
    await iniciar((a) => {
      a.opciones = Array.from({ length: 150 }, (_, i) => ({
        id: i + 1,
        nombre: `Persona ${i + 1}`,
      }));
    });
    const a = await auto();
    await abrirConClic(a);
    const todas = await textos(a);
    expect(todas.length).toBe(101);
    expect(todas[100]).toBe('Escriba para ver más');
    await a.enterText('Persona 14');
    expect((await textos(a)).length).toBe(11);
  });

  it('CB10: el campo tiene el rol combobox', async () => {
    await iniciar();
    expect(entrada().getAttribute('role')).toBe('combobox');
  });

  describe('CB11 el padre y el formulario', () => {
    it('si el padre limpia el valor al elegir (sin teclear), el campo queda vacío', async () => {
      await iniciar((a) =>
        a.control.valueChanges.subscribe((id) => {
          if (id != null) a.control.setValue(null, { emitEvent: false });
        }),
      );
      const a = await auto();
      await abrirConClic(a);
      await a.selectOption({ text: 'Banco' });
      await estable();
      expect(anfitrion.control.value).toBeNull();
      expect(entrada().value).toBe('');
      expect(anfitrion.elegidas.length).toBe(1);
    });

    it('salir marca el control como tocado y el requerido se ve en error', async () => {
      await iniciar((a) => a.control.setValidators(Validators.required));
      await estable();
      const campo = fixture.nativeElement.querySelector('mat-form-field');
      expect(campo.classList).not.toContain('mat-form-field-invalid');
      const a = await auto();
      await abrirConClic(a);
      await a.blur();
      document.body.click();
      await estable();
      expect(anfitrion.control.touched).toBeTrue();
      expect(campo.classList).toContain('mat-form-field-invalid');
      expect(entrada().required).toBeTrue();
    });

    it('setValue y reset se reflejan sin emitir opcionElegida', async () => {
      await iniciar();
      anfitrion.control.setValue(1);
      await estable();
      expect(entrada().value).toBe('Árbol');
      anfitrion.control.reset();
      await estable();
      expect(entrada().value).toBe('');
      expect(anfitrion.elegidas).toEqual([]);
    });

    it('opcionElegida emite el objeto elegido', async () => {
      await iniciar();
      const a = await auto();
      await a.enterText('ban');
      await a.selectOption({ text: 'Banco' });
      expect(anfitrion.elegidas).toEqual([OPCIONES[1]]);
    });
  });

  it('A1: una referencia nueva en [options] en cada pasada no repite la detección de cambios', async () => {
    const { fixture: f, anfitrion: a } = await crear(AnfitrionA1Component);
    f.autoDetectChanges();
    await esperar(100);
    expect(
      (f.nativeElement.querySelector('input') as HTMLInputElement).value,
    ).toBe('Banco');
    a.llamadas = 0;
    await esperar(300);
    expect(a.llamadas).toBe(0);
  });
});

describe('ComboboxVariosComponent (SPEC-22)', () => {
  let fixture: ComponentFixture<AnfitrionVariosComponent>;
  let anfitrion: AnfitrionVariosComponent;
  let loader: HarnessLoader;

  async function iniciar(configurar?: (a: AnfitrionVariosComponent) => void) {
    ({ fixture, anfitrion, loader } = await crear(
      AnfitrionVariosComponent,
      configurar,
    ));
  }

  const estable = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const chips = (): HTMLElement[] =>
    Array.from(fixture.nativeElement.querySelectorAll('mat-chip-row'));
  const quitar = () =>
    fixture.nativeElement.querySelectorAll('button[matChipRemove]');
  const entrada = () =>
    fixture.nativeElement.querySelector('input') as HTMLInputElement;

  it('CB7: chips con X, la lista excluye lo elegido y el campo queda vacío', async () => {
    await iniciar();
    const a = await loader.getHarness(MatAutocompleteHarness);
    await a.enterText('ban');
    await a.selectOption({ text: 'Banco' });
    await estable();
    expect(anfitrion.control.value).toEqual([2]);
    expect(entrada().value).toBe('');
    // Material devuelve el foco al campo al elegir: se reabre con un clic.
    await (await a.host()).click();
    expect(await textos(a)).not.toContain('Banco');
    await a.selectOption({ text: 'Árbol' });
    await estable();
    expect(anfitrion.control.value).toEqual([2, 1]);
    expect(chips().map((c) => c.textContent!.trim())).toEqual([
      jasmine.stringContaining('Ba'),
      jasmine.stringContaining('Ár'),
    ]);
    expect(quitar().length).toBe(2);
  });

  it('la X del chip lo quita y marca el control como tocado', async () => {
    await iniciar((a) => a.control.setValue([1, 2]));
    await estable();
    (quitar()[0] as HTMLButtonElement).click();
    await estable();
    expect(anfitrion.control.value).toEqual([2]);
    expect(anfitrion.control.touched).toBeTrue();
  });

  it('minimo: con esa cantidad de chips o menos no hay X', async () => {
    await iniciar((a) => {
      a.minimo = 1;
      a.control.setValue([1]);
    });
    await estable();
    expect(chips().length).toBe(1);
    expect(quitar().length).toBe(0);
  });

  it('CB4: una opción con motivo no se agrega', async () => {
    await iniciar();
    const a = await loader.getHarness(MatAutocompleteHarness);
    await abrirConClic(a);
    const [casa] = await a.getOptions({ text: /Casa/ });
    expect(await casa.isDisabled()).toBeTrue();
    await casa.click();
    await estable();
    expect(anfitrion.control.value).toEqual([]);
  });

  it('CB5: un id fuera de las opciones es un chip «No disponible» en rojo con X; sin opciones, no hay chips', async () => {
    await iniciar((a) => a.control.setValue([2, 99]));
    await estable();
    expect(chips().length).toBe(2);
    expect(chips()[1].textContent).toContain('No disponible');
    expect(chips()[1].classList).toContain('combobox-chip-no-disponible');
    expect(quitar().length).toBe(2);
    anfitrion.opciones = [];
    await estable();
    expect(chips().length).toBe(0);
  });

  it('CB8: bloqueado, sin campo ni X en los chips', async () => {
    await iniciar((a) => a.control.setValue([1]));
    anfitrion.control.disable();
    await estable();
    expect(entrada().hidden).toBeTrue();
    expect(quitar().length).toBe(0);
  });

  it('CB11: requerido vacío y tocado se ve en error', async () => {
    await iniciar();
    const a = await loader.getHarness(MatAutocompleteHarness);
    await abrirConClic(a);
    await a.blur();
    document.body.click();
    await estable();
    expect(anfitrion.control.touched).toBeTrue();
    expect(
      fixture.nativeElement.querySelector('mat-form-field').classList,
    ).toContain('mat-form-field-invalid');
  });
});

describe('Combobox al enviar el formulario (SPEC-22 R1)', () => {
  it('uno y varios obligatorios sin tocar se ven en error al enviar', async () => {
    const { fixture, anfitrion } = await crear(AnfitrionEnvioComponent);
    const campos = (): HTMLElement[] =>
      Array.from(fixture.nativeElement.querySelectorAll('mat-form-field'));
    expect(
      campos().some((c) => c.classList.contains('mat-form-field-invalid')),
    ).toBeFalse();
    (
      fixture.nativeElement.querySelector('button') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(anfitrion.enviado).toBeTrue();
    expect(anfitrion.form.controls.uno.touched).toBeFalse();
    expect(campos().length).toBe(2);
    for (const campo of campos()) {
      expect(campo.classList).toContain('mat-form-field-invalid');
    }
  });
});

describe('Combobox: hint y appearance (SPEC-22 C)', () => {
  it('hint se ve bajo el campo y appearance llega al mat-form-field', async () => {
    const { fixture } = await crear(AnfitrionAyudaComponent);
    const ayudas = Array.from(
      fixture.nativeElement.querySelectorAll(
        '.mat-mdc-form-field-hint-wrapper',
      ),
    ).map((e) => (e as HTMLElement).textContent!.trim());
    expect(ayudas).toEqual(['Ayuda uno', 'Ayuda varios']);
    const campos = fixture.nativeElement.querySelectorAll('mat-form-field');
    expect(campos[0].classList).toContain('mat-form-field-appearance-outline');
    expect(campos[1].classList).toContain('mat-form-field-appearance-fill');
  });
});

describe('Combobox: subscriptSizing (SPEC-22 R2)', () => {
  const dinamicos = (fixture: ComponentFixture<AnfitrionSubtextoComponent>) =>
    Array.from(
      fixture.nativeElement.querySelectorAll(
        '.mat-mdc-form-field-subscript-wrapper',
      ) as NodeListOf<HTMLElement>,
    ).map((e) =>
      e.classList.contains('mat-mdc-form-field-subscript-dynamic-size'),
    );

  it('fixed por defecto (reserva el espacio, como un matInput) y dynamic con la entrada', async () => {
    const { fixture } = await crear(AnfitrionSubtextoComponent);
    expect(dinamicos(fixture)).toEqual([false, false, true]);
  });

  it('sin entrada toma el valor de MAT_FORM_FIELD_DEFAULT_OPTIONS', async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
          useValue: { subscriptSizing: 'dynamic' },
        },
      ],
    });
    const { fixture } = await crear(AnfitrionSubtextoComponent);
    expect(dinamicos(fixture)).toEqual([true, true, true]);
  });
});

describe('filtrarOpciones (SPEC-22)', () => {
  const display = (o: Opcion) => o.nombre;
  const id = (o: Opcion) => o.id;

  it('filtra sin tildes ni mayúsculas', () => {
    expect(
      filtrarOpciones(OPCIONES, 'CASA', display, id).visibles.map(id),
    ).toEqual([3]);
    expect(
      filtrarOpciones(OPCIONES, 'arb', display, id).visibles.map(id),
    ).toEqual([1]);
  });

  it('excluye los ids pedidos y corta en el tope', () => {
    const r = filtrarOpciones(OPCIONES, '', display, id, new Set([1, 2]), 1);
    expect(r.visibles.map(id)).toEqual([3]);
    expect(r.hayMas).toBeTrue();
  });
});

describe('Combobox dentro de un effect del padre (SPEC-23 7.1)', () => {
  it('setValue, enable y disable del padre no hacen que el effect siga al combobox: teclear no lo repite', async () => {
    const { fixture, anfitrion, loader } = await crear(
      AnfitrionEffectComponent,
    );
    // Segunda corrida, ya con los combobox creados (como al recargar Registro).
    anfitrion.disparo.set(1);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(anfitrion.corridas).toBe(2);
    const autos = await loader.getAllHarnesses(MatAutocompleteHarness);
    for (const a of autos) {
      await (await a.host()).clear();
      await a.enterText('ca');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(await a.getValue()).toBe('ca');
    }
    expect(anfitrion.corridas).toBe(2);
    expect(anfitrion.uno.value).toBe(2);
    expect(anfitrion.varios.value).toEqual([1]);
  });
});

@Component({
  imports: [ReactiveFormsModule, ComboboxComponent],
  template: `
    <form [formGroup]="form">
      <app-combobox
        formControlName="valor"
        label="Correlativo"
        [options]="opciones"
        [displayWith]="display"
        [busquedaExterna]="true"
        (textoEscrito)="escritos.push($event)"
      />
    </form>
  `,
})
class AnfitrionExternoComponent {
  form = new FormGroup({ valor: new FormControl<number | null>(null) });
  // Lo que devolvió el servidor: la síntesis coincide, el número no.
  opciones: Opcion[] = [
    { id: 1, nombre: 'AMA 001/2026' },
    { id: 2, nombre: 'AMA 002/2026' },
  ];
  escritos: string[] = [];
  display = (o: Opcion) => o.nombre;
}

describe('ComboboxComponent con búsqueda externa (SPEC-45 R7)', () => {
  let anfitrion: AnfitrionExternoComponent;
  let loader: HarnessLoader;

  beforeEach(async () => {
    ({ anfitrion, loader } = await crear(AnfitrionExternoComponent));
  });

  it('avisa lo que se escribe, en cada tecla', async () => {
    const a = await loader.getHarness(MatAutocompleteHarness);
    await a.enterText('repuestos');
    expect(anfitrion.escritos.at(-1)).toBe('repuestos');
    expect(anfitrion.escritos.length).toBeGreaterThan(0);
  });

  it('no vuelve a filtrar las opciones por el texto escrito (ya vienen filtradas por el servidor)', async () => {
    const a = await loader.getHarness(MatAutocompleteHarness);
    await a.enterText('texto que no está en el número');
    expect(await textos(a)).toEqual(['AMA 001/2026', 'AMA 002/2026']);
  });
});
