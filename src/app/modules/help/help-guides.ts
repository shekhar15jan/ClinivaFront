import { Component, computed, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { GUIDES, Guide } from './guide-content';
import { GuideBlock, parseGuideMarkdown } from './guide-markdown';

/**
 * The full user guides on the Help page (Q9, T10). Shown for the signed-in role (guide front matter uses lower-case role
 * keys), or every guide when `all` is set. Each guide opens on its own so a phone screen stays short.
 */
/** The guides a role sees: its own (lower-case role keys in the front matter), or all of them. */
export function guidesForRole(role: string | null | undefined, all: boolean): Guide[] {
  const key = (role ?? '').toLowerCase();
  if (all) return GUIDES;
  return key === '' ? [] : GUIDES.filter((g) => g.roles.includes(key));
}

export interface ShownGuide {
  guide: Guide;
  blocks: GuideBlock[];
}

@Component({
  selector: 'app-help-guides',
  standalone: true,
  imports: [NgTemplateOutlet],
  template: `
    <section id="help-guides" class="mt-6" aria-labelledby="help-guides-title">
      <h2 id="help-guides-title" class="text-lg font-semibold text-on-surface">User guides</h2>
      <p class="text-sm text-on-surface-variant mt-1">Step-by-step guides, written for the screens you use.</p>

      @if (shown().length === 0) {
        <p id="help-guides-empty" class="text-sm text-on-surface-variant mt-4">No full guide is written for this role yet. The short articles above still apply.</p>
      }

      @for (item of shown(); track item.guide.id) {
        <details class="guide mt-3 bg-white border border-outline-variant rounded-xl px-4 py-3">
          <summary class="cursor-pointer text-sm font-semibold text-on-surface min-h-touch flex items-center">{{ item.guide.title }}</summary>
          <div class="mt-3 space-y-3 text-sm text-on-surface">
            @for (block of item.blocks; track $index) {
              @if (block.kind === 'h2') {
                <h3 class="text-base font-semibold text-on-surface pt-2"><ng-container *ngTemplateOutlet="inline; context: { $implicit: block.segments }"></ng-container></h3>
              } @else if (block.kind === 'h3') {
                <h4 class="text-sm font-semibold text-on-surface pt-1"><ng-container *ngTemplateOutlet="inline; context: { $implicit: block.segments }"></ng-container></h4>
              } @else if (block.kind === 'p') {
                <p><ng-container *ngTemplateOutlet="inline; context: { $implicit: block.segments }"></ng-container></p>
              } @else if (block.kind === 'ul') {
                <ul class="list-disc pl-5 space-y-1">
                  @for (entry of block.items; track $index) {
                    <li><ng-container *ngTemplateOutlet="inline; context: { $implicit: entry }"></ng-container></li>
                  }
                </ul>
              } @else if (block.kind === 'ol') {
                <ol class="list-decimal pl-5 space-y-1">
                  @for (entry of block.items; track $index) {
                    <li><ng-container *ngTemplateOutlet="inline; context: { $implicit: entry }"></ng-container></li>
                  }
                </ol>
              } @else if (block.kind === 'table') {
                <div class="overflow-x-auto">
                  <table class="min-w-full text-left text-xs border border-outline-variant">
                    @for (row of block.rows; track $index) {
                      <tr class="border-t border-outline-variant">
                        @for (cell of row; track $index) {
                          <td class="px-2 py-1 align-top"><ng-container *ngTemplateOutlet="inline; context: { $implicit: cell }"></ng-container></td>
                        }
                      </tr>
                    }
                  </table>
                </div>
              }
            }
          </div>
        </details>
      }
    </section>

    <ng-template #inline let-segments>
      @for (s of segments; track $index) {
        @if (s.bold) {
          <strong>{{ s.text }}</strong>
        } @else if (s.italic) {
          <em>{{ s.text }}</em>
        } @else if (s.code) {
          <code class="text-xs bg-surface-container rounded px-1">{{ s.text }}</code>
        } @else {
          {{ s.text }}
        }
      }
    </ng-template>
  `,
})
export class HelpGuidesComponent {
  /** The signed-in role as the app names it (for example DOCTOR). */
  readonly role = input<string | null | undefined>(null);
  readonly all = input(false);

  readonly shown = computed<ShownGuide[]>(() =>
    guidesForRole(this.role(), this.all()).map((guide) => ({ guide, blocks: parseGuideMarkdown(guide.body) })),
  );
}

