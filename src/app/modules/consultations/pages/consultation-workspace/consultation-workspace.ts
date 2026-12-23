import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import {
  FormBuilder, FormGroup, FormArray, Validators, FormsModule, ReactiveFormsModule,
} from '@angular/forms';
import { ConsultationService } from '../../../../core/services/consultation.service';
import { AppointmentService } from '../../../../core/services/appointment.service';
import { MedicineService } from '../../../../core/services/medicine.service';
import { PrescriptionService } from '../../../../core/services/prescription.service';
import { DrugSafetyService } from '../../../../core/services/drug-safety.service';
import { Allergy, AllergySeverity, SafetyWarning } from '../../../../core/models/drug-safety.model';
import { Medicine } from '../../../../core/models/medicine.model';
import { Appointment } from '../../../../core/models/appointment.model';
import { PrescriptionTemplate, Prescription, PrescriptionMedicine } from '../../../../core/models/prescription.model';
import { Consultation, Icd10Code } from '../../../../core/models/consultation.model';
import { ConsultationStore } from '../../store/consultation.store';
import { hospitalCodeFrom } from '../../../../core/utils/route.util';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { DatePipe } from '@angular/common';

/**
 * "1-0-1" means morning, no afternoon, night. The bill works out how much to dispense (and charge, and
 * take from stock) from these three flags and the duration, not from the text, so they must be sent.
 * "SOS" (as needed) has no fixed doses, so it sets none and counts as one supply.
 */
export function scheduleFlags(frequency: string): { morning: boolean; afternoon: boolean; night: boolean } {
  const parts = (frequency || '').split('-');
  if (parts.length !== 3) return { morning: false, afternoon: false, night: false };
  const taken = (part: string) => parseInt(part, 10) > 0;
  return { morning: taken(parts[0]), afternoon: taken(parts[1]), night: taken(parts[2]) };
}

@Component({
  selector: 'app-consultation-workspace',
  templateUrl: './consultation-workspace.html',
  styleUrl: './consultation-workspace.scss',
  imports: [FormsModule, ReactiveFormsModule, DatePipe],
})
export class ConsultationWorkspace implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private consultationService = inject(ConsultationService);
  private appointmentService = inject(AppointmentService);
  private medicineService = inject(MedicineService);
  private prescriptionService = inject(PrescriptionService);
  private drugSafety = inject(DrugSafetyService);
  private cdr = inject(ChangeDetectorRef);
  private toast = inject(ToastService);

  readonly store = inject(ConsultationStore);

  consultationForm: FormGroup;
  isSubmitting = false;
  error = '';
  /** Shown when the note was kept on this device because there is no network (PLAT-51). */
  savedOffline = '';

  selectedAppointment: Appointment | null = null;
  existingConsultationId: string | null = null;
  existingPrescriptionId: string | null = null;
  loadingContext = false;

  /** The patient's recorded allergies, shown above the note and used to check the prescription. */
  allergies: Allergy[] = [];
  allergyError = '';
  /** Warnings found for the drugs on the form. A blocking one needs the doctor's acknowledgement and a reason to save. */
  safetyWarnings: SafetyWarning[] = [];
  safetyAcknowledged = false;
  safetyReason = '';

  medicineSuggestions = new Map<number, Medicine[]>();
  medicineSearchTerms = new Map<number, string>();

  icd10Query = '';
  icd10Suggestions: Icd10Code[] = [];
  icd10Searching = false;
  showIcd10Dropdown = false;
  private icd10Search$ = new Subject<string>();

  prescriptionTemplates: PrescriptionTemplate[] = [];
  showTemplateDropdown = false;

  appointmentSearchTerm = '';
  appointmentSuggestions: Appointment[] = [];
  showQueue = false;
  searchingAppointments = false;

  constructor() {
    this.consultationForm = this.fb.group({
      notes: this.fb.group({
        chiefComplaint: [''],
        vitals: this.fb.group({ bp: [''], temp: [''], pulse: [''], weight: [''] }),
        diagnosis: [''],
        diagnosisCode: [''],
      }),
      medicines: this.fb.array([]),
    });

    this.icd10Search$
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((term) => {
          const q = term.trim();
          if (q.length < 2) {
            return of({ success: true, data: [] as Icd10Code[] });
          }
          this.icd10Searching = true;
          return this.consultationService.searchIcd10(q).pipe(
            catchError(() => of({ success: true, data: [] as Icd10Code[] })),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((res) => {
        this.icd10Suggestions = res.data ?? [];
        this.icd10Searching = false;
        this.showIcd10Dropdown = true;
        this.cdr.markForCheck();
      });
  }

  ngOnInit(): void {
    this.medicines.valueChanges.subscribe(() => this.clearSafety());
    const appointmentId = this.route.snapshot.paramMap.get('appointmentId');
    if (appointmentId) {
      this.loadAppointment(appointmentId);
    } else {
      this.addMedicine();
      this.showQueue = true;
    }
  }

  get safetyBlocking(): boolean {
    return this.safetyWarnings.some((w) => w.blocking);
  }

  private clearSafety(): void {
    if (this.safetyWarnings.length || this.safetyAcknowledged || this.safetyReason) {
      this.safetyWarnings = [];
      this.safetyAcknowledged = false;
      this.safetyReason = '';
    }
  }

  loadAllergies(): void {
    const patientId = this.selectedAppointment?.patient?.id;
    this.allergies = [];
    if (!patientId) return;
    this.drugSafety.allergies(patientId).subscribe({
      next: (res) => {
        this.allergies = res.success && res.data ? res.data : [];
        this.cdr.markForCheck();
      },
      error: () => {
        this.allergyError = 'The allergy list could not be loaded.';
        this.cdr.markForCheck();
      },
    });
  }

  addAllergy(substance: string, severity: string, reaction: string): void {
    const patientId = this.selectedAppointment?.patient?.id;
    this.allergyError = '';
    if (!patientId || !substance.trim()) {
      this.allergyError = 'Type the drug or class the patient is allergic to.';
      return;
    }
    this.drugSafety.addAllergy(patientId, substance.trim(), severity as AllergySeverity, reaction).subscribe({
      next: () => {
        this.loadAllergies();
        this.clearSafety();
      },
      error: (err) => {
        this.allergyError = err?.error?.message || 'The allergy could not be saved.';
        this.cdr.markForCheck();
      },
    });
  }

  removeAllergy(allergy: Allergy): void {
    const patientId = this.selectedAppointment?.patient?.id;
    if (!patientId) return;
    this.drugSafety.removeAllergy(patientId, allergy.id).subscribe({
      next: () => {
        this.loadAllergies();
        this.clearSafety();
      },
      error: (err) => {
        this.allergyError = err?.error?.message || 'The allergy could not be removed.';
        this.cdr.markForCheck();
      },
    });
  }

  private loadAppointment(id: string): void {
    this.loadingContext = true;
    this.error = '';
    this.appointmentService.getAppointmentById(id).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.selectedAppointment = res.data;
          this.loadAllergies();
          this.loadingContext = false;
          this.addMedicine();
          this.loadExistingConsultation(id);
        } else {
          this.error = 'Appointment not found';
          this.loadingContext = false;
        }
        this.cdr.markForCheck();
      },
      error: (err) => {
        console.error('Failed to load appointment', err);
        this.error = 'Failed to load appointment';
        this.loadingContext = false;
        this.cdr.markForCheck();
      },
    });
  }

  private loadExistingConsultation(appointmentId: string): void {
    this.consultationService.getByAppointment(appointmentId).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.existingConsultationId = res.data.id;
          this.populateForm(res.data);
          this.loadExistingPrescription(appointmentId);
        }
        this.cdr.markForCheck();
      },
      error: () => {
        this.existingConsultationId = null;
        this.cdr.markForCheck();
      },
    });
  }

  private loadExistingPrescription(appointmentId: string): void {
    this.prescriptionService.getByAppointment(appointmentId).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.existingPrescriptionId = res.data.id;
          this.populatePrescription(res.data);
        }
        this.cdr.markForCheck();
      },
      error: () => {
        this.existingPrescriptionId = null;
        this.cdr.markForCheck();
      },
    });
  }

  private populateForm(consultation: Consultation): void {
    const notesGroup = this.consultationForm.get('notes') as FormGroup;
    notesGroup.patchValue({
      chiefComplaint: consultation.chiefComplaints || '',
      diagnosis: consultation.diagnosis || '',
      diagnosisCode: consultation.diagnosisCode || '',
    });
    this.icd10Query = consultation.diagnosisCode
      ? `${consultation.diagnosisCode} — ${consultation.diagnosis || ''}`
      : '';
    if (consultation.vitals) {
      notesGroup.get('vitals')?.patchValue({
        bp: consultation.vitals.bp || '',
        temp: consultation.vitals.temperature || '',
        pulse: consultation.vitals.pulse || '',
        weight: consultation.vitals.weight || '',
      });
    }
  }

  private populatePrescription(prescription: Prescription): void {
    while (this.medicines.length) {
      this.medicines.removeAt(0);
    }
    this.medicineSuggestions.clear();
    this.medicineSearchTerms.clear();
    if (prescription.medicines && prescription.medicines.length > 0) {
      prescription.medicines.forEach((med: PrescriptionMedicine) => {
        const group = this.fb.group({
          medicineId: [med.medicineId || ''],
          name: [med.medicineName, Validators.required],
          instructions: [med.instructions || ''],
          frequency: [med.frequency || '1-0-1', Validators.required],
          duration: [med.duration || 3, [Validators.required, Validators.min(1)]],
        });
        this.medicines.push(group);
      });
    } else {
      this.addMedicine();
    }
  }

  searchAppointments(term: string): void {
    this.appointmentSearchTerm = term;
    if (term.length < 2) {
      this.appointmentSuggestions = [];
      return;
    }
    this.searchingAppointments = true;
    this.appointmentService.getDoctorAppointments().subscribe({
      next: (res) => {
        const all = (res.data ?? []).filter((a) => a.status === 'APPROVED');
        const q = term.toLowerCase();
        this.appointmentSuggestions = all.filter(
          (a) =>
            a.patient?.fullName?.toLowerCase().includes(q) ||
            a.doctor?.fullName?.toLowerCase().includes(q) ||
            a.tokenNumber?.toString() === q ||
            a.id?.toLowerCase() === q,
        );
        this.searchingAppointments = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.appointmentSuggestions = [];
        this.searchingAppointments = false;
        this.cdr.markForCheck();
      },
    });
  }

  selectAppointment(appt: Appointment): void {
    this.selectedAppointment = appt;
    this.showQueue = false;
    this.appointmentSuggestions = [];
    this.appointmentSearchTerm = '';
    this.consultationForm.reset();
    this.icd10Query = '';
    this.icd10Suggestions = [];
    this.showIcd10Dropdown = false;
    this.existingConsultationId = null;
    this.existingPrescriptionId = null;
    while (this.medicines.length) {
      this.medicines.removeAt(0);
    }
    this.medicineSuggestions.clear();
    this.medicineSearchTerms.clear();
    this.router.navigate([], {
      relativeTo: this.route.parent,
      queryParamsHandling: 'merge',
    });
    this.loadAppointment(appt.id);
  }

  clearAppointment(): void {
    this.selectedAppointment = null;
    this.existingConsultationId = null;
    this.existingPrescriptionId = null;
    this.showQueue = true;
    this.consultationForm.reset();
    this.icd10Query = '';
    this.icd10Suggestions = [];
    this.showIcd10Dropdown = false;
    while (this.medicines.length) {
      this.medicines.removeAt(0);
    }
    this.medicineSuggestions.clear();
    this.medicineSearchTerms.clear();
    this.router.navigate(['/', hospitalCodeFrom(this.route), 'consultations']);
  }

  get medicines(): FormArray {
    return this.consultationForm.get('medicines') as FormArray;
  }

  createMedicineFormGroup(): FormGroup {
    return this.fb.group({
      // The catalog medicine chosen from the suggestions; without it the bill cannot price the medicine.
      medicineId: [''],
      name: ['', Validators.required],
      instructions: [''],
      frequency: ['1-0-1', Validators.required],
      duration: [3, [Validators.required, Validators.min(1)]],
    });
  }

  addMedicine(): void {
    const index = this.medicines.length;
    this.medicines.push(this.createMedicineFormGroup());
    this.medicineSuggestions.set(index, []);
    this.medicineSearchTerms.set(index, '');
  }

  removeMedicine(index: number): void {
    this.medicines.removeAt(index);
    this.medicineSuggestions.delete(index);
    this.medicineSearchTerms.delete(index);
  }

  /** Typing over a chosen medicine makes it a free-text entry again, so the old catalog id must not stay attached. */
  onMedicineTyped(index: number, term: string): void {
    (this.medicines.at(index) as FormGroup).patchValue({ medicineId: '' });
    this.searchMedicine(index, term);
  }

  searchMedicine(index: number, term: string): void {
    this.medicineSearchTerms.set(index, term);
    if (term.length < 2) {
      this.medicineSuggestions.set(index, []);
      return;
    }
    this.medicineService.searchMedicines(term).subscribe({
      next: (res) => {
        this.medicineSuggestions.set(index, res.data ?? []);
      },
      error: () => {
        this.medicineSuggestions.set(index, []);
      },
    });
  }

  selectMedicine(index: number, medicine: Medicine): void {
    const group = this.medicines.at(index) as FormGroup;
    group.patchValue({ name: medicine.medicineName, medicineId: medicine.id });
    this.medicineSuggestions.set(index, []);
    this.medicineSearchTerms.set(index, medicine.medicineName);
  }

  hideSuggestions(index: number): void {
    setTimeout(() => this.medicineSuggestions.set(index, []), 200);
  }

  getSuggestions(index: number): Medicine[] {
    return this.medicineSuggestions.get(index) ?? [];
  }

  /** Typing in the code search invalidates a previously picked code until a suggestion is chosen again. */
  onIcd10Query(term: string): void {
    this.icd10Query = term;
    (this.consultationForm.get('notes') as FormGroup).patchValue({ diagnosisCode: '' });
    this.icd10Suggestions = [];
    this.showIcd10Dropdown = term.trim().length >= 2;
    this.icd10Search$.next(term);
  }

  focusIcd10(): void {
    if (this.icd10Query.trim().length >= 2) {
      this.icd10Search$.next(this.icd10Query);
      this.showIcd10Dropdown = true;
    }
  }

  selectIcd10(item: Icd10Code): void {
    const notesGroup = this.consultationForm.get('notes') as FormGroup;
    notesGroup.patchValue({ diagnosisCode: item.code, diagnosis: item.description });
    this.icd10Query = `${item.code} — ${item.description}`;
    this.icd10Suggestions = [];
    this.showIcd10Dropdown = false;
  }

  hideIcd10Suggestions(): void {
    setTimeout(() => (this.showIcd10Dropdown = false), 200);
  }

  calculateTotal(frequency: string, duration: number): string {
    if (!frequency || !duration) return '0 Tabs';
    let timesPerDay: number;
    if (frequency === 'SOS') {
      timesPerDay = 1;
    } else {
      timesPerDay = frequency.split('-').reduce((acc, curr) => acc + parseInt(curr || '0', 10), 0);
    }
    return `${timesPerDay * duration} Tabs`;
  }

  loadTemplates(): void {
    this.prescriptionService.getTemplates().subscribe({
      next: (res) => {
        this.prescriptionTemplates = res.data ?? [];
        this.showTemplateDropdown = true;
      },
      error: () => {
        this.prescriptionTemplates = [];
        this.showTemplateDropdown = true;
      },
    });
  }

  applyTemplate(template: PrescriptionTemplate): void {
    const notesGroup = this.consultationForm.get('notes') as FormGroup;
    if (template.diagnosis) {
      notesGroup.patchValue({ diagnosis: template.diagnosis, diagnosisCode: '' });
      this.icd10Query = '';
    }
    this.medicines.clear();
    this.medicineSuggestions.clear();
    this.medicineSearchTerms.clear();
    if (template.medicines && template.medicines.length > 0) {
      template.medicines.forEach((med) => {
        const group = this.fb.group({
          name: [med.medicineName, Validators.required],
          instructions: [med.instructions || ''],
          frequency: [med.frequency || '1-0-1', Validators.required],
          duration: [med.duration || 3, [Validators.required, Validators.min(1)]],
        });
        this.medicines.push(group);
      });
    } else {
      this.addMedicine();
    }
    this.showTemplateDropdown = false;
  }

  closeTemplateDropdown(): void {
    this.showTemplateDropdown = false;
  }

  finishAndPrint(): void {
    if (this.consultationForm.invalid) {
      this.error = 'Please fill out required fields';
      return;
    }
    if (!this.selectedAppointment) {
      this.error = 'Please select an appointment first';
      return;
    }
    const patientId = this.selectedAppointment.patient?.id;
    const refs = this.safetyRefs();
    if (!patientId || refs.length === 0) {
      this.persist();
      return;
    }
    // Ask about allergies and dangerous pairs before anything is saved. A serious warning waits for the doctor.
    this.isSubmitting = true;
    this.error = '';
    this.drugSafety.check(patientId, refs).subscribe({
      next: (res) => {
        this.safetyWarnings = res.success && res.data ? res.data : [];
        this.isSubmitting = false;
        if (this.safetyBlocking && !(this.safetyAcknowledged && this.safetyReason.trim())) {
          this.cdr.markForCheck();
          return;
        }
        this.persist();
      },
      // If the check cannot be reached the save goes ahead: the server checks again and refuses a serious warning.
      error: () => {
        this.isSubmitting = false;
        this.persist();
      },
    });
  }

  private safetyRefs(): { medicineId?: string; medicineName: string }[] {
    return ((this.consultationForm.value.medicines || []) as { medicineId?: string; name: string }[])
      .filter((m) => m.name && m.name.trim())
      .map((m) => ({ medicineId: m.medicineId || undefined, medicineName: m.name.trim() }));
  }

  private persist(): void {
    if (!this.selectedAppointment) return;
    this.isSubmitting = true;
    this.error = '';
    this.savedOffline = '';
    const formVal = this.consultationForm.value;
    const appointmentId = this.selectedAppointment.id;

    const consultationPayload = {
      appointmentId,
      chiefComplaints: formVal.notes?.chiefComplaint || '',
      examinationFindings: '',
      diagnosis: formVal.notes?.diagnosis || '',
      diagnosisCode: formVal.notes?.diagnosisCode || undefined,
      clinicalNotes: '',
      vitals: {
        bp: formVal.notes?.vitals?.bp || undefined,
        temperature: formVal.notes?.vitals?.temp ? String(formVal.notes.vitals.temp) : undefined,
        weight: formVal.notes?.vitals?.weight ? String(formVal.notes.vitals.weight) : undefined,
        pulse: formVal.notes?.vitals?.pulse ? String(formVal.notes.vitals.pulse) : undefined,
      },
    };

    const saveConsultation$ = this.existingConsultationId
      ? this.consultationService.updateConsultation(this.existingConsultationId, consultationPayload)
      : this.consultationService.createConsultation(consultationPayload);

    saveConsultation$.subscribe({
      next: (res) => {
        if (res.success && (res as { queued?: boolean }).queued) {
          // Kept on this device and sent when the network is back. The prescription needs the saved consultation's id, so it is added afterwards.
          this.isSubmitting = false;
          this.savedOffline = 'Note saved on this device. It is sent when you are back online; add the prescription after that.';
        } else if (res.success && res.data) {
          const consultationId = res.data.id;
          this.existingConsultationId = consultationId;
          this.savePrescription(consultationId, formVal);
        } else {
          this.isSubmitting = false;
          this.error = 'Failed to save consultation';
        }
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.isSubmitting = false;
        this.error = err?.message || 'Error saving consultation';
        this.cdr.markForCheck();
      },
    });
  }

  private savePrescription(consultationId: string, formVal: ConsultationWorkspace['consultationForm']['value']): void {
    const medicines = (formVal.medicines || []).map((m: { medicineId?: string; name: string; frequency: string; duration: number; instructions?: string }) => ({
      medicineId: m.medicineId || undefined,
      medicineName: m.name,
      frequency: m.frequency,
      ...scheduleFlags(m.frequency),
      duration: m.duration,
      durationUnit: 'DAYS',
      instructions: m.instructions || '',
    }));

    const acknowledged = this.safetyBlocking && this.safetyAcknowledged && this.safetyReason.trim().length > 0;
    const prescriptionPayload = {
      consultationId,
      diagnosis: formVal.notes?.diagnosis || '',
      medicines,
      ...(acknowledged ? { acknowledgeWarnings: true, overrideReason: this.safetyReason.trim() } : {}),
    };

    const savePrescription$ = this.existingPrescriptionId
      ? this.prescriptionService.updatePrescription(this.existingPrescriptionId, prescriptionPayload)
      : this.prescriptionService.createPrescription(prescriptionPayload);

    savePrescription$.subscribe({
      next: (presRes) => {
        this.isSubmitting = false;
        if (presRes.success && presRes.data) {
          this.existingPrescriptionId = presRes.data.id;
          this.consultationForm.reset();
          this.icd10Query = '';
          this.icd10Suggestions = [];
          this.showIcd10Dropdown = false;
          while (this.medicines.length) {
            this.medicines.removeAt(0);
          }
          this.medicineSuggestions.clear();
          this.medicineSearchTerms.clear();
          this.addMedicine();
          // This used to clear the form and say nothing, so the doctor could not tell it had been saved.
          // The prescription page shows what was saved and is where the bill is generated.
          this.toast.success('Consultation and prescription saved');
          this.router.navigate(['/', hospitalCodeFrom(this.route), 'prescriptions', presRes.data.id]);
        } else {
          this.error = 'Consultation saved but failed to save prescription';
        }
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.isSubmitting = false;
        this.error = err?.error?.errorCode === 'DRUG_SAFETY_WARNING'
          ? (err.error.message as string)
          : 'Consultation saved but prescription error: ' + (err?.error?.message || err?.message || 'unknown');
        this.cdr.markForCheck();
      },
    });
  }
}
