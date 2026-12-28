import { Component, input } from '@angular/core';

@Component({
  selector: 'lib-button-demo',
  template: `
    <div class="flex flex-col items-center gap-2 mb-4">
      <ng-content></ng-content>
      <div class="flex flex-col gap-1 items-center text-xs text-outline">
        @if (baseClass()) {
          <code class="bg-surface-container-high px-1 py-0.5 rounded">
            {{ baseClass() }}
          </code>
        }
        @if (variantClasses().trim()) {
          @for (cls of variantClasses().trim().split(' '); track $index) {
            <code class="bg-surface-container-high px-1 py-0.5 rounded">
              {{ cls }}
            </code>
          }
        } @else if (!baseClass()) {
          <span class="text-xs italic">default</span>
        }
      </div>
    </div>
  `,
})
export class ButtonDemoComponent {
  variantClasses = input<string>('');
  baseClass = input<string>('');
}
