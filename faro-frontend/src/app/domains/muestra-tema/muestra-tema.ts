import { Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';

/**
 * Página temporal (F1) para comprobar el tema M3, los tokens --faro-*, Manrope, Material
 * Symbols, Tailwind sin preflight y el datepicker con date-fns. F4 la reemplaza y la borra.
 */
@Component({
  selector: 'app-muestra-tema',
  imports: [
    MatButtonModule,
    MatCardModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
  ],
  templateUrl: './muestra-tema.html',
  styleUrl: './muestra-tema.scss',
})
export class MuestraTema {}
