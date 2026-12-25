import { TestBed } from '@angular/core/testing';
import { ModalController } from '@ionic/angular/standalone';
import { AddTaskModalComponent } from './add-task-modal.component';
import { HouseholdService } from '../../../services/household.service';
import { HouseholdMember } from '../../../models/user.model';
import { Task } from '../../../models/task.model';
import { toIsoDate } from '../../../utils/date.utils';

describe('AddTaskModalComponent', () => {
  let dismiss: jasmine.Spy;

  const members = [{ userId: 'u1', displayName: 'Alice' }, { userId: 'u2', displayName: 'Bob' }] as HouseholdMember[];

  function open(task?: Task) {
    dismiss = jasmine.createSpy('dismiss');
    TestBed.configureTestingModule({
      imports: [AddTaskModalComponent],
      providers: [
        { provide: ModalController, useValue: { dismiss } },
        { provide: HouseholdService, useValue: { getCurrentHousehold: async () => null } }
      ]
    });
    const fixture = TestBed.createComponent(AddTaskModalComponent);
    fixture.componentInstance.householdMembers = members;
    fixture.componentInstance.task = task;
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('dismisses with the input the tasks page saves', () => {
    const modal = open();
    modal.taskTitle = '  Sortir les poubelles ';
    modal.assignedTo = 'u2';
    modal.save();
    expect(dismiss).toHaveBeenCalledOnceWith({
      input: { title: 'Sortir les poubelles', assignedTo: 'u2', dueDate: null, recurrence: null }
    });
  });

  it('counts a recurring task from today unless another date is chosen', () => {
    const modal = open();
    modal.taskTitle = 'Aspirateur';
    modal.assignedTo = 'u1';
    modal.selectPeriod('week');
    modal.rotate = true;
    modal.save();
    expect(dismiss).toHaveBeenCalledOnceWith({
      input: {
        title: 'Aspirateur', assignedTo: 'u1', dueDate: toIsoDate(new Date()), recurrence: { every: 'week', rotate: true }
      }
    });
  });

  it('does not save a recurring task without a date', () => {
    const modal = open();
    modal.taskTitle = 'Aspirateur';
    modal.assignedTo = 'u1';
    modal.selectPeriod('month');
    modal.dueDate = '';
    modal.save();
    expect(dismiss).not.toHaveBeenCalled();
  });

  it('starts from the edited task and keeps its date and recurrence', () => {
    const recurrence = { every: 'week' as const, rotate: true };
    const modal = open({ id: 't1', title: 'Ménage', assignedTo: 'u1', dueDate: '2026-12-28', recurrence } as Task);
    expect(modal.taskTitle).toBe('Ménage');
    modal.taskTitle = 'Grand ménage';
    modal.save();
    expect(dismiss).toHaveBeenCalledOnceWith({
      input: { title: 'Grand ménage', assignedTo: 'u1', dueDate: '2026-12-28', recurrence }
    });
  });
});
