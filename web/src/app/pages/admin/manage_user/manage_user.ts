import { CommonModule, DOCUMENT } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, ElementRef, OnInit, ViewChild, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';

import { PlaceholderBannerAdminComponent } from '../../../placeholders/banner/placeholder-banner-admin';
import { AdminAuthService } from '../../../services/admin-auth.service';
import { eitherContactRequired } from '../../../shared/either-contact-required';
import { ApproverType, toApproverType } from '../../../shared/event-approver';
import { scrollToFirstValidationError } from '../../../shared/form-validation-scroll';
import { sanitizePhilippineContactNumber } from '../../../shared/philippine-contact-number';
import { PopupMessageComponent } from '../../../shared/popup/popup-message';
import { PopupService } from '../../../shared/popup/popup.service';
import { VALIDATION_MESSAGES } from '../../../shared/validation-messages';
import { VALIDATION_PATTERNS } from '../../../shared/validation-patterns';
import { environment } from '../../../../environments/environment';

interface DataManagementPageRecord {
  code: string;
  name: string;
}

interface CountryOption {
  id: number;
  country_name: string;
}

interface AdminUserDetails {
  /** The VID the user logs in with, or "admin". */
  login_vid: string;
  email: string;
  nickname: string | null;
  first_name: string | null;
  middle_name: string | null;
  last_name: string | null;
  suffix: string | null;
  is_active: boolean;
  is_admin: boolean;
  manage_all_data: boolean;
  manage_data_codes: string[];
  // "Add to Member List": the member this user is kept in sync with (only sent by the user details endpoint).
  add_to_member_list?: boolean;
  /** The VID of the linked member: for everybody but the built-in admin the same as the login VID. */
  vid?: string;
  country_id?: number | null;
  country_name?: string | null;
  division?: string;
  is_pilot?: boolean;
  is_atc?: boolean;
  is_staff?: boolean;
  approver_type?: ApproverType;
  can_edit_on_approval?: boolean;
  show_in_contacts?: boolean;
  role_title?: string;
  role_description?: string;
  contact_email?: string;
  contact_number?: string;
}

interface AdminUserSummary extends AdminUserDetails {
  login_name?: string | null;
}

const ADMIN_USERS_API = `${environment.apiUrl.replace(/\/$/, '')}/admin-users`;
const VID_PATTERN = /^\d{3,10}$/;
const REPLICATE_SEARCH_DEBOUNCE_MS = 300;
const REPLICATE_MAX_RESULTS = 10;

@Component({
  selector: 'app-manage-user',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, PlaceholderBannerAdminComponent, PopupMessageComponent],
  templateUrl: './manage_user.html',
  styleUrls: ['./manage_user.css', './manage_user-fields.css'],
})
export class ManageUserComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AdminAuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly title = inject(Title);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);
  private readonly popups = inject(PopupService);
  private readonly document = inject(DOCUMENT);
  readonly requiredFieldMessage = VALIDATION_MESSAGES.required;
  readonly invalidSuffixMessage = VALIDATION_MESSAGES.invalidSuffixShort;
  readonly invalidVidMessage = VALIDATION_MESSAGES.invalidVid;
  readonly suffixPattern = new RegExp(VALIDATION_PATTERNS.suffix);
  readonly invalidEmailMessage = VALIDATION_MESSAGES.invalidEmail;
  readonly invalidContactNumberMessage = VALIDATION_MESSAGES.invalidPhilippineContactNumber;
  readonly contactRequiredMessage = VALIDATION_MESSAGES.contactEmailOrNumber;

  readonly form = this.fb.nonNullable.group({
    // Who the user is and what they log in with. The email is contact information only.
    login_vid: ['', [Validators.required, Validators.pattern(VID_PATTERN)]],
    email: ['', [Validators.maxLength(255), Validators.pattern(VALIDATION_PATTERNS.email)]],
    // The built-in admin only; everybody else logs in with IVAO.
    login_password: [''],
    nickname: [''],
    first_name: [''],
    middle_name: [''],
    last_name: [''],
    suffix: ['', [Validators.pattern(this.suffixPattern)]],
    is_active: [false],
    is_admin: [false],
    manage_all_data: [false],
    // "Add to Member List": off by default; the member fields below apply only while it is on. The
    // VID is asked for (and required) for the built-in admin only: every other member has the login VID.
    add_to_member_list: [false],
    vid: [''],
    country_id: [null as number | null],
    division: ['', [Validators.maxLength(10)]],
    is_pilot: [false],
    is_atc: [false],
    is_staff: [false],
    // Staff and the "admin" user only: whether the user approves new events. At most one of the two is on.
    is_required_approver: [false],
    is_optional_approver: [false],
    // Approvers only: may change an event's details while approving it.
    can_edit_on_approval: [false],
    // Staff only: Role Title is required for staff. While "Show in Contacts List" is on, an email or a number is too.
    show_in_contacts: [false],
    role_title: ['', [Validators.maxLength(255)]],
    role_description: ['', [Validators.maxLength(255)]],
    contact_email: ['', [Validators.maxLength(255)]],
    contact_number: [''],
  });

  availableDataManagementPages: DataManagementPageRecord[] = [];
  countryOptions: CountryOption[] = [];
  private availableCountries: CountryOption[] = [];
  private savedMemberCountry: CountryOption | null = null;
  selectedManageCodes = new Set<string>();
  isEditMode = false;
  // Stays true until the data management page list (and, in edit mode, the user) has loaded.
  isLoading = true;
  isSaving = false;
  submitAttempted = false;
  pageTitle = 'Add User';
  originalLoginVid = '';
  feedbackMessage = '';
  isPasswordPeekActive = false;
  // Admin editing their own record: the password stays locked until they confirm "Change Password".
  isViewOnly = false;
  isPasswordChangeGated = false;
  isPasswordChangeEnabled = false;
  isChangePasswordModalOpen = false;
  replicateSearchTerm = '';
  replicateFilteredUsers: AdminUserSummary[] = [];
  selectedReplicateUser: AdminUserSummary | null = null;
  showReplicateResults = false;
  replicateMessage = '';
  replicateError = '';
  private replicateCandidates: AdminUserSummary[] = [];
  private replicateCandidatesLoaded = false;
  private readonly replicateSearchInput$ = new Subject<string>();

  @ViewChild('loginPasswordInput') private loginPasswordInput?: ElementRef<HTMLInputElement>;

  constructor() {
    this.title.setTitle('IVAO Philippines - Manage User');
    this.pageTitle = this.route.snapshot.paramMap.get('loginVid') ? 'Edit User' : 'Add User';
  }

  ngOnInit(): void {
    this.form.controls.is_active.valueChanges.subscribe(() => {
      this.updateProtectedAdminCheckboxState();
    });

    this.form.controls.is_admin.valueChanges.subscribe(() => {
      this.updateProtectedAdminCheckboxState();
    });

    this.form.controls.add_to_member_list.valueChanges.subscribe((isOn) => {
      this.updateMemberFieldValidators(Boolean(isOn));
      this.updateContactFieldValidators();
    });

    // Required and Optional exclude each other: switching one on switches the other off.
    const { is_required_approver, is_optional_approver } = this.form.controls;
    for (const [toggle, other] of [
      [is_required_approver, is_optional_approver],
      [is_optional_approver, is_required_approver],
    ]) {
      toggle.valueChanges.subscribe((isOn) => {
        if (isOn) {
          other.setValue(false);
        }
      });
    }

    this.form.controls.is_staff.valueChanges.subscribe(() => this.updateContactFieldValidators());
    this.form.controls.show_in_contacts.valueChanges.subscribe(() => this.updateContactFieldValidators());

    // Email or Number: filling in one clears the "required" error of the other.
    const { contact_email, contact_number } = this.form.controls;
    contact_email.valueChanges.subscribe(() => contact_number.updateValueAndValidity({ emitEvent: false }));
    contact_number.valueChanges.subscribe(() => contact_email.updateValueAndValidity({ emitEvent: false }));

    this.loadCountryOptions();

    this.replicateSearchInput$
      .pipe(debounceTime(REPLICATE_SEARCH_DEBOUNCE_MS), distinctUntilChanged())
      .subscribe((term) => {
        this.applyReplicateFilter(term);
        this.changeDetectorRef.detectChanges();
      });

    // Load the data management pages the user can be given access to.
    this.http
      .get<DataManagementPageRecord[]>(`${ADMIN_USERS_API}/data-management-pages`, {
        headers: this.authService.getAdminApiHeaders(),
      })
      .subscribe({
        next: (pages) => {
          this.availableDataManagementPages = pages || [];
          this.resolveModeAndLoadUser();
          this.changeDetectorRef.detectChanges();
        },
        error: (error: HttpErrorResponse) => {
          this.isLoading = false;

          if (error?.status === 401) {
            this.authService.logout();
            this.changeDetectorRef.detectChanges();
            return;
          }

          this.feedbackMessage = 'Unable to load the data management pages.';
          this.changeDetectorRef.detectChanges();
        },
      });
  }

  /** Only the built-in admin logs in with a password. */
  get hasPassword(): boolean {
    return this.isProtectedAdminEditRecord();
  }

  /** The built-in admin has no login VID, so the VID of its member is a field of its own. */
  get showMemberVid(): boolean {
    return this.isProtectedAdminEditRecord();
  }

  get isAddToMemberList(): boolean {
    return Boolean(this.form.controls.add_to_member_list.value);
  }

  /** "Is Staff" is on: the "Show in Contacts List" switch shows. */
  get isStaffMember(): boolean {
    return this.isAddToMemberList && Boolean(this.form.controls.is_staff.value);
  }

  /** "Show in Contacts List" is on: the Email and Number fields show. */
  get showContactFields(): boolean {
    return this.isStaffMember && Boolean(this.form.controls.show_in_contacts.value);
  }

  /**
   * The "admin" user has the approver switches even when not a staff member; as staff they show with the other staff
   * settings instead.
   */
  get showAdminApproverToggles(): boolean {
    return this.isProtectedAdminEditRecord() && !this.isStaffMember;
  }

  /** One of the two approver switches is on: "Edit Events Before Approving" shows. */
  get isEventApproverChosen(): boolean {
    const value = this.form.getRawValue();
    return this.isStaffMember && (value.is_required_approver || value.is_optional_approver);
  }

  /** An approver who cannot sign in cannot approve: the form says so. */
  get showApproverDisabledNote(): boolean {
    return this.isEventApproverChosen && !this.form.getRawValue().is_active;
  }

  showContactError(controlName: 'role_title' | 'contact_email' | 'contact_number', error: string): boolean {
    const control = this.form.controls[controlName];
    return Boolean(control.errors?.[error]) && (control.touched || this.submitAttempted);
  }

  /** Asked for after both fields were visited (or on save), not while moving from Email to Number. */
  showContactRequiredError(): boolean {
    const { contact_email, contact_number } = this.form.controls;
    const isVisited = this.submitAttempted || (contact_email.touched && contact_number.touched);
    return isVisited && Boolean(contact_email.errors?.['contactRequired']);
  }

  onContactNumberInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const sanitized = sanitizePhilippineContactNumber(input.value);
    if (sanitized !== input.value) {
      input.value = sanitized;
    }
    this.form.controls.contact_number.setValue(sanitized);
  }

  showVidRequiredError(): boolean {
    const control = this.form.controls.vid;
    return Boolean(control.errors?.['required']) && (control.touched || this.submitAttempted);
  }

  showVidInvalidError(): boolean {
    const control = this.form.controls.vid;
    return (
      Boolean(control.errors?.['pattern']) && !this.showVidRequiredError() && (control.touched || this.submitAttempted)
    );
  }

  showDivisionInvalidError(): boolean {
    const control = this.form.controls.division;
    return Boolean(control.errors?.['maxlength']) && (control.touched || this.submitAttempted);
  }

  // The member's own VID is validated only while it is shown (built-in admin, "Add to Member List" on); a hidden member field is never validated or saved.
  private updateMemberFieldValidators(isOn: boolean): void {
    const vid = this.form.controls.vid;
    vid.setValidators(isOn && this.showMemberVid ? [Validators.required, Validators.pattern(VID_PATTERN)] : []);
    vid.updateValueAndValidity({ emitEvent: false });
  }

  // Role Title is required for staff. While the email and number are shown, one of them is required and both are
  // checked.
  private updateContactFieldValidators(): void {
    const { role_title, role_description, contact_email, contact_number } = this.form.controls;
    const isShown = this.showContactFields;

    role_title.setValidators(
      this.isStaffMember ? [Validators.required, Validators.maxLength(255)] : [Validators.maxLength(255)],
    );
    contact_email.setValidators(
      isShown
        ? [
            eitherContactRequired('contact_number'),
            Validators.maxLength(255),
            Validators.pattern(VALIDATION_PATTERNS.email),
          ]
        : [Validators.maxLength(255)],
    );
    contact_number.setValidators(
      isShown ? [eitherContactRequired('contact_email'), Validators.pattern(VALIDATION_PATTERNS.contactNumber_ph)] : [],
    );

    for (const control of [role_title, role_description, contact_email, contact_number]) {
      control.updateValueAndValidity({ emitEvent: false });
    }
  }

  // A country that was switched off since is still offered, so saving does not silently clear it.
  private updateCountryOptions(): void {
    const saved = this.savedMemberCountry;
    const isMissing = saved !== null && !this.availableCountries.some((option) => option.id === saved.id);
    this.countryOptions = isMissing ? [...this.availableCountries, saved] : this.availableCountries;
  }

  private loadCountryOptions(): void {
    this.http
      .get<CountryOption[]>(`${ADMIN_USERS_API}/country-options`, {
        headers: this.authService.getAdminApiHeaders(),
      })
      .subscribe({
        next: (rows) => {
          this.availableCountries = Array.isArray(rows) ? rows : [];
          this.updateCountryOptions();
          this.changeDetectorRef.detectChanges();
        },
        error: (error: HttpErrorResponse) => {
          if (error?.status === 401) {
            this.authService.logout();
            this.changeDetectorRef.detectChanges();
            return;
          }

          this.feedbackMessage = 'Unable to load the countries.';
          this.changeDetectorRef.detectChanges();
        },
      });
  }

  onManageCodeToggle(code: string, checked: boolean): void {
    this.toggleCode(this.selectedManageCodes, code, checked);
  }

  private toggleCode(codeSet: Set<string>, code: string, checked: boolean): void {
    if (checked) {
      codeSet.add(code);
      return;
    }

    codeSet.delete(code);
  }

  isAllManagePagesSelected(): boolean {
    if (!this.availableDataManagementPages.length) {
      return false;
    }

    return this.selectedManageCodes.size === this.availableDataManagementPages.length;
  }

  onSelectAllManagePages(checked: boolean): void {
    if (!checked) {
      this.selectedManageCodes.clear();
      return;
    }

    const codes = this.availableDataManagementPages.map((pageRecord) => pageRecord.code);
    this.selectedManageCodes.clear();
    codes.forEach((code) => this.selectedManageCodes.add(code));
  }

  onReplicateSearchInput(value: string): void {
    this.replicateSearchTerm = value;
    this.selectedReplicateUser = null;
    this.replicateMessage = '';

    if (!value.trim()) {
      this.replicateFilteredUsers = [];
      this.showReplicateResults = false;
      return;
    }

    const loginVid = String(this.form.controls.login_vid.value || '')
      .trim()
      .toLowerCase();
    if (value.trim().toLowerCase() === loginVid) {
      this.replicateFilteredUsers = [];
      this.showReplicateResults = false;
      return;
    }

    this.showReplicateResults = true;
    this.loadReplicateCandidates();
    this.replicateSearchInput$.next(value);
  }

  onReplicateSearchFocus(): void {
    this.showReplicateResults = true;
    this.loadReplicateCandidates();
  }

  onReplicateSearchBlur(): void {
    // Delay so a result click is registered before the list is hidden.
    setTimeout(() => {
      this.showReplicateResults = false;
      this.changeDetectorRef.detectChanges();
    }, 150);
  }

  selectReplicateUser(candidate: AdminUserSummary): void {
    this.selectedReplicateUser = candidate;
    this.replicateSearchTerm = candidate.login_vid;
    this.replicateFilteredUsers = [];
    this.showReplicateResults = false;
    this.replicateMessage = '';
  }

  buildReplicateUserName(candidate: AdminUserSummary): string {
    const parts = [candidate.first_name, candidate.middle_name, candidate.last_name, candidate.suffix];
    return parts
      .map((part) => (part || '').trim())
      .filter(Boolean)
      .join(' ');
  }

  replicateRole(): void {
    const source = this.selectedReplicateUser;
    if (!source) {
      return;
    }

    this.form.controls.manage_all_data.setValue(Boolean(source.manage_all_data));
    this.replaceCodes(this.selectedManageCodes, source.manage_data_codes);

    this.replicateMessage = `Role permissions replicated from ${source.login_vid}.`;
  }

  private replaceCodes(codeSet: Set<string>, codes: string[] | null | undefined): void {
    codeSet.clear();
    (codes || []).forEach((code) => codeSet.add(code));
  }

  private loadReplicateCandidates(): void {
    if (this.replicateCandidatesLoaded) {
      return;
    }

    this.replicateCandidatesLoaded = true;
    this.http
      .get<AdminUserSummary[]>(ADMIN_USERS_API, {
        headers: this.authService.getAdminApiHeaders(),
      })
      .subscribe({
        next: (users) => {
          this.replicateCandidates = users || [];
          this.applyReplicateFilter(this.replicateSearchTerm);
          this.changeDetectorRef.detectChanges();
        },
        error: (error: HttpErrorResponse) => {
          this.replicateCandidatesLoaded = false;

          if (error.status === 401) {
            this.authService.logout();
            this.changeDetectorRef.detectChanges();
            return;
          }

          this.replicateError = 'Unable to load users to replicate.';
          this.changeDetectorRef.detectChanges();
        },
      });
  }

  private applyReplicateFilter(term: string): void {
    const needle = (term || '').trim().toLowerCase();

    if (!needle) {
      this.replicateFilteredUsers = [];
      return;
    }

    const currentLogin = this.originalLoginVid.toLowerCase();

    this.replicateFilteredUsers = this.replicateCandidates
      .filter((candidate) => candidate.login_vid.toLowerCase() !== currentLogin)
      .filter((candidate) => {
        const haystack = [
          candidate.login_vid,
          candidate.email,
          candidate.nickname,
          this.buildReplicateUserName(candidate),
        ]
          .map((part) => (part || '').toLowerCase())
          .join(' ');

        return haystack.includes(needle);
      })
      .slice(0, REPLICATE_MAX_RESULTS);
  }

  cancel(): void {
    this.router.navigate(['/admin/manage_users']);
  }

  save(): void {
    if (this.isViewOnly) {
      return;
    }

    this.submitAttempted = true;
    this.feedbackMessage = '';

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      scrollToFirstValidationError(this.document, { formSelector: 'form.manage-user-form' });
      return;
    }

    const {
      vid,
      country_id,
      division,
      is_pilot,
      is_atc,
      is_staff,
      is_required_approver,
      is_optional_approver,
      can_edit_on_approval,
      show_in_contacts,
      role_title,
      role_description,
      contact_email,
      contact_number,
      ...userValues
    } = this.form.getRawValue();
    const addToMemberList = userValues.add_to_member_list;
    // The role only applies to staff, the email and number to staff shown in the Contacts list: hidden fields are not saved.
    const showContact = is_staff && show_in_contacts;
    const isAdminRecord = this.isProtectedAdminEditRecord();
    const approverType = toApproverType(
      this.isStaffMember || isAdminRecord,
      is_required_approver,
      is_optional_approver,
    );
    const payload = {
      ...userValues,
      login_vid: userValues.login_vid.trim(),
      email: userValues.email.trim(),
      manage_data_codes: Array.from(this.selectedManageCodes),
      // Sent for the "admin" user even while it is not in the member list.
      ...(isAdminRecord ? { approver_type: approverType } : {}),
      // The member fields are sent only while "Add to Member List" is on.
      ...(addToMemberList
        ? {
            ...(isAdminRecord ? { vid: vid.trim() } : {}),
            country_id: country_id === null || (country_id as unknown) === '' ? null : Number(country_id),
            division: division.trim(),
            is_pilot,
            is_atc,
            is_staff,
            approver_type: approverType,
            can_edit_on_approval: is_staff && approverType !== 'NONE' && can_edit_on_approval,
            show_in_contacts: showContact,
            role_title: is_staff ? role_title.trim() : '',
            role_description: is_staff ? role_description.trim() : '',
            contact_email: showContact ? contact_email.trim() : '',
            contact_number: showContact ? contact_number.trim() : '',
          }
        : {}),
    };

    this.isSaving = true;

    if (!this.isEditMode) {
      this.http
        .post(ADMIN_USERS_API, payload, {
          headers: this.authService.getAdminApiHeaders(),
        })
        .subscribe({
          next: () => {
            this.isSaving = false;
            this.router.navigate(['/admin/manage_users']);
          },
          error: (error: HttpErrorResponse) => {
            this.isSaving = false;
            this.feedbackMessage = this.buildSaveErrorMessage(error);
            this.changeDetectorRef.detectChanges();
          },
        });
      return;
    }

    this.http
      .put(`${ADMIN_USERS_API}/${encodeURIComponent(this.originalLoginVid)}`, payload, {
        headers: this.authService.getAdminApiHeaders(),
      })
      .subscribe({
        next: () => {
          this.authService.updateCurrentUserProfile(this.originalLoginVid, payload);
          this.isSaving = false;
          this.router.navigate(['/admin/manage_users']);
        },
        error: (error: HttpErrorResponse) => {
          this.isSaving = false;
          this.feedbackMessage = this.buildSaveErrorMessage(error);
          this.changeDetectorRef.detectChanges();
        },
      });
  }

  async deleteUser(): Promise<void> {
    if (!this.isEditMode) {
      return;
    }

    const shouldDelete = await this.popups.ask({
      title: 'Delete User',
      message: 'Delete this user?',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!shouldDelete) {
      return;
    }

    this.isSaving = true;
    this.feedbackMessage = '';
    this.changeDetectorRef.detectChanges();
    this.http
      .delete(`${ADMIN_USERS_API}/${encodeURIComponent(this.originalLoginVid)}`, {
        headers: this.authService.getAdminApiHeaders(),
      })
      .subscribe({
        next: () => {
          this.isSaving = false;
          this.router.navigate(['/admin/manage_users']);
        },
        error: (error: HttpErrorResponse) => {
          this.isSaving = false;
          this.feedbackMessage = this.buildSaveErrorMessage(error);
          this.changeDetectorRef.detectChanges();
        },
      });
  }

  canShowDeleteButton(): boolean {
    return this.isEditMode && !this.isProtectedAdminEditRecord() && !this.isViewOnly;
  }

  openChangePasswordModal(): void {
    this.isChangePasswordModalOpen = true;
  }

  closeChangePasswordModal(): void {
    this.isChangePasswordModalOpen = false;
  }

  confirmChangePassword(): void {
    this.isChangePasswordModalOpen = false;
    this.isPasswordChangeEnabled = true;
    this.form.controls.login_password.enable({ emitEvent: false });
    this.changeDetectorRef.detectChanges();
    this.loginPasswordInput?.nativeElement.focus();
  }

  cancelPasswordChange(): void {
    this.isPasswordChangeEnabled = false;
    this.isPasswordPeekActive = false;
    this.form.controls.login_password.setValue('');
    this.form.controls.login_password.disable({ emitEvent: false });
  }

  activatePasswordPeek(event: PointerEvent): void {
    event.preventDefault();
    this.isPasswordPeekActive = true;

    const target = event.currentTarget as HTMLElement | null;
    if (target && typeof target.setPointerCapture === 'function') {
      try {
        target.setPointerCapture(event.pointerId);
      } catch {
        // Ignore capture failures on unsupported browsers/devices.
      }
    }
  }

  deactivatePasswordPeek(): void {
    this.isPasswordPeekActive = false;
  }

  onPasswordPeekKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' && event.key !== ' ') {
      return;
    }

    event.preventDefault();
    this.isPasswordPeekActive = true;
  }

  onPasswordPeekKeyup(event: KeyboardEvent): void {
    if (event.key !== 'Enter' && event.key !== ' ') {
      return;
    }

    event.preventDefault();
    this.isPasswordPeekActive = false;
  }

  isManageCodeChecked(code: string): boolean {
    return this.selectedManageCodes.has(code);
  }

  showLoginVidFieldError(): boolean {
    const control = this.form.controls.login_vid;
    return control.invalid && (control.touched || this.submitAttempted);
  }

  showLoginVidRequiredError(): boolean {
    const control = this.form.controls.login_vid;
    return Boolean(control.errors?.['required']) && (control.touched || this.submitAttempted);
  }

  showLoginVidInvalidError(): boolean {
    const control = this.form.controls.login_vid;
    return (
      Boolean(control.errors?.['pattern']) &&
      !Boolean(control.errors?.['required']) &&
      (control.touched || this.submitAttempted)
    );
  }

  showEmailInvalidError(): boolean {
    const control = this.form.controls.email;
    return control.invalid && (control.touched || this.submitAttempted);
  }

  showSuffixInvalidError(): boolean {
    const control = this.form.controls.suffix;
    return Boolean(control.errors?.['pattern']) && (control.touched || this.submitAttempted);
  }

  private resolveModeAndLoadUser(): void {
    const encodedLoginVid = this.route.snapshot.paramMap.get('loginVid');
    if (!encodedLoginVid) {
      this.isEditMode = false;
      this.pageTitle = 'Add User';
      this.title.setTitle('IVAO Philippines - Add User');
      this.form.controls.login_vid.enable({ emitEvent: false });
      this.updateProtectedAdminCheckboxState();
      this.isLoading = false;
      return;
    }

    this.isEditMode = true;
    this.pageTitle = 'Edit User';
    this.title.setTitle('IVAO Philippines - Edit User');

    const loginVid = decodeURIComponent(encodedLoginVid);
    this.originalLoginVid = loginVid;

    this.isLoading = true;
    this.http
      .get<AdminUserDetails>(`${ADMIN_USERS_API}/${encodeURIComponent(loginVid)}`, {
        headers: this.authService.getAdminApiHeaders(),
      })
      .subscribe({
        next: (user) => {
          this.form.patchValue({
            login_vid: user.login_vid,
            email: user.email || '',
            login_password: '',
            nickname: user.nickname || '',
            first_name: user.first_name || '',
            middle_name: user.middle_name || '',
            last_name: user.last_name || '',
            suffix: user.suffix || '',
            is_active: Boolean(user.is_active),
            is_admin: user.is_admin,
            manage_all_data: user.manage_all_data,
            add_to_member_list: Boolean(user.add_to_member_list),
            vid: user.vid || '',
            country_id: user.country_id ?? null,
            division: user.division || '',
            is_pilot: Boolean(user.is_pilot),
            is_atc: Boolean(user.is_atc),
            is_staff: Boolean(user.is_staff),
            is_required_approver: user.approver_type === 'REQUIRED',
            is_optional_approver: user.approver_type === 'OPTIONAL',
            can_edit_on_approval: Boolean(user.can_edit_on_approval),
            show_in_contacts: Boolean(user.show_in_contacts),
            role_title: user.role_title || '',
            role_description: user.role_description || '',
            contact_email: user.contact_email || '',
            contact_number: user.contact_number || '',
          });
          this.updateMemberFieldValidators(Boolean(user.add_to_member_list));
          this.updateContactFieldValidators();

          this.savedMemberCountry =
            user.country_id != null ? { id: user.country_id, country_name: user.country_name ?? '' } : null;
          this.updateCountryOptions();

          this.updateLoginVidEditableState(user.login_vid);
          this.updateProtectedAdminCheckboxState();
          this.updatePasswordChangeGate();

          this.selectedManageCodes = new Set((user.manage_data_codes || []).map((code) => String(code).toUpperCase()));
          this.isLoading = false;
          this.changeDetectorRef.detectChanges();
        },
        error: (error: HttpErrorResponse) => {
          this.isLoading = false;

          if (error.status === 401) {
            this.authService.logout();
            this.changeDetectorRef.detectChanges();
            return;
          }

          this.feedbackMessage = 'Unable to load user details.';
          this.changeDetectorRef.detectChanges();
        },
      });
  }

  private updateLoginVidEditableState(loginVid: string): void {
    const control = this.form.controls.login_vid;
    const isAdminLogin =
      String(loginVid || '')
        .trim()
        .toLowerCase() === 'admin';

    if (this.isEditMode && isAdminLogin) {
      control.disable({ emitEvent: false });
      return;
    }

    control.enable({ emitEvent: false });
  }

  // The Administrator ("admin") editing its own record gets the gated Change Password flow; any other admin user
  // opening the Administrator record gets a view-only page (all inputs disabled, no Save).
  // Call after the other enable/disable helpers, since this disables the whole form in view-only mode.
  private updatePasswordChangeGate(): void {
    const currentLogin = String(this.authService.getCurrentUser()?.login_vid || '')
      .trim()
      .toLowerCase();
    const isAdminRecord = this.isProtectedAdminEditRecord();

    this.isViewOnly = isAdminRecord && currentLogin !== 'admin';
    this.isPasswordChangeGated = isAdminRecord && currentLogin === 'admin';
    this.isPasswordChangeEnabled = false;

    if (this.isViewOnly) {
      this.pageTitle = 'View User';
      this.title.setTitle('IVAO Philippines - View User');
      this.form.disable({ emitEvent: false });
    } else if (this.isPasswordChangeGated) {
      this.form.controls.login_password.disable({ emitEvent: false });
    }
  }

  private updateProtectedAdminCheckboxState(): void {
    const shouldLockEnabledCheckbox = this.isProtectedAdminEditRecord() && Boolean(this.form.controls.is_active.value);
    const shouldLockAdminCheckbox = this.isProtectedAdminEditRecord() && Boolean(this.form.controls.is_admin.value);

    if (shouldLockEnabledCheckbox) {
      this.form.controls.is_active.disable({ emitEvent: false });
    } else {
      this.form.controls.is_active.enable({ emitEvent: false });
    }

    if (shouldLockAdminCheckbox) {
      this.form.controls.is_admin.disable({ emitEvent: false });
    } else {
      this.form.controls.is_admin.enable({ emitEvent: false });
    }
  }

  private isProtectedAdminEditRecord(): boolean {
    return this.isEditMode && this.originalLoginVid.trim().toLowerCase() === 'admin';
  }

  private buildSaveErrorMessage(error: HttpErrorResponse): string {
    if (error.status === 401) {
      this.authService.logout();
      return 'Session timed out. Please log in again.';
    }

    const errorMessage = String(error.error?.message || '').trim();
    if (error.status === 409 && errorMessage) {
      return errorMessage;
    }

    if (errorMessage) {
      return errorMessage;
    }

    return 'Unable to save user details.';
  }
}
