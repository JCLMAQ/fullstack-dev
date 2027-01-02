import { emptyUser, userFormData } from './user-form-data';
import { userDetailSchema } from './user-detail.schema';
import { UserPhones } from '@fe/phone';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatChip } from '@angular/material/chips';
import { MatNativeDateModule } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router } from '@angular/router';
import { Gender, Position, Title, UserWithBasicRelations } from '@db/prisma';
import { AddressForm } from '@fe/address';
import { LanguageDataService } from '@fe/services';
import { PreventReadonlyInteractionDirective, selectionOrder } from '@fe/shared';
import { DebugPanel, FieldError } from '@fe/signalform-utilities';
import { TranslatePipe } from '@ngx-translate/core';
import { UserStore } from '../store/user-store';

@Component({
  selector: 'lib-user-detail',
  imports: [
    FormField,
    FieldError,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
    MatToolbarModule,
    MatTabsModule,
    UserPhones,
    MatCardModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    MatDividerModule,
    MatSnackBarModule,
    MatSelectModule,
    MatCheckboxModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatMenuModule,
    PreventReadonlyInteractionDirective,
    TranslatePipe,
    // JsonPipe,
    DebugPanel,
    AddressForm,
    MatChip,
  ],
  templateUrl: './user-detail.html',
  styleUrl: './user-detail.scss',
})
export class UserDetail {
  protected readonly store = inject(UserStore);
  private readonly route = inject(ActivatedRoute);
  protected readonly initialTab = this.route.snapshot.queryParamMap.get('tab') === 'phones' ? 2 : 0;
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);

  // Form mode: 'view' | 'edit' | 'add'
  protected readonly mode = signal<'view' | 'edit' | 'add'>('view');
  protected readonly userData = signal(emptyUser());
  protected readonly order = selectionOrder(this.store, this.store.usersEntities, {
    selection: 'Ordre de sélection appliqué',
    sort: 'Ordre du tri appliqué',
    store: 'Ordre des enregistrements appliqué',
  });

  // Form with Angular Signal Forms
  protected readonly userForm = form(this.userData, userDetailSchema(this.mode));

  // Options for selects // TODO : get from Enum within Prisma or from backend service
  protected readonly titleOptions: Title[] = ['Mr', 'Mme', 'Dct'];
  protected readonly genderOptions: Gender[] = ['MALE', 'FEMELE', 'UNKNOWN', 'NONE'];
  protected readonly languageOptions = inject(LanguageDataService).getLanguagesSignal();
  protected readonly positionOptions: Position[] = ['Individual', 'Manager', 'Member', 'Secretary'];

  protected readonly isAdmin = computed(() => true); // TODO: Get from auth service
  constructor() {
    const { paramMap, queryParamMap } = this.route.snapshot;
    const id = paramMap.get('id') ?? this.store.usersEntities()[0]?.id;
    const mode = queryParamMap.get('mode') ?? paramMap.get('mode');
    if (mode === 'edit' || mode === 'add') this.mode.set(mode);
    if (id) this.store.setSelectedId(id);

    const adding = computed(() => this.mode() === 'add');
    effect(() => {
      const user = this.store.selectedItem() as UserWithBasicRelations | null;
      if (!user || adding()) return;
      const data = userFormData(user, this.languageOptions());
      untracked(() => {
        this.store.initNavButton(user.id);
        this.userForm().reset(data);
      });
    });
  }

  // CRUD Operations
  protected save(): void {
    if (!this.userForm().valid()) {
      this.snackBar.open('Veuillez corriger les erreurs du formulaire', 'OK', { duration: 3000 });
      this.userForm().focusBoundControl();
      return;
    }

    const formValue = this.userForm().value();
    const userId = formValue.id;

    if (!userId && this.mode() !== 'add') {
      this.snackBar.open('ID utilisateur manquant', 'OK', { duration: 3000 });
      return;
    }

    this.store.saveUser(formValue as any);
    this.snackBar.open('Utilisateur sauvegardé avec succès', 'OK', { duration: 3000 });
    this.mode.set('view');
  }

  protected cancel(): void {
    this.mode.set('view');
    this.restore();
  }

  private restore(): void {
    const user = this.store.selectedItem() as UserWithBasicRelations | null;
    if (user) this.userForm().reset(userFormData(user, this.languageOptions()));
  }

  protected remove(): void {
    const userId = this.userForm().value().id;
    if (userId && confirm('Êtes-vous sûr de vouloir supprimer définitivement cet utilisateur ?')) {
      this.store.hardDeleteUser({ id: userId });
      this.snackBar.open('Utilisateur supprimé', 'OK', { duration: 3000 });
      this.router.navigate(['/users']);
    }
  }

  protected virtualRemove(): void {
    const userId = this.userForm().value().id;
    if (userId && confirm('Êtes-vous sûr de vouloir désactiver cet utilisateur ?')) {
      this.store.softDeleteUser({ id: userId });
      this.snackBar.open('Utilisateur désactivé', 'OK', { duration: 3000 });
      this.router.navigate(['/users']);
    }
  }

  // Navigation between selected users - delegate to store
  protected first = () => this.store.first();
  protected previous = () => this.store.previous();
  protected next = () => this.store.next();
  protected last = () => this.store.last();

  protected goBack(): void {
    this.router.navigate(['/users']);
  }

  protected reset() {
    this.restore();
    this.userForm().focusBoundControl();
  }
}
