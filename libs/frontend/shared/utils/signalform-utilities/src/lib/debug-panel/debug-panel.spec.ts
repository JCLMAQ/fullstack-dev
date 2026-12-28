import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { form } from '@angular/forms/signals';
import { DebugPanel } from './debug-panel';

describe('DebugPanel', () => {
  let component: DebugPanel;
  let fixture: ComponentFixture<DebugPanel>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DebugPanel],
    }).compileComponents();

    fixture = TestBed.createComponent(DebugPanel);
    const field = TestBed.runInInjectionContext(() => form(signal('')));
    fixture.componentRef.setInput('form', field());
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
