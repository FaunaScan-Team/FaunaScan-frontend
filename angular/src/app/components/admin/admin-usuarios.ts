import {AfterViewInit, Component, OnInit, ViewChild, inject, signal} from '@angular/core';
import {DatePipe} from '@angular/common';
import {FormBuilder, FormGroup, ReactiveFormsModule} from '@angular/forms';
import {ActivatedRoute, RouterLink} from '@angular/router';
import {MatTableDataSource, MatTableModule} from '@angular/material/table';
import {MatPaginator, MatPaginatorModule} from '@angular/material/paginator';
import {MatSort, MatSortModule} from '@angular/material/sort';
import {MatDialog} from '@angular/material/dialog';
import {MatSnackBar} from '@angular/material/snack-bar';
import {AuthService} from '../../servicios/auth.service';
import {AdminUsuariosService} from '../../servicios/admin-usuarios.service';
import {UsuarioDTO} from '../../models/usuario-dto';
import {DialogoConfirmar} from './dialogo-confirmar';

// Gestión de usuarios (/admin/usuarios): listar, activar o desactivar y eliminar cuentas
@Component({
  selector: 'app-admin-usuarios',
  imports: [DatePipe, ReactiveFormsModule, RouterLink, MatTableModule, MatPaginatorModule, MatSortModule],
  templateUrl: './admin-usuarios.html',
  styleUrl: './admin.css',
})
export class AdminUsuarios implements OnInit, AfterViewInit {
  adminUsuariosService: AdminUsuariosService = inject(AdminUsuariosService);
  authService: AuthService = inject(AuthService);
  dialog: MatDialog = inject(MatDialog);
  snackBar: MatSnackBar = inject(MatSnackBar);
  ruta: ActivatedRoute = inject(ActivatedRoute);
  fb: FormBuilder = inject(FormBuilder);

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;

  columnas: string[] = ['nombre', 'correo', 'nombreRol', 'fechaRegistro', 'urlCredencial', 'estado', 'acciones'];
  dataSource = new MatTableDataSource<UsuarioDTO>([]);
  usuarios: UsuarioDTO[] = [];
  filtroForm: FormGroup;
  error = signal('');
  procesandoId = signal(0);

  constructor() {
    this.filtroForm = this.fb.group({
      texto: [''],
      rol: [''],
    });
  }

  ngOnInit(): void {
    this.filtroForm.valueChanges.subscribe(() => this.filtrar());

    // Desde el panel: /admin/usuarios?buscar=correo
    const buscar = this.ruta.snapshot.queryParamMap.get('buscar');
    if (buscar) {
      this.filtroForm.patchValue({texto: buscar});
    }
    this.cargar();
  }

  ngAfterViewInit(): void {
    this.dataSource.paginator = this.paginator;
    this.dataSource.sort = this.sort;
  }

  cargar(): void {
    this.adminUsuariosService.list().subscribe({
      next: data => {
        this.usuarios = data;
        this.filtrar();
      },
      error: () => this.error.set('No se pudieron cargar los usuarios desde la API.'),
    });
  }

  // El rol se filtra en la lista y el texto con el filtro de MatTableDataSource (busca en todas las columnas)
  filtrar(): void {
    const rol = this.filtroForm.value.rol;
    this.dataSource.data = rol ? this.usuarios.filter(u => u.nombreRol === rol) : this.usuarios;
    this.dataSource.filter = this.filtroForm.value.texto.trim().toLowerCase();
  }

  nombreRol(rol: string): string {
    if (rol === 'ROLE_ADMIN') return 'Administrador';
    if (rol === 'ROLE_INVESTIGADOR') return 'Investigador';
    return 'Voluntario';
  }

  // El administrador no puede desactivarse ni eliminarse a sí mismo
  esYo(usuario: UsuarioDTO): boolean {
    return usuario.idUsuario === this.authService.idUsuario();
  }

  cambiarEstado(usuario: UsuarioDTO): void {
    const activar = !usuario.estado;
    const dialogo = this.dialog.open(DialogoConfirmar, {
      data: activar
        ? {titulo: 'Activar cuenta', mensaje: usuario.nombre + ' podrá volver a iniciar sesión.', boton: 'Activar'}
        : {titulo: 'Desactivar cuenta', mensaje: 'El usuario no podrá iniciar sesión hasta que lo actives de nuevo.', boton: 'Desactivar'},
    });
    dialogo.afterClosed().subscribe(acepto => {
      if (!acepto) return;
      this.procesandoId.set(usuario.idUsuario);
      this.adminUsuariosService.cambiarEstado(usuario.idUsuario, activar).subscribe({
        next: actualizado => {
          this.usuarios = this.usuarios.map(u => u.idUsuario === actualizado.idUsuario ? actualizado : u);
          this.filtrar();
          this.procesandoId.set(0);
          this.snackBar.open(activar ? 'Cuenta activada' : 'Cuenta desactivada', 'Cerrar', {duration: 3000});
        },
        error: () => {
          this.procesandoId.set(0);
          this.snackBar.open('No se pudo cambiar el estado de la cuenta.', 'Cerrar', {duration: 4000});
        },
      });
    });
  }

  // Voluntario que subió su credencial: está pidiendo ser investigador (HU-31)
  pideSerInvestigador(usuario: UsuarioDTO): boolean {
    return usuario.nombreRol === 'ROLE_VOLUNTARIO' && usuario.urlCredencial != null && usuario.urlCredencial !== '';
  }

  // Reemplaza en la lista al usuario que devolvió la API
  actualizarEnLista(actualizado: UsuarioDTO): void {
    this.usuarios = this.usuarios.map(u => u.idUsuario === actualizado.idUsuario ? actualizado : u);
    this.filtrar();
  }

  aprobarInvestigador(usuario: UsuarioDTO): void {
    const dialogo = this.dialog.open(DialogoConfirmar, {
      data: {
        titulo: 'Aprobar como investigador',
        mensaje: 'Revisaste la credencial de ' + usuario.nombre + ' ' + usuario.apellido +
          '. Pasará a ser investigador y podrá validar avistamientos al volver a iniciar sesión.',
        boton: 'Aprobar',
      },
    });
    dialogo.afterClosed().subscribe(acepto => {
      if (!acepto) return;
      this.procesandoId.set(usuario.idUsuario);
      this.adminUsuariosService.aprobarInvestigador(usuario.idUsuario).subscribe({
        next: actualizado => {
          this.actualizarEnLista(actualizado);
          this.procesandoId.set(0);
          this.snackBar.open(usuario.nombre + ' ahora es investigador', 'Cerrar', {duration: 4000});
        },
        error: () => {
          this.procesandoId.set(0);
          this.snackBar.open('No se pudo aprobar al usuario.', 'Cerrar', {duration: 4000});
        },
      });
    });
  }

  restablecerContrasena(usuario: UsuarioDTO): void {
    const dialogo = this.dialog.open(DialogoConfirmar, {
      data: {
        titulo: 'Restablecer contraseña',
        mensaje: 'Se generará una contraseña temporal para ' + usuario.correo + '. La contraseña anterior dejará de funcionar.',
        boton: 'Restablecer',
      },
    });
    dialogo.afterClosed().subscribe(acepto => {
      if (!acepto) return;
      this.procesandoId.set(usuario.idUsuario);
      this.adminUsuariosService.restablecerContrasena(usuario.idUsuario).subscribe({
        next: data => {
          this.procesandoId.set(0);
          usuario.solicitudRestablecimiento = false;
          this.actualizarEnLista(usuario);
          // Solo el admin ve la clave: se la entrega al usuario por un medio seguro
          this.dialog.open(DialogoConfirmar, {
            data: {
              titulo: 'Contraseña temporal generada',
              mensaje: 'Entrégale a ' + usuario.nombre + ' esta contraseña: ' + data.contrasenaTemporal +
                ' . Al iniciar sesión deberá cambiarla en Mi perfil.',
              boton: 'Entendido',
              soloAviso: true,
            },
          });
        },
        error: () => {
          this.procesandoId.set(0);
          this.snackBar.open('No se pudo restablecer la contraseña.', 'Cerrar', {duration: 4000});
        },
      });
    });
  }

  eliminar(usuario: UsuarioDTO): void {
    const dialogo = this.dialog.open(DialogoConfirmar, {
      data: {
        titulo: 'Eliminar usuario',
        mensaje: 'Se eliminará la cuenta de ' + usuario.nombre + ' ' + usuario.apellido + '. Esta acción no se puede deshacer.',
        boton: 'Eliminar',
      },
    });
    dialogo.afterClosed().subscribe(acepto => {
      if (!acepto) return;
      this.procesandoId.set(usuario.idUsuario);
      this.adminUsuariosService.delete(usuario.idUsuario).subscribe({
        next: () => {
          this.usuarios = this.usuarios.filter(u => u.idUsuario !== usuario.idUsuario);
          this.filtrar();
          this.procesandoId.set(0);
          this.snackBar.open('Usuario eliminado', 'Cerrar', {duration: 3000});
        },
        error: err => {
          this.procesandoId.set(0);
          // 409: tiene avistamientos u otros registros; conviene desactivarlo
          this.snackBar.open(err.status === 409
            ? 'No se puede eliminar: el usuario tiene registros. Desactívalo en su lugar.'
            : 'No se pudo eliminar el usuario.', 'Cerrar', {duration: 5000});
        },
      });
    });
  }
}
