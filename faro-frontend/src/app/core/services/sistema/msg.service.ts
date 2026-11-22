import { Injectable } from '@angular/core';

/**
 * Mensajes genéricos de SIAP-Dev con los **mismos nombres** de getter, para que el código que se
 * porta en F3–F6 compile igual. Sin los de dominio de SIAP (Sección, Frente, APU, Plantilla) ni
 * los de archivos. Un mensaje propio de una pantalla va en la pantalla.
 */
@Injectable({ providedIn: 'root' })
export class MsgService {
  private readonly message = {
    infoLoading: 'Cargando...',
    infoSaving: 'Guardando...',
    infoUpdating: 'Actualizando...',
    infoDeleting: 'Eliminando...',
    success: 'Operación realizada con éxito',
    successCopy: 'Copiado al portapapeles',
    successLoading: 'Datos cargados con éxito',
    successLogin: 'Bienvenido',
    successAdd: 'Registro agregado con éxito',
    successUpdate: 'Registro actualizado con éxito',
    successDelete: 'Registro eliminado con éxito',

    error: 'Ocurrió un error al realizar la operación',
    errorCopy: 'Ocurrió un error al copiar al portapapeles',
    errorLoading: 'Ocurrió un error al cargar los datos',
    errorAdd: 'Ocurrió un error al agregar el registro',
    errorUpdate: 'Ocurrió un error al actualizar el registro',
    errorDelete: 'Ocurrió un error al eliminar el registro',
    errorDeleteWithData:
      'No se puede eliminar el registro: tiene datos relacionados',
    errorSessionExpired: 'Su sesión ha expirado. Vuelva a iniciar sesión.',
    errorForm: 'Por favor, complete los campos requeridos',
    errorDuplicate: 'El registro ya existe',

    confirm: '¿Está seguro de realizar esta acción?',
    confirmExit: '¿Está seguro de salir sin guardar los cambios?',
    confirmAdd: '¿Está seguro de agregar este registro?',
    confirmUpdate: '¿Está seguro de guardar los cambios?',
    confirmDelete: '¿Está seguro de eliminar este registro?',
    confirmTitle: 'Confirmación',
    okButton: 'Aceptar',
    cancelButton: 'Cancelar',
  };

  get loading() {
    return this.message.infoLoading;
  }
  get saving() {
    return this.message.infoSaving;
  }
  get updating() {
    return this.message.infoUpdating;
  }
  get deleting() {
    return this.message.infoDeleting;
  }
  get success() {
    return this.message.success;
  }
  get copied() {
    return this.message.successCopy;
  }
  get loaded() {
    return this.message.successLoading;
  }
  get loged() {
    return this.message.successLogin;
  }
  get added() {
    return this.message.successAdd;
  }
  get updated() {
    return this.message.successUpdate;
  }
  get deleted() {
    return this.message.successDelete;
  }
  get error() {
    return this.message.error;
  }
  get errorCopy() {
    return this.message.errorCopy;
  }
  get errorLoading() {
    return this.message.errorLoading;
  }
  get errorAdd() {
    return this.message.errorAdd;
  }
  get errorUpdate() {
    return this.message.errorUpdate;
  }
  get errorDelete() {
    return this.message.errorDelete;
  }
  get errorDeleteWithData() {
    return this.message.errorDeleteWithData;
  }
  get errorSessionExpired() {
    return this.message.errorSessionExpired;
  }
  get errorForm() {
    return this.message.errorForm;
  }
  get errorDuplicate() {
    return this.message.errorDuplicate;
  }
  get confirm() {
    return this.message.confirm;
  }
  get confirmExit() {
    return this.message.confirmExit;
  }
  get confirmAdd() {
    return this.message.confirmAdd;
  }
  get confirmUpdate() {
    return this.message.confirmUpdate;
  }
  get confirmDelete() {
    return this.message.confirmDelete;
  }
  get confirmTitle() {
    return this.message.confirmTitle;
  }
  get okButton() {
    return this.message.okButton;
  }
  get cancelButton() {
    return this.message.cancelButton;
  }

  errPermission(accion: string) {
    return `No tiene permiso para ${accion}`;
  }
}
