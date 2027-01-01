import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { memberColor, memberInitial } from '../utils/member.utils';

/** Round picture of a member, or their initial on their color when they have none. */
@Component({
  selector: 'app-member-avatar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="avatar" [style.width.px]="size" [style.height.px]="size" [style.font-size.px]="size * 0.42" [style.background]="color">
      @if (photo) {
        <img [src]="photo" alt="" />
      } @else {
        {{ initial }}
      }
    </span>
  `,
  styles: [`
    :host {
      display: inline-flex;
      flex-shrink: 0;
    }

    .avatar {
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      overflow: hidden;
      color: #FFFFFF;
      font-weight: 700;
      line-height: 1;
    }

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  `]
})
export class MemberAvatarComponent {
  @Input() name: string | undefined | null = '';
  @Input() photo: string | undefined | null = '';
  @Input() size = 40;

  get color(): string {
    return memberColor(this.name);
  }

  get initial(): string {
    return memberInitial(this.name);
  }
}
