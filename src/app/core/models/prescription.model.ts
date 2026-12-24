export interface PrescriptionMedicine {
  id?: string;
  medicineId?: string;
  medicineName: string;
  dosage: string;
  frequency: string;
  duration: number;
  durationUnit: string;
  instructions?: string;
  morning?: boolean;
  afternoon?: boolean;
  night?: boolean;
}

export interface Prescription {
  id: string;
  consultationId: string;
  appointmentId?: string;
  doctor: { id: string; fullName: string; specialization?: string };
  patient: { id: string; fullName: string; patientId?: string };
  diagnosis?: string;
  date?: string;
  medicines: PrescriptionMedicine[];
  notes?: string;
  createdAt: string;
  updatedAt?: string;
  /** Serious drug warnings the doctor acknowledged with a reason when saving (empty when there were none). */
  safetyOverrides?: PrescriptionSafetyOverride[];
}

export interface PrescriptionSafetyOverride {
  type: string;
  severity: string;
  medicine: string;
  other?: string;
  message: string;
  reason: string;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
}

export interface CreatePrescriptionRequest {
  consultationId: string;
  diagnosis?: string;
  medicines: PrescriptionMedicine[];
  notes?: string;
  /** The doctor has seen the serious drug warnings and goes ahead; needs overrideReason. */
  acknowledgeWarnings?: boolean;
  overrideReason?: string;
}

export interface UpdatePrescriptionRequest {
  diagnosis?: string;
  notes?: string;
  medicines?: PrescriptionMedicine[];
  acknowledgeWarnings?: boolean;
  overrideReason?: string;
}

export interface PrescriptionTemplate {
  id: string;
  doctorId: string;
  templateName: string;
  diagnosis?: string;
  notes?: string;
  medicines: PrescriptionMedicine[];
  createdAt: string;
  updatedAt?: string;
}

export interface CreatePrescriptionTemplateRequest {
  templateName: string;
  diagnosis?: string;
  notes?: string;
  medicines: PrescriptionMedicine[];
}
