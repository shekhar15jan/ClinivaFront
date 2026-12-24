import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { QueueService } from '../../../../core/services/queue.service';
import { AppointmentService } from '../../../../core/services/appointment.service';
import { DoctorService } from '../../../../core/services/doctor.service';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { Appointment } from '../../../../core/models/appointment.model';
import { Doctor } from '../../../../core/models/doctor.model';
import { QueueToken } from '../../../../core/models/queue.model';
import { localDay } from '../appointment-calendar/appointment-calendar';

/** The first patient still waiting, the one "call next" calls. */
export function nextWaiting(tokens: QueueToken[]): QueueToken | undefined {
  return tokens.find((t) => t.status === 'WAITING');
}

/** Appointments of today that already have a token today (the check-in button is not shown for them). */
export function checkedInAppointmentIds(tokens: QueueToken[]): Set<string> {
  return new Set(tokens.map((t) => t.appointmentId).filter((id): id is string => !!id));
}

/** Queue screen for reception and doctors: big token numbers and one-tap actions (CLIN-96, A3). */
@Component({
  selector: 'app-queue-board',
  templateUrl: './queue-board.html',
  styleUrl: './queue-board.scss',
  imports: [FormsModule],
})
export class QueueBoard implements OnInit {
  private queueService = inject(QueueService);
  private appointmentService = inject(AppointmentService);
  private doctorService = inject(DoctorService);
  private auth = inject(AuthService);
  private toastService = inject(ToastService);

  doctors: Doctor[] = [];
  selectedDoctorId = '';
  today = localDay(new Date());
  tokens: QueueToken[] = [];
  todaysAppointments: Appointment[] = [];
  isLoading = false;
  loadError = '';
  busyKey: string | null = null;

  get canCheckIn(): boolean {
    return this.auth.can('APPOINTMENT_MANAGE');
  }

  get waiting(): QueueToken[] {
    return this.tokens.filter((t) => t.status === 'WAITING');
  }

  get current(): QueueToken[] {
    return this.tokens.filter((t) => t.status === 'CALLED' || t.status === 'IN_CONSULTATION');
  }

  get skipped(): QueueToken[] {
    return this.tokens.filter((t) => t.status === 'SKIPPED');
  }

  get nextToCall(): QueueToken | undefined {
    return nextWaiting(this.tokens);
  }

  get checkedIn(): Set<string> {
    return checkedInAppointmentIds(this.tokens);
  }

  ngOnInit(): void {
    this.doctorService.getDoctors(0, 100).subscribe({
      next: (res) => {
        this.doctors = res.data.content;
        if (this.doctors.length && !this.selectedDoctorId) {
          this.selectedDoctorId = this.doctors[0].id;
        }
        this.load();
      },
      error: () => (this.loadError = 'Could not load the doctors.'),
    });
  }

  load(): void {
    if (!this.selectedDoctorId) return;
    this.isLoading = true;
    this.loadError = '';
    this.queueService.list(this.selectedDoctorId, this.today).subscribe({
      next: (res) => {
        this.tokens = res.data;
        this.isLoading = false;
      },
      error: () => {
        this.isLoading = false;
        this.loadError = 'Could not load the queue.';
      },
    });
    this.appointmentService
      .getAppointments(0, 200, undefined, this.selectedDoctorId, this.today, this.today)
      .subscribe({
        next: (res) => (this.todaysAppointments = res.data.content.filter((a) => a.status === 'PENDING' || a.status === 'APPROVED')),
        error: () => (this.todaysAppointments = []),
      });
  }

  checkIn(appointment: Appointment): void {
    this.act(`checkin-${appointment.id}`, this.queueService.checkIn({ appointmentId: appointment.id }), 'Checked in');
  }

  callNext(): void {
    const next = this.nextToCall;
    if (next) this.call(next);
  }

  call(token: QueueToken): void {
    this.act(token.id, this.queueService.call(token.id), `Called ${token.tokenNumber}`);
  }

  start(token: QueueToken): void {
    this.act(token.id, this.queueService.start(token.id), `Started ${token.tokenNumber}`);
  }

  skip(token: QueueToken): void {
    this.act(token.id, this.queueService.skip(token.id), `Skipped ${token.tokenNumber}`);
  }

  done(token: QueueToken): void {
    this.act(token.id, this.queueService.done(token.id), `Done ${token.tokenNumber}`);
  }

  private act(key: string, request: ReturnType<QueueService['call']>, message: string): void {
    this.busyKey = key;
    request.subscribe({
      next: () => {
        this.busyKey = null;
        this.toastService.success(message);
        this.load();
      },
      error: (err) => {
        this.busyKey = null;
        this.toastService.error(err?.error?.message ?? 'That did not work. Try again.');
        this.load();
      },
    });
  }
}
