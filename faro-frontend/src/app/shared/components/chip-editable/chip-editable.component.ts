import { Component, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';

@Component({
  selector: 'app-chip-editable',
  imports: [MatIconModule, MatTooltipModule],
  templateUrl: './chip-editable.component.html',
  styleUrl: './chip-editable.component.scss',
})
export class ChipEditableComponent {
  readonly valor = input.required<string | number>();
  readonly tooltip = input('Editar');
  readonly disabled = input(false);
  readonly editar = output<void>();
}
