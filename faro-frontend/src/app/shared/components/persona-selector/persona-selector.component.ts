import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  model,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  Observable,
  of,
  Subject,
  switchMap,
} from 'rxjs';

import { AvisoService } from '@services/sistema/aviso.service';
import { TipoDocumento } from '@shared/models/persona.model';
import { documentoCompleto } from '@shared/utils/persona-nueva.util';
import { ComboboxComponent } from '../combobox/combobox.component';
import { PersonaCamposComponent } from './persona-campos.component';

/** Mínimo de letras para buscar y espera tras la última tecla. */
export const MIN_LETRAS_BUSQUEDA = 2;
export const ESPERA_BUSQUEDA_MS = 300;

export type ModoPersona = 'existente' | 'nueva';

/** Lo que el selector necesita de una persona buscada; cada pantalla agrega lo suyo (`tieneUsuario`, `esProveedor`). */
export interface PersonaBase {
  idPersona: number;
  nombre: string;
  tipoDocumento: TipoDocumento | null;
  documento: string | null;
}

/** Validador del grupo de persona: el tipo y el número de documento van juntos o ninguno. */
export function personaCompleta(
  grupo: AbstractControl,
): ValidationErrors | null {
  const tipo = String(grupo.get('tipoDocumento')?.value ?? '');
  const documento = String(grupo.get('documento')?.value ?? '');
  return documentoCompleto(tipo, documento)
    ? null
    : { documentoIncompleto: true };
}

/**
 * Elegir la persona de un alta (V2b, extraído del formulario de usuarios, decisión 268): **buscar** una que
 * ya existe (combobox con búsqueda en el servidor, con espera y mínimo de letras; las que no se pueden elegir
 * salen deshabilitadas con su motivo) o **crearla en el mismo formulario** (decisión 43). Los controles son
 * del formulario de quien lo usa (`idPersona` y el grupo `persona`): cada modo activa solo los suyos. Con
 * `permitirJuridica` la persona nueva puede ser una empresa (en usuarios no: siempre natural).
 */
@Component({
  selector: 'app-persona-selector',
  imports: [
    ComboboxComponent,
    MatButtonModule,
    MatIconModule,
    PersonaCamposComponent,
    ReactiveFormsModule,
  ],
  templateUrl: './persona-selector.component.html',
  styleUrl: './persona-selector.component.scss',
})
export class PersonaSelectorComponent<T extends PersonaBase> implements OnInit {
  private readonly aviso = inject(AvisoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly busqueda = new Subject<string>();

  readonly idPersona = input.required<FormControl<number | null>>();
  /** Grupo de la persona nueva: nombre, paterno, materno, tipoDocumento, documento, correo, telefono (y `tipo`). */
  readonly persona = input.required<FormGroup>();
  readonly buscarPersonas = input.required<(q: string) => Observable<T[]>>();
  /** Con texto, la persona sale deshabilitada con ese motivo («Ya tiene un usuario»). */
  readonly motivo = input<(p: T) => string | null>(() => null);
  readonly permitirJuridica = input(false);
  readonly modo = model<ModoPersona>('existente');

  protected readonly resultados = signal<T[]>([]);
  protected readonly personaElegida = signal<T | null>(null);

  /** Lo elegido va siempre entre las opciones, para que el campo pueda mostrarlo. */
  protected readonly opciones = computed(() => {
    const elegida = this.personaElegida();
    const lista = this.resultados();
    return elegida && !lista.some((p) => p.idPersona === elegida.idPersona)
      ? [elegida, ...lista]
      : lista;
  });

  protected readonly nombrePersona = (p: T): string => p.nombre;
  protected readonly idDePersona = (p: T): unknown => p.idPersona;
  protected readonly detallePersona = (p: T): string =>
    [
      p.documento && `${p.tipoDocumento ?? ''} ${p.documento}`.trim(),
      (p as { correo?: string | null }).correo,
    ]
      .filter(Boolean)
      .join(' · ');
  protected readonly motivoPersona = (p: T): string | null => this.motivo()(p);

  ngOnInit(): void {
    this.busqueda
      .pipe(
        debounceTime(ESPERA_BUSQUEDA_MS),
        distinctUntilChanged(),
        switchMap((q) =>
          q.trim().length < MIN_LETRAS_BUSQUEDA
            ? of<T[]>([])
            : this.buscarPersonas()(q.trim()).pipe(
                catchError((error: unknown) => {
                  this.aviso.errorApi(error, 'No se pudo buscar');
                  return of<T[]>([]);
                }),
              ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((lista) => this.resultados.set(lista));
    this.aplicarModo(this.modo());
  }

  protected buscar(texto: string): void {
    this.busqueda.next(texto);
  }

  protected alElegirPersona(persona: T | null): void {
    this.personaElegida.set(persona);
  }

  protected cambiarModo(modo: ModoPersona): void {
    this.aplicarModo(modo);
  }

  /** Alterna entre buscar una persona y crearla: cada modo activa solo lo suyo. */
  private aplicarModo(modo: ModoPersona): void {
    this.modo.set(modo);
    const idPersona = this.idPersona();
    const persona = this.persona();
    const nombre = persona.controls['nombre'];
    if (modo === 'existente') {
      persona.disable();
      persona.reset();
      idPersona.enable();
      idPersona.setValidators(Validators.required);
    } else {
      idPersona.reset(null);
      this.personaElegida.set(null);
      idPersona.clearValidators();
      idPersona.disable();
      persona.enable();
      nombre.setValidators([Validators.required, Validators.maxLength(200)]);
      // `reset()` del modo anterior deja el tipo vacío: una persona nueva es natural salvo que se elija otra cosa.
      const tipo = persona.controls['tipo'];
      if (tipo && !tipo.value) tipo.setValue('NATURAL');
    }
    idPersona.updateValueAndValidity();
    nombre.updateValueAndValidity();
  }
}
